// Starts the back office: sign-in, the member check, offline state, and the screens.
import { SUPABASE_URL, SUPABASE_ANON_KEY, VAPID_PUBLIC_KEY, isConfigured } from './config.js';
import { pushSupported, subscribe, unsubscribe, alertsOn } from './push.js';
import { createAuth } from './auth.js';
import { createCache } from './cache.js';
import { createData, OfflineError, OfflineEmptyError } from './data.js';
import { parseRoute } from './router.js';
import { parseBrief } from './brief-parse.js';
import { esc } from './html.js';
import { renderSignIn, renderNoAccess, renderNotConfigured, renderOfflineEmpty } from './views/signin.js';
import { renderNav } from './views/nav.js';
import { renderToday } from './views/today.js';
import { renderBoard, attachDrag } from './views/board.js';
import { renderClient, notesWithLegacy, SPEC } from './views/client.js';
import { renderNew, briefToFields } from './views/new.js';
import { renderClosed } from './views/closed.js';
import { renderWaitlist, waitlistCsv } from './views/waitlist.js';
import { renderMarket, marketCsv, csvRows, DEFAULT_PICK } from './views/market.js';

const LAST_VISIT = 'aine.lastVisit';

function readLastVisit(storage) {
  try { return storage.getItem(LAST_VISIT); } catch { return null; }
}
function writeLastVisit(storage, iso) {
  try { storage.setItem(LAST_VISIT, iso); } catch { /* private mode: the glow just shows every time */ }
}

