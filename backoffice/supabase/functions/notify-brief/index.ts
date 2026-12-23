// AÏNE back office: tells the team when a brief arrives from the website.
// Called by a database webhook on new rows in enquiries. Sends a phone or browser alert to every
// device that turned alerts on, and one email to the team. Both carry a first name and the piece only.
//
// Secrets, set in Supabase (Edge Functions, Secrets), never in this file:
//   WEBHOOK_SECRET     the value the webhook sends in the x-webhook-secret header
//   VAPID_PUBLIC_KEY   the public alert key (also in the app's config.js)
//   VAPID_PRIVATE_KEY  the private alert key
//   RESEND_API_KEY     a Resend key that can only send from mail.aineandco.com
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase itself.

import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import webpush from 'npm:web-push@3.6.7';

const OFFICE = 'https://office.aineandco.com/';
const FROM = 'AÏNE back office <no-reply@mail.aineandco.com>';

// --- message start ---
function briefMessage(record, office) {
  const clean = (v) => String(v ?? '').trim();
  const escape = (v) => clean(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const first = clean(record.client_name).split(/\s+/)[0] || 'Someone';
  const piece = [record.shape, record.setting].map(clean).filter((v) => v && v.toLowerCase() !== 'not sure').join(' ');
  const body = piece ? `${first} · ${piece}` : first;
  const url = `${office}#client/${record.id}`;
  return {
    title: 'New brief',
    body,
    url,
    subject: `New brief from ${first}`,
    text: `${body}\n\nOpen it in the back office: ${url}`,
    html: `<p style="font-family:Georgia,serif;font-size:18px">${escape(body)}</p><p style="font-family:Georgia,serif"><a href="${url}">Open it in the back office</a></p>`,
  };
}
// --- message end ---

Deno.serve(async (req) => {
  const secret = Deno.env.get('WEBHOOK_SECRET');
  if (!secret || req.headers.get('x-webhook-secret') !== secret) return new Response('Not allowed', { status: 401 });

  const payload = await req.json().catch(() => ({}));
  const record = payload.record;
  if (payload.type !== 'INSERT' || payload.table !== 'enquiries' || record?.source !== 'website') return new Response('Ignored', { status: 200 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const msg = briefMessage(record, OFFICE);
  const results = { pushed: 0, removed: 0, emailed: false };

  webpush.setVapidDetails('mailto:no-reply@mail.aineandco.com', Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);
  const { data: subs } = await db.from('push_subscriptions').select('endpoint, p256dh, auth');
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: msg.title, body: msg.body, url: msg.url }), { TTL: 86400 });
      results.pushed += 1;
    } catch (err) {
      // The phone or browser no longer accepts alerts: forget it.
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
        results.removed += 1;
      }
    }
  }));

  const { data: members } = await db.from('members').select('email');
  const to = (members ?? []).map((m) => m.email).filter(Boolean);
  if (to.length) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to, subject: msg.subject, text: msg.text, html: msg.html }),
    });
    results.emailed = res.ok;
  }

  return new Response(JSON.stringify(results), { headers: { 'Content-Type': 'application/json' } });
});
