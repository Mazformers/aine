import { esc } from '../html.js';

const LINKS = [
  ['today', 'Today'],
  ['board', 'Board'],
  ['new', 'New enquiry'],
  ['closed', 'Closed'],
  ['waitlist', 'Waiting list'],
];

export function renderNav({ route, member, members, online, syncedAt }) {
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
    </div>
    <div class="nav-people">
      ${members.map((m) => `<div class="person${member && m.email === member.email ? ' person-me' : ''}"><span class="avatar avatar-dark">${esc(m.initials)}</span>${esc(m.name)}</div>`).join('')}
      <button type="button" class="link-button link-light" data-action="sign-out">Sign out</button>
    </div>
  </nav>`;
}
