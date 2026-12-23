// Market watch: the pricing matrix, what changed, every product, and the competitor list.

import { esc } from '../html.js';
import { OPTIONS, optionLabel, formatCents } from '../model.js';
import { matrix, changes, BANDS } from '../market.js';

export const DEFAULT_PICK = { piece: 'ring', shape: 'round', setting: 'solitaire', band: 'plain', metal: '18k-yellow', stone_type: 'laboratory-grown' };
const TABS = [['matrix', 'Matrix'], ['changes', 'Changes'], ['products', 'Products'], ['competitors', 'Competitors']];
const PIECES = [['ring', 'Ring'], ['bracelet', 'Bracelet'], ['earrings', 'Earrings'], ['necklace', 'Necklace']];
const STONES = [['laboratory-grown', 'Laboratory-grown'], ['natural', 'Natural']];
const METHOD = { 'shop-feed': 'Shop feed', 'product-pages': 'Product pages', none: 'Not yet' };
const PRODUCT_LIMIT = 300;

const money = (c) => (Number.isFinite(c) ? formatCents(Math.round(c)) : '');
const date = (iso) => (iso ? new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: 'Australia/Sydney' }).format(new Date(iso)) : 'Not yet');
const pctText = (p) => `${Math.round(Math.abs(p) * 100)}%`;
const select = (name, label, opts, value) => `<div class="field field-inline">
    <label for="m-${name}">${label}</label>
    <select id="m-${name}" name="${name}">${opts.map(([id, l]) => `<option value="${esc(id)}"${id === value ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>
  </div>`;
const ids = (list) => list.map((o) => [o.id, o.label]);

function tabs(current) {
  return `<nav class="market-tabs" aria-label="Market watch">${TABS.map(([id, label]) => `<a href="#market/${id}"${id === current ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
}

function matrixTab(market, pick) {
  const m = matrix({ ...market, pick });
  const comps = market.competitors;
  const gapCell = (g) => (g === null ? '<td class="muted">None</td>' : `<td class="gap${Math.abs(g) > 0.1 ? (g > 0 ? ' gap-high' : ' gap-low') : ''}">${g > 0 ? '+' : g < 0 ? '−' : ''}${pctText(g)}</td>`);
  const rows = m.rows.map((r) => `<tr data-band="${r.band.id}" class="${r.thin ? 'thin' : ''}">
      <th scope="row">${esc(r.band.label)}</th>
      <td>${money(r.low) || '<span class="muted">None</span>'}</td>
      <td class="typical">${money(r.typical) || '<span class="muted">None</span>'}</td>
      <td>${money(r.high)}</td>
      <td>${r.n}</td>
      <td class="aine">${money(r.aine) || '<span class="muted">Not on the rate card</span>'}</td>
      ${gapCell(r.gap)}
      ${comps.map((c) => `<td>${r.byCompetitor[c.id] ? `${money(r.byCompetitor[c.id].typical)} <span class="muted">(${r.byCompetitor[c.id].n})</span>` : '<span class="muted">None</span>'}</td>`).join('')}
    </tr>`).join('');
  return `<form class="market-pick" data-form="market-pick" aria-label="Which piece">
      ${select('piece', 'Piece', PIECES, pick.piece)}
      ${select('shape', 'Shape', ids(OPTIONS.shape), pick.shape)}
      ${select('setting', 'Setting', [['any', 'Any setting'], ...ids(OPTIONS.setting)], pick.setting)}
      ${select('metal', 'Metal', ids(OPTIONS.metal), pick.metal)}
      ${select('stone_type', 'Stone', STONES, pick.stone_type)}
      ${select('band', 'Band, for AÏNE’s price', ids(OPTIONS.band), pick.band)}
    </form>
    <div class="table-wrap"><table class="market-table">
      <thead><tr><th scope="col">Carat</th><th scope="col">Market low</th><th scope="col">Typical</th><th scope="col">High</th><th scope="col">Count</th><th scope="col">AÏNE guide <span class="th-note">rate card, placeholder</span></th><th scope="col">Gap</th>${comps.map((c) => `<th scope="col">${esc(c.name)}</th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <p class="small-note">Typical is the middle price of matching pieces on sale now. Rows in grey have fewer than 3 to go on. Gap is AÏNE’s guide against typical. Prices include GST.</p>`;
}

function changesTab(market, days, now) {
  const since = new Date(now.getTime() - days * 86400000);
  const list = changes({ ...market, since });
  const comp = new Map(market.competitors.map((c) => [c.id, c.name]));
  const line = (c) => {
    const who = esc(comp.get(c.product.competitor_id) ?? '');
    const title = `<a href="${esc(c.product.url)}" target="_blank" rel="noopener">${esc(c.product.title)}</a>`;
    if (c.kind === 'new') return `<span class="change-kind change-new">New</span> ${title} <span class="muted">${who}</span>`;
    if (c.kind === 'removed') return `<span class="change-kind change-gone">Removed</span> ${title} <span class="muted">${who}</span>`;
    return `<span class="change-kind ${c.pct > 0 ? 'change-up' : 'change-down'}">Price ${c.pct > 0 ? 'up' : 'down'} ${pctText(c.pct)}</span> ${title}${c.variant?.title && c.variant.title !== 'Default Title' ? `, ${esc(c.variant.title)}` : ''}: ${money(c.from)} to ${money(c.to)} <span class="muted">${who}</span>`;
  };
  return `<div class="market-days" role="group" aria-label="How far back">${[7, 30, 90].map((d) => `<button type="button" class="btn btn-outline${d === days ? ' is-on' : ''}" data-action="market-days" data-days="${d}" aria-pressed="${d === days}">${d} days</button>`).join('')}</div>
    ${list.length ? `<ul class="change-list">${list.map((c) => `<li><span class="hist-date">${esc(date(c.at))}</span><span>${line(c)}</span></li>`).join('')}</ul>` : `<p class="quiet-note">No changes in the last ${days} days.</p>`}`;
}

/** Every variant as a row for the table and the CSV, with filters applied. */
export function productRows(market, filters = {}) {
  const comp = new Map(market.competitors.map((c) => [c.id, c]));
  const prod = new Map(market.products.filter((p) => !p.removed_at).map((p) => [p.id, p]));
  return market.variants
    .filter((v) => prod.has(v.product_id))
    .map((v) => { const p = prod.get(v.product_id); return { v, p, c: comp.get(p.competitor_id) }; })
    .filter(({ v, p, c }) => (!filters.competitor || c?.id === filters.competitor)
      && (!filters.piece || p.piece === filters.piece)
      && (!filters.shape || v.shape === filters.shape)
      && (!filters.metal || v.metal === filters.metal)
      && (!filters.stone_type || v.stone_type === filters.stone_type)
      && (!filters.complete || (filters.complete === 'yes' ? v.complete : !v.complete)))
    .sort((a, b) => (a.c?.name ?? '').localeCompare(b.c?.name ?? '') || a.p.title.localeCompare(b.p.title) || (Number(a.v.carat) || 0) - (Number(b.v.carat) || 0));
}

function productsTab(market, filters) {
  const rows = productRows(market, filters);
  const shown = rows.slice(0, PRODUCT_LIMIT);
  const opt = (list) => [['', 'All'], ...list];
  return `<form class="market-pick" data-form="market-filters" aria-label="Filter products">
      ${select('competitor', 'Competitor', opt(market.competitors.map((c) => [c.id, c.name])), filters.competitor ?? '')}
      ${select('piece', 'Piece', opt(PIECES), filters.piece ?? '')}
      ${select('shape', 'Shape', opt(ids(OPTIONS.shape)), filters.shape ?? '')}
      ${select('metal', 'Metal', opt(ids(OPTIONS.metal)), filters.metal ?? '')}
      ${select('stone_type', 'Stone', opt([...STONES, ['moissanite', 'Moissanite']]), filters.stone_type ?? '')}
      ${select('complete', 'Readable', [['', 'All'], ['yes', 'In the matrix'], ['no', 'Needs a look']], filters.complete ?? '')}
    </form>
    <div class="market-actions"><p class="small-note">${rows.length} ${rows.length === 1 ? 'piece' : 'pieces'}${rows.length > PRODUCT_LIMIT ? `, showing the first ${PRODUCT_LIMIT}` : ''}.</p>
      ${rows.length ? '<button type="button" class="btn" data-action="download-market">Download CSV</button>' : ''}</div>
    ${shown.length ? `<div class="table-wrap"><table class="market-table product-table">
      <thead><tr><th scope="col">Competitor</th><th scope="col">Piece</th><th scope="col">Shape</th><th scope="col">Carat</th><th scope="col">Metal</th><th scope="col">Stone</th><th scope="col">Price</th><th scope="col">Matrix</th></tr></thead>
      <tbody>${shown.map(({ v, p, c }) => `<tr>
        <td>${esc(c?.name ?? '')}</td>
        <td><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)}</a>${v.title && v.title !== 'Default Title' ? `<span class="muted"> · ${esc(v.title)}</span>` : ''}</td>
        <td>${esc(optionLabel('shape', v.shape))}</td>
        <td>${v.carat ? esc(String(Number(v.carat))) : ''}</td>
        <td>${esc(optionLabel('metal', v.metal) || (v.metal ?? ''))}</td>
        <td>${esc(STONES.find(([id]) => id === v.stone_type)?.[1] ?? (v.stone_type === 'moissanite' ? 'Moissanite' : ''))}</td>
        <td>${money(v.price_cents)}</td>
        <td>${v.complete ? 'In' : 'Needs a look'}</td>
      </tr>`).join('')}</tbody>
    </table></div>` : '<p class="quiet-note">No pieces match. Add competitors, then press Check now.</p>'}`;
}

function competitorsTab(market) {
  const status = (c) => (c.status === 'ok' ? `${c.product_count} pieces` : c.status === 'not-collected' ? `Not collected: ${esc(c.note ?? '')}` : c.status === 'error' ? `Last run failed: ${esc(c.note ?? '')}` : 'Waiting for the first check');
  return `${market.competitors.length ? `<div class="closed-list">${market.competitors.map((c) => `<div class="competitor-row${c.active ? '' : ' is-paused'}">
        <span><span class="need-name">${esc(c.name)}</span><a class="muted" href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.url.replace(/^https:\/\//, ''))}</a></span>
        <span>${esc(METHOD[c.method] ?? '')}<span class="muted"> · ${status(c)}</span></span>
        <span class="hist-date">Checked ${esc(date(c.last_checked_at))}${c.check_requested ? ' · check asked for' : ''}</span>
        <span class="competitor-actions">
          ${c.active ? `<button type="button" class="link-button" data-action="check-now" data-id="${esc(c.id)}" data-write>Check now</button>
          <button type="button" class="link-button" data-action="pause" data-id="${esc(c.id)}" data-write>Pause</button>`
          : `<button type="button" class="link-button" data-action="resume" data-id="${esc(c.id)}" data-write>Resume</button>`}
        </span>
      </div>`).join('')}</div>` : '<p class="quiet-note">No competitors yet. Add the first one below.</p>'}
    <form class="panel add-competitor" data-form="add-competitor">
      <h2 class="display display-s">Add a competitor</h2>
      <div class="field"><label for="c-name">Name</label><input id="c-name" name="name" required maxlength="120" autocomplete="off"></div>
      <div class="field"><label for="c-url">Website</label><input id="c-url" name="url" required inputmode="url" placeholder="vyor.com.au" autocomplete="off"></div>
      <button type="submit" class="btn" data-write>Add and check</button>
      <p class="small-note">Collected weekly, slowly and politely. Sites that ask crawlers to stay away are left alone and marked Not collected.</p>
    </form>`;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const watchLine = (m) => `${plural(m.competitors.filter((c) => c.active).length, 'competitor', 'competitors')} watched, ${plural(m.products.filter((p) => !p.removed_at).length, 'piece', 'pieces')} on sale.`;

export function renderMarket({ tab = 'matrix', market, pick = DEFAULT_PICK, filters = {}, days = 7, now = new Date(), offline = false }) {
  const head = `<header class="page-head rise">
      <p class="label">Market watch</p>
      <h1 class="display display-l">The market, priced.</h1>
      <p class="lede">${market ? watchLine(market) : ''}</p>
    </header>`;
  if (offline) return `<section class="page">${head}<p class="quiet-note">Market watch needs a connection.</p></section>`;
  if (!market) return `<section class="page">${head}<p class="quiet-note">Loading the market…</p></section>`;
  const body = tab === 'changes' ? changesTab(market, days, now) : tab === 'products' ? productsTab(market, filters) : tab === 'competitors' ? competitorsTab(market) : matrixTab(market, pick);
  return `<section class="page page-wide">${head}${tabs(tab)}<div class="market-body">${body}</div></section>`;
}

const cell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const CSV_COLS = ['competitor', 'title', 'piece', 'shape', 'carat', 'setting', 'band', 'metal', 'stone_type', 'price_aud', 'url'];

export function marketCsv(rows) {
  return [CSV_COLS.join(','), ...rows.map((r) => CSV_COLS.map((k) => cell(r[k])).join(','))].join('\n') + '\n';
}

/** Table rows shaped for the CSV. */
export const csvRows = (market, filters) => productRows(market, filters).map(({ v, p, c }) => ({
  competitor: c?.name ?? '', title: v.title && v.title !== 'Default Title' ? `${p.title} (${v.title})` : p.title, piece: p.piece ?? '', shape: v.shape ?? '', carat: v.carat ?? '',
  setting: v.setting ?? '', band: v.band ?? '', metal: v.metal ?? '', stone_type: v.stone_type ?? '', price_aud: Number.isFinite(v.price_cents) ? v.price_cents / 100 : '', url: p.url,
}));

export { BANDS };
