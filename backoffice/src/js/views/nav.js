import { esc } from '../html.js';
import { displayName } from '../model.js';

export const VERSION = '1.5';
const TABS = [['today', 'Today'], ['board', 'Board'], ['new', 'New'], ['market', 'Market'], ['closed', 'Closed'], ['waitlist', 'Waiting list']];

const LINKS = [
  ['today', 'Today'],
  ['board', 'Board'],
  ['new', 'New enquiry'],
  ['market', 'Market'],
  ['closed', 'Closed'],
  ['waitlist', 'Waiting list'],
];

export function renderNav({ route, member, members, online, syncedAt, alerts = { supported: false, on: false } }) {
  const current = route.name === 'client' ? 'board' : route.name;
  const synced = syncedAt ? new Date(syncedAt).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) : '';
  return `<nav class="nav" aria-label="Back office">
    <a class="wordmark" href="#today">AÏNE</a>
    <div class="nav-links">
      ${LINKS.map(([id, label]) => `<a href="#${id}"${current === id ? ' aria-current="page"' : ''}${id === 'new' ? ' data-write' : ''}>${label}</a>`).join('')}
    </div>
    <div class="nav-sync">
      <button type="button" class="btn btn-ghost" data-action="sync" data-write>Sync now</button>
      <p class="nav-note">${online ? (synced ? `Synced ${esc(synced)}` : '') : 'Offline'}</p>
      ${alerts.supported ? (alerts.on
        ? '<button type="button" class="link-button link-light alerts" data-action="alerts-off" data-write aria-pressed="true">Alerts on</button>'
        : '<button type="button" class="link-button link-light alerts" data-action="alerts-on" data-write aria-pressed="false">Turn on alerts</button>') : ''}
    </div>
    <div class="nav-people">
      ${members.map((m) => `<div class="person${member && m.email === member.email ? ' person-me' : ''}"><span class="avatar avatar-dark">${esc(m.initials)}</span>${esc(displayName(m))}</div>`).join('')}
      <button type="button" class="link-button link-light" data-action="sign-out">Sign out</button>
      <p class="nav-version">Version ${VERSION}</p>
    </div>
  </nav>
  <nav class="tabbar" aria-label="Sections">
    ${TABS.map(([id, label]) => `<a class="tab" href="#${id}"${current === id ? ' aria-current="page"' : ''}${id === 'new' ? ' data-write' : ''}>${label}</a>`).join('')}
  </nav>`;
}
