import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAuth } from '../src/js/auth.js';
import { renderSignIn, renderNoAccess } from '../src/js/views/signin.js';
import * as config from '../src/js/config.js';

function fakeAuthClient() {
  const calls = [];
  return {
    calls,
    auth: {
      async signInWithOtp(args) { calls.push(['otp', args]); return { error: null }; },
      async signOut() { calls.push(['signOut']); return { error: null }; },
      async getSession() { return { data: { session: { user: { email: 'You@Aine.test' } } } }; },
    },
  };
}

test('config points at the AÏNE project with a publishable key only', () => {
  assert.match(config.SUPABASE_URL, /^https:\/\/[a-z0-9]{20}\.supabase\.co$/);
  assert.match(config.SUPABASE_ANON_KEY, /^sb_publishable_[A-Za-z0-9_-]+$/);
  assert.doesNotMatch(config.SUPABASE_ANON_KEY, /sb_secret_|service_role/);
  assert.equal(config.isConfigured(), true);
});

test('a sign-in link never creates a new account', async () => {
  const client = fakeAuthClient();
  const auth = createAuth(client, { onSignOut: async () => {} });
  await auth.sendLink('  sam@aine.test ', 'https://aine.github.io/backoffice/');
  const [, args] = client.calls[0];
  assert.equal(args.email, 'sam@aine.test');
  assert.equal(args.options.shouldCreateUser, false);
  assert.equal(args.options.emailRedirectTo, 'https://aine.github.io/backoffice/');
});

test('members are matched whatever the letter case', async () => {
  const auth = createAuth(fakeAuthClient(), { onSignOut: async () => {} });
  const members = [{ email: 'you@aine.test', name: 'You', initials: 'YO' }];
  assert.equal(auth.memberFor('YOU@aine.TEST', members).initials, 'YO');
  assert.equal(auth.memberFor('stranger@x.test', members), null);
  assert.equal((await auth.session()).user.email, 'You@Aine.test');
});

test('signing out clears this device first', async () => {
  const client = fakeAuthClient();
  const order = [];
  const auth = createAuth(client, { onSignOut: async () => { order.push('clear'); } });
  client.auth.signOut = async () => { order.push('signOut'); return { error: null }; };
  await auth.signOut();
  assert.deepEqual(order, ['clear', 'signOut']);
});

test('sign-in and no-access screens', () => {
  const html = renderSignIn({ sent: false, error: '' });
  assert.match(html, /<label for="signin-email">/);
  assert.match(html, /type="email"/);
  assert.ok(renderSignIn({ sent: true }).includes('Check your email'));
  assert.ok(renderSignIn({ error: 'Bad <thing>' }).includes('Bad &lt;thing&gt;'));
  const no = renderNoAccess('<b>x@y.z</b>');
  assert.ok(no.includes('This account does not have access'));
  assert.ok(no.includes('&lt;b&gt;x@y.z&lt;/b&gt;'));
  assert.ok(no.includes('data-action="sign-out"'));
});

test('the emailed code signs in inside the installed app', async () => {
  const client = fakeAuthClient();
  client.auth.verifyOtp = async (args) => { client.calls.push(['verify', args]); return { error: args.token === '123456' ? null : { message: 'bad' } }; };
  const auth = createAuth(client, { onSignOut: async () => {} });
  await auth.verifyCode(' sam@aine.test ', ' 123 456 ');
  assert.deepEqual(client.calls.at(-1), ['verify', { email: 'sam@aine.test', token: '123456', type: 'email' }]);
  await assert.rejects(auth.verifyCode('sam@aine.test', '000000'), /code/);
  const html = renderSignIn({ sent: true, email: 'sam@aine.test' });
  assert.match(html, /<label for="signin-code">/);
  assert.match(html, /inputmode="numeric"/);
  assert.match(html, /autocomplete="one-time-code"/);
});
