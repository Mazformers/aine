import { esc } from '../html.js';

const frame = (inner) => `<section class="gate">
  <div class="gate-card rise">
    <p class="wordmark">AÏNE</p>
    ${inner}
  </div>
</section>`;

export function renderSignIn({ sent = false, email = '', error = '' } = {}) {
  if (sent) {
    return frame(`<h1 class="display">Check your email.</h1>
    <p class="gate-line">We sent a code to ${esc(email)}. Type it here, or open the link in the email on this device.</p>
    <form class="gate-form" data-form="code" novalidate>
      <label for="signin-code">Sign-in code</label>
      <input id="signin-code" name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required>
      <p class="error" role="alert">${esc(error)}</p>
      <button type="submit" class="btn">Sign in</button>
    </form>
    <button type="button" class="link-button" data-action="signin-again">Use a different email</button>`);
  }
  return frame(`<h1 class="display">The back office.</h1>
    <form class="gate-form" data-form="signin" novalidate>
      <label for="signin-email">Your email</label>
      <input id="signin-email" name="email" type="email" autocomplete="email" required>
      <p class="error" role="alert">${esc(error)}</p>
      <button type="submit" class="btn">Email me a sign-in code</button>
    </form>`);
}

export function renderNoAccess(email) {
  return frame(`<h1 class="display">This account does not have access.</h1>
    <p class="gate-line">You are signed in as ${esc(email)}. Ask the owner to add you.</p>
    <button type="button" class="btn" data-action="sign-out">Sign out</button>`);
}

export function renderNotConfigured() {
  return frame(`<h1 class="display">Almost ready.</h1>
    <p class="gate-line">Add the Supabase address and key to js/config.js, as the setup guide describes.</p>`);
}

export function renderOfflineEmpty() {
  return frame(`<h1 class="display">You are offline.</h1>
    <p class="gate-line">Connect once to load your records. After that, they open here without a connection.</p>`);
}