export function start({ root, client, cache, isOnline = () => navigator.onLine, now = () => new Date(), storage = localStorage, configured = isConfigured(), dataOptions = {} }) {
  const state = {
    route: parseRoute(location.hash), snapshot: null, me: null, member: null,
    signin: { sent: false, email: '', error: '' }, filter: 'all', draft: {}, flash: '', shownCad: {}, market: null, marketLoading: false, pick: { ...DEFAULT_PICK }, marketFilters: {}, marketDays: 7,
    lastVisit: readLastVisit(storage), alerts: { supported: false, on: false },
  };
  writeLastVisit(storage, now().toISOString());

  const data = createData({ client, cache, isOnline, actor: () => state.me, now, ...dataOptions });
  const auth = createAuth(client, { onSignOut: () => data.signOutClear() });

  const setOfflineClass = () => document.body.classList.toggle('is-offline', !isOnline());

  function screen() {
    const s = state.snapshot;
    const common = { records: s.records, histories: s.histories, members: s.members, now: now(), thumbs: s.thumbs ?? {} };
    switch (state.route.name) {
      case 'board': return renderBoard({ ...common, filter: state.filter, me: state.me });
      case 'client': {
        const rec = s.records.find((r) => r.id === state.route.id);
        if (!rec) return '<section class="page"><h1 class="display">That record could not be found.</h1><p><a class="link" href="#board">Back to the board</a></p></section>';
        return renderClient({ rec, history: s.histories.filter((h) => h.enquiry_id === rec.id), members: s.members, now: now(), files: s.files ?? [], thumb: s.thumbs?.[rec.id], shownVersion: state.shownCad[rec.id] });
      }
      case 'new': return renderNew({ draft: state.draft, members: s.members, me: state.me });
      case 'closed': return renderClosed({ records: s.records });
      case 'waitlist': return renderWaitlist({ waitlist: s.waitlist ?? [] });
      case 'market':
        if (!state.market && !s.offline) loadMarket();
        return renderMarket({ tab: state.route.tab, market: state.market, pick: state.pick, filters: state.marketFilters, days: state.marketDays, now: now(), offline: s.offline && !state.market });
      default: {
        const since = state.lastVisit;
        const newSinceLastVisit = s.records.filter((r) => r.source === 'website' && (!since || r.created_at > since)).length;
        return renderToday({ ...common, newSinceLastVisit, member: state.member });
      }
    }
  }

  // A background refresh (coming back to the app, reconnecting, syncing) redraws the screen.
  // Keep anything half typed, and the cursor, so pasting from another app never loses it.
  function keepTyping(draw) {
    const saved = [...root.querySelectorAll('input[id], textarea[id], select[id]')]
      .filter((el) => el.type !== 'submit' && el.value !== el.defaultValue)
      .map((el) => [el.id, el.value]);
    const active = document.activeElement?.id;
    const caret = active && typeof document.activeElement.selectionStart === 'number'
      ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    draw();
    for (const [id, value] of saved) {
      const el = document.getElementById(id);
      if (el) el.value = value;
    }
    const again = active && document.getElementById(active);
    if (again) {
      again.focus({ preventScroll: true });
      if (caret && typeof again.setSelectionRange === 'function') { try { again.setSelectionRange(caret[0], caret[1]); } catch { /* not a text field */ } }
    }
  }

  function paint() {
    setOfflineClass();
    const s = state.snapshot;
    const banner = s?.offline
      ? `<p class="offline-banner" role="status">Offline. Showing records from ${esc(new Date(s.syncedAt).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }))}.</p>`
      : '';
    const flash = state.flash ? `<p class="flash" role="status">${esc(state.flash)}</p>` : '';
    root.innerHTML = `<div class="shell">${renderNav({ route: state.route, member: state.member, members: s.members, online: !s.offline, syncedAt: s.syncedAt, alerts: state.alerts })}
      <main class="main" id="main">${banner}${flash}${screen()}</main></div>`;
    if (s.offline || !isOnline()) {
      root.querySelectorAll('[data-write]').forEach((el) => {
        if (el.tagName === 'A') { el.setAttribute('aria-disabled', 'true'); el.setAttribute('tabindex', '-1'); }
        else el.disabled = true;
      });
    }
    if (state.route.name === 'board') attachDrag(root, (id, to) => act(() => data.moveStage(id, to)));
    if (!s.offline && isOnline()) {
      // The full-size CAD needs a short-lived signed link; the thumbnail shows until it arrives.
      root.querySelectorAll('img[data-cad-path]').forEach((img) => {
        data.fileUrl(img.dataset.cadPath).then((url) => { img.src = url; }).catch(() => {});
      });
    }
    state.flash = '';
  }

  async function act(fn, done, { keep = false } = {}) {
    try {
      state.snapshot = await fn();
      if (done) await done();
    } catch (err) {
      state.flash = err instanceof OfflineError ? err.message : (err.message || 'That did not save. Please try again.');
    }
    if (keep) keepTyping(paint); else paint();
  }
  const refresh = () => act(() => data.load(), null, { keep: true });
  // Market data is read on demand, and again after each change to the competitor list.
  async function loadMarket() {
    if (state.marketLoading) return;
    state.marketLoading = true;
    try { state.market = await data.loadMarket(); } catch (err) { state.flash = err.message; }
    state.marketLoading = false;
    if (state.route.name === 'market') keepTyping(paint);
  }
  const marketAct = (fn, flash) => act(fn, async () => { state.flash = flash; state.market = await data.loadMarket(); });
  // Alerts need a service worker, a browser that supports them, and the public key in config.js.
  const registration = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('The app is still installing. Try again in a moment.')), 4000))]);
  async function checkAlerts() {
    if (!VAPID_PUBLIC_KEY || typeof window === 'undefined' || !pushSupported(window)) return;
    try { state.alerts = { supported: true, on: await alertsOn(await registration()) }; } catch { state.alerts = { supported: true, on: false }; }
    keepTyping(paint);
  }
  async function setAlerts(on) {
    try {
      const reg = await registration();
      if (on) await subscribe({ registration: reg, client, me: state.me, key: VAPID_PUBLIC_KEY });
      else await unsubscribe({ registration: reg, client });
      state.alerts = { supported: true, on };
      state.flash = on ? 'Alerts are on for this device.' : 'Alerts are off for this device.';
    } catch (err) {
      state.flash = err.message || 'Alerts could not be changed.';
    }
    keepTyping(paint);
  }
  const onSignInScreen = () => Boolean(root.querySelector('[data-form="signin"], [data-form="code"]'));

  async function boot() {
    if (!configured) { root.innerHTML = renderNotConfigured(); return; }
    // The session is read from the device. Offline, an expired one cannot be renewed, so fall back to
    // whoever the offline copy belongs to: the screens open read-only and nothing can be written.
    const session = await auth.session().catch(() => null);
    const offlineMe = !session && !isOnline() ? await data.cachedIdentity() : null;
    if (!session && !offlineMe) { root.innerHTML = isOnline() ? renderSignIn(state.signin) : renderOfflineEmpty(); return; }
    state.me = session ? session.user.email : offlineMe;
    try {
      state.snapshot = await data.load();
    } catch (err) {
      if (err instanceof OfflineEmptyError) { root.innerHTML = renderOfflineEmpty(); return; }
      throw err;
    }
    state.member = auth.memberFor(state.me, state.snapshot.members);
    if (!state.member) { await data.signOutClear(); root.innerHTML = renderNoAccess(state.me); return; }
    paint();
    checkAlerts();
  }

  const val = (form, name) => (form.elements[name]?.value ?? '').trim();
  const cents = (s) => (s === '' ? null : Math.round(Number(String(s).replace(/[$,\s]/g, '')) * 100));

  root.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const id = form.dataset.id;
    switch (form.dataset.form) {
      case 'add-competitor': {
        const name = val(form, 'name');
        return marketAct(() => data.addCompetitor({ name, url: val(form, 'url') }), `${name} added. The first check runs within the hour.`);
      }
      case 'market-pick': case 'market-filters': return undefined;
      case 'signin': {
        const email = val(form, 'email');
        auth.sendLink(email, location.href.split('#')[0])
          .then(() => { state.signin = { sent: true, email, error: '' }; })
          .catch((err) => { state.signin = { sent: false, email, error: err.message }; })
          .finally(() => { root.innerHTML = renderSignIn(state.signin); });
        return;
      }
      case 'code':
        auth.verifyCode(state.signin.email, val(form, 'code'))
          .then(boot)
          .catch((err) => { state.signin.error = err.message; root.innerHTML = renderSignIn(state.signin); });
        return;
      case 'contact': return act(() => data.logContact(id, val(form, 'note')));
      case 'note': if (val(form, 'note')) act(() => data.addNote(id, val(form, 'note'))); return;
      case 'close': if (val(form, 'reason')) act(() => data.closeEnquiry(id, val(form, 'reason')), () => { location.hash = '#closed'; }); return;
      case 'payment': return act(() => data.recordPayment(id, val(form, 'kind'), cents(val(form, 'amount')), val(form, 'on')));
      case 'details': {
        const fields = {};
        const legacy = [];
        for (const el of form.elements) {
          if (!el.name) continue;
          const v = el.value.trim();
          if (el.dataset.number !== undefined) fields[el.name] = v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
          else fields[el.name] = el.dataset.cents !== undefined ? cents(v) : (v || null);
          if (el.dataset.legacy && !v) legacy.push([SPEC.find(([f]) => f === el.name)?.[1] ?? el.name, el.dataset.legacy]);
        }
        if (legacy.length) {
          const rec = state.snapshot.records.find((r) => r.id === id);
          fields.notes = notesWithLegacy(rec?.notes, legacy);
        }
        return act(() => data.update(id, fields));
      }
      case 'new': {
        const fields = {};
        for (const el of form.elements) if (el.name && el.name !== 'paste' && el.value.trim()) fields[el.name] = el.value.trim();
        if (!fields.client_name) { state.flash = 'Add a name first.'; paint(); return; }
        return act(() => data.addEnquiry(fields), () => { state.draft = {}; location.hash = '#today'; });
      }
    }
  });

  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action], [data-filter], [data-move-next]');
    if (!el) return;
    if (el.dataset.filter) { state.filter = el.dataset.filter; paint(); return; }
    if (el.dataset.moveNext) { act(() => data.moveStage(el.dataset.id, el.dataset.moveNext)); return; }
    switch (el.dataset.action) {
      case 'sign-out': auth.signOut().then(() => { state.snapshot = null; state.signin = { sent: false, email: '', error: '' }; root.innerHTML = renderSignIn(state.signin); }); break;
      case 'signin-again': state.signin = { sent: false, email: '', error: '' }; root.innerHTML = renderSignIn(state.signin); break;
      case 'sync': refresh(); break;
      case 'alerts-on': setAlerts(true); break;
      case 'pause': marketAct(() => data.setCompetitor(el.dataset.id, { active: false }), 'Paused.'); break;
      case 'resume': marketAct(() => data.setCompetitor(el.dataset.id, { active: true }), 'Back on the watch list.'); break;
      case 'check-now': marketAct(() => data.requestCheck(el.dataset.id), 'Check asked for. It runs within the hour.'); break;
      case 'market-days': state.marketDays = Number(el.dataset.days); keepTyping(paint); break;
      case 'download-market': {
        const blob = new Blob([marketCsv(csvRows(state.market, state.marketFilters))], { type: 'text/csv' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `aine-market-${now().toISOString().slice(0, 10)}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        break;
      }
      case 'alerts-off': setAlerts(false); break;
      case 'download-waitlist': {
        const blob = new Blob([waitlistCsv(state.snapshot?.waitlist ?? [])], { type: 'text/csv' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `aine-waiting-list-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        break;
      }
      case 'show-cad': state.shownCad[state.route.id] = Number(el.dataset.version); keepTyping(paint); break;
      case 'remove-file': {
        const file = (state.snapshot.files ?? []).find((f) => f.id === el.dataset.file);
        if (!file) break;
        const what = file.kind === 'report' ? 'the grading report' : `CAD V${file.version}`;
        if (!window.confirm(`Remove ${what}? This cannot be undone.`)) break;
        if (file.kind === 'cad') delete state.shownCad[file.enquiry_id];
        act(() => data.removeFile(file), () => { state.flash = `Removed ${what}.`; });
        break;
      }
      case 'open-file': {
        const win = window.open('', '_blank');
        data.fileUrl(el.dataset.path)
          .then((url) => { if (win) { win.opener = null; win.location = url; } else location.href = url; })
          .catch((err) => { win?.close(); state.flash = err.message; paint(); });
        break;
      }
      case 'delete': {
        const rec = state.snapshot.records.find((r) => r.id === el.dataset.id);
        act(() => data.deleteEnquiry(el.dataset.id), () => {
          state.flash = `${rec?.client_name ?? 'The commission'} was deleted.`;
          // Move to the board without a hash change, so this paint (and its message) is the one that shows.
          history.replaceState(null, '', '#board');
          state.route = parseRoute('#board');
        });
        break;
      }
      case 'keep': el.closest('details')?.removeAttribute('open'); break;
      case 'focus-contact': { const f = root.querySelector('#contact-note'); f?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); f?.focus({ preventScroll: true }); break; }
    }
  });

  root.addEventListener('input', (e) => {
    if (e.target.matches('[data-paste]')) {
      // Fill the fields where they are: redrawing the form would wipe the pasted text.
      const form = e.target.form;
      const found = briefToFields(parseBrief(e.target.value));
      for (const [name, value] of Object.entries(found)) if (form.elements[name]) form.elements[name].value = value;
      if (found.client_name && form.elements.source) form.elements.source.value = 'website';
    }
  });

  root.addEventListener('change', (e) => {
    const marketForm = e.target.closest('form[data-form="market-pick"], form[data-form="market-filters"]');
    if (marketForm) {
      const values = Object.fromEntries(new FormData(marketForm));
      if (marketForm.dataset.form === 'market-pick') state.pick = { ...state.pick, ...values };
      else state.marketFilters = Object.fromEntries(Object.entries(values).filter(([, v]) => v));
      keepTyping(paint);
      return;
    }
    const up = e.target.closest('input[data-upload]');
    if (up && up.files?.length) {
      const id = up.dataset.id;
      const list = [...up.files];
      state.flash = up.dataset.upload === 'cad' ? `Adding ${list.length === 1 ? 'the CAD' : `${list.length} CAD versions`}…` : 'Adding the report…';
      paint();
      if (up.dataset.upload === 'cad') {
        delete state.shownCad[id];
        act(() => data.uploadCad(id, list), () => { state.flash = list.length === 1 ? 'CAD added.' : `${list.length} CAD versions added.`; });
      } else act(() => data.addReport(id, list[0]), () => { state.flash = 'Grading report added.'; });
      return;
    }
    if (e.target.matches('select[data-move]') && e.target.value) act(() => data.moveStage(e.target.dataset.move, e.target.value));
  });

  addEventListener('hashchange', () => { state.route = parseRoute(location.hash); if (state.snapshot) paint(); window.scrollTo(0, 0); });
  addEventListener('online', () => { if (state.snapshot) refresh(); else if (!onSignInScreen()) boot(); });
  addEventListener('offline', () => { if (state.snapshot) { state.snapshot = { ...state.snapshot, offline: true }; keepTyping(paint); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.snapshot && isOnline()) refresh(); });
  client.auth.onAuthStateChange?.((event) => { if (event === 'SIGNED_IN' && !state.snapshot && !onSignInScreen()) boot(); });

  return boot().catch((err) => {
    root.innerHTML = `<section class="gate"><div class="gate-card"><p class="wordmark">AÏNE</p><h1 class="display">Something went wrong.</h1><p class="gate-line">${esc(err.message)}</p></div></section>`;
  });
}

// In the browser, start for real. Tests and the demo page call start() themselves.
if (typeof window !== 'undefined' && !window.AINE_NO_AUTOSTART) {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const client = window.supabase && isConfigured()
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } })
    : { auth: { getSession: async () => ({ data: { session: null } }) } };
  start({ root: document.getElementById('app'), client, cache: createCache() });
}
