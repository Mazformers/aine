// Collects one competitor's published jewellery, politely, and saves what changed.
// Order: robots.txt, then the shop's own product feed, then structured product data on public
// pages found through the sitemap. Nothing is collected from a site that asks crawlers not to.

import { readVariant, isJewellery } from './read.mjs';

export const USER_AGENT = 'AINE-market-watch/1.0 (+https://aineandco.com; no-reply@mail.aineandco.com)';
export const PAUSE_MS = 3000;
export const MAX_PRODUCTS = 2000;
const PAGE_SIZE = 250;

// ---------- robots.txt ----------

/** Whether a path may be fetched under the rules for all crawlers (or for this one by name). */
export function isAllowed(robotsTxt, path) {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of String(robotsTxt ?? '').split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === 'user-agent') {
      if (!lastWasAgent) { current = { agents: [], rules: [] }; groups.push(current); }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (current && (key === 'allow' || key === 'disallow')) current.rules.push({ allow: key === 'allow', pattern: value });
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && USER_AGENT.toLowerCase().startsWith(a)));
  const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  let best = null;
  for (const r of rules) {
    if (!r.pattern) continue; // "Disallow:" with nothing allows everything
    const re = new RegExp('^' + r.pattern.replace(/[.+?^${}()|[\]\\]/g, (c) => (c === '$' ? '$' : `\\${c}`)).replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(path) && (!best || r.pattern.length > best.pattern.length || (r.pattern.length === best.pattern.length && r.allow))) best = r;
  }
  return best ? best.allow : true;
}

// ---------- fetching, slowly ----------

function politeFetcher({ fetch, sleep }) {
  let first = true;
  return async (url) => {
    if (!first) await sleep(PAUSE_MS);
    first = false;
    try {
      return await fetch(url, { headers: { 'user-agent': USER_AGENT, accept: 'application/json, text/html, application/xml;q=0.9, */*;q=0.8' } });
    } catch (err) {
      return { ok: false, status: 0, text: async () => '', json: async () => { throw err; } };
    }
  };
}

const asJson = async (res) => { try { return await res.json(); } catch { return null; } };
const asText = async (res) => { try { return await res.text(); } catch { return ''; } };
const tagList = (tags) => (Array.isArray(tags) ? tags : String(tags ?? '').split(',')).map((t) => t.trim()).filter(Boolean);
const stripHtml = (html) => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 2000);

// ---------- the shop feed ----------

async function fromShopFeed(origin, get, robots) {
  if (!isAllowed(robots, '/products.json')) return null;
  const products = [];
  let currency = null;
  for (let page = 1; products.length < MAX_PRODUCTS; page++) {
    const res = await get(`${origin}/products.json?limit=${PAGE_SIZE}&page=${page}`);
    const body = res.ok ? await asJson(res) : null;
    if (!body || !Array.isArray(body.products)) return page === 1 ? null : { products, currency };
    if (page === 1) {
      currency = await shopCurrency(origin, get, robots);
      if (currency && currency !== 'AUD') return { products: [], currency };
    }
    if (!body.products.length) break;
    for (const p of body.products) {
      if (products.length >= MAX_PRODUCTS) break;
      const tags = tagList(p.tags);
      if (!isJewellery({ title: p.title, productType: p.product_type, tags })) continue;
      const description = stripHtml(p.body_html);
      const variants = (p.variants ?? []).map((v) => ({
        external_id: String(v.id),
        title: v.title,
        ...readVariant({
          title: p.title, productType: p.product_type, tags, description,
          options: [v.option1, v.option2, v.option3, v.title].filter((o) => o && o !== 'Default Title'),
          price: v.price, currency: currency ?? 'AUD',
        }),
      }));
      products.push({ external_id: String(p.id), url: `${origin}/products/${p.handle}`, title: p.title, piece: variants[0]?.piece ?? null, variants });
    }
    if (body.products.length < PAGE_SIZE) break;
  }
  return { products, currency: currency ?? 'AUD' };
}

/** The shop's currency from its public shop details. An Australian domain counts as AUD when that page is not available. */
async function shopCurrency(origin, get, robots) {
  if (isAllowed(robots, '/meta.json')) {
    const meta = await asJson(await get(`${origin}/meta.json`));
    if (meta?.currency) return String(meta.currency).toUpperCase();
  }
  return new URL(origin).hostname.endsWith('.au') ? 'AUD' : null;
}

// ---------- product pages ----------

const locs = (xml) => [...String(xml).matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));

async function productPageUrls(origin, get, robots) {
  if (!isAllowed(robots, '/sitemap.xml')) return [];
  const root = await get(`${origin}/sitemap.xml`);
  if (!root.ok) return [];
  const xml = await asText(root);
  let pages = [];
  if (/<sitemapindex/i.test(xml)) {
    const maps = locs(xml);
    const productMaps = maps.filter((u) => /product/i.test(u));
    for (const map of (productMaps.length ? productMaps : maps).slice(0, 10)) {
      const res = await get(map);
      if (res.ok) pages.push(...locs(await asText(res)));
      if (pages.length >= MAX_PRODUCTS) break;
    }
  } else pages = locs(xml);
  return pages.filter((u) => u.startsWith(origin) && /\/products?\//i.test(u) && isAllowed(robots, new URL(u).pathname)).slice(0, MAX_PRODUCTS);
}

function productsInJsonLd(html) {
  const out = [];
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(visit);
    const type = [].concat(node['@type'] ?? []);
    if (type.includes('Product') || type.includes('ProductGroup')) out.push(node);
    if (node['@graph']) visit(node['@graph']);
    if (node.hasVariant) visit(node.hasVariant);
  };
  for (const m of String(html).matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { visit(JSON.parse(m[1].trim())); } catch { /* a broken block is skipped */ }
  }
  return out;
}

async function fromProductPages(origin, get, robots) {
  const urls = await productPageUrls(origin, get, robots);
  if (!urls.length) return null;
  const products = [];
  for (const url of urls) {
    const res = await get(url);
    if (!res.ok) continue;
    const found = productsInJsonLd(await asText(res));
    const main = found.find((p) => p.offers) ?? found[0];
    if (!main) continue;
    const productType = [].concat(main.category ?? []).join(' ');
    if (!isJewellery({ title: main.name, productType, tags: [] })) continue;
    const offers = [].concat(main.offers ?? []).flatMap((o) => (o['@type'] === 'AggregateOffer' && o.offers ? [].concat(o.offers) : [o]));
    const variants = offers.map((o, i) => ({
      external_id: String(o.sku ?? o['@id'] ?? `${url}#${i}`),
      title: o.name ?? main.name,
      ...readVariant({
        title: main.name, productType, tags: [], description: stripHtml(main.description),
        options: [o.name].filter(Boolean),
        price: o.price ?? o.lowPrice, currency: o.priceCurrency ?? '',
      }),
    }));
    products.push({ external_id: url, url, title: main.name, piece: variants[0]?.piece ?? null, variants });
  }
  return products.length ? { products } : null;
}

// ---------- one site ----------

export async function collectSite(competitor, { fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const origin = new URL(competitor.url).origin;
  const get = politeFetcher({ fetch, sleep });
  const robotsRes = await get(`${origin}/robots.txt`);
  const robots = robotsRes.ok ? await asText(robotsRes) : '';
  const done = (method, status, note, products = []) => ({ method, status, note, products });

  const feedAllowed = isAllowed(robots, '/products.json');
  const pagesAllowed = isAllowed(robots, '/sitemap.xml') || isAllowed(robots, '/products/');
  if (!feedAllowed && !pagesAllowed) return done('none', 'not-collected', 'robots.txt');

  const feed = await fromShopFeed(origin, get, robots);
  if (feed) {
    if (feed.currency && feed.currency !== 'AUD') return done('shop-feed', 'not-collected', 'Prices not in AUD');
    return done('shop-feed', 'ok', '', feed.products);
  }
  const pages = await fromProductPages(origin, get, robots);
  if (pages) return done('product-pages', 'ok', '', pages.products);
  return done('none', 'not-collected', 'No product data');
}

// ---------- saving ----------

/**
 * Saves one run. db: { select(table, filters), upsert(table, rows, onConflict), insert(table, rows), update(table, filters, values) }.
 * A run that collected nothing (not collected, or an error) leaves the products as they were.
 */
export async function saveRun(db, competitor, result, now) {
  const at = now.toISOString();
  const counts = { found: 0, added: 0, removed: 0, changed: 0 };

  if (result.status === 'ok') {
    const before = await db.select('market_products', { competitor_id: competitor.id });
    const known = new Map(before.map((p) => [p.external_id, p]));
    const seen = new Set();
    counts.found = result.products.length;

    const rows = result.products.map((p) => {
      seen.add(p.external_id);
      const row = { competitor_id: competitor.id, external_id: p.external_id, url: p.url, title: p.title, piece: p.piece, last_seen_at: at, removed_at: null };
      if (!known.has(p.external_id)) { row.first_seen_at = at; counts.added += 1; }
      return row;
    });
    const saved = rows.length ? await db.upsert('market_products', rows, 'competitor_id,external_id') : [];
    const idOf = new Map(saved.map((s) => [s.external_id, s.id]));

    const productIds = saved.map((s) => s.id);
    const oldVariants = productIds.length ? await db.select('market_variants', { product_id: productIds }) : [];
    const oldPrice = new Map(oldVariants.map((v) => [`${v.product_id}|${v.external_id}`, v.price_cents]));
    const variantRows = result.products.flatMap((p) => p.variants.map((v) => ({
      product_id: idOf.get(p.external_id), external_id: v.external_id, title: v.title,
      shape: v.shape, carat: v.carat, setting: v.setting, band: v.band, metal: v.metal, stone_type: v.stone_type,
      price_cents: v.price_cents, currency: v.currency, complete: v.complete, last_seen_at: at,
    })));
    const savedVariants = variantRows.length ? await db.upsert('market_variants', variantRows, 'product_id,external_id') : [];
    const priceRows = [];
    for (const v of savedVariants) {
      const key = `${v.product_id}|${v.external_id}`;
      const had = oldPrice.has(key);
      if (!had || oldPrice.get(key) !== v.price_cents) {
        if (v.price_cents) priceRows.push({ variant_id: v.id, price_cents: v.price_cents, seen_at: at });
        if (had) counts.changed += 1;
      }
    }
    if (priceRows.length) await db.insert('market_prices', priceRows);

    const gone = before.filter((p) => !seen.has(p.external_id) && !p.removed_at);
    for (const p of gone) await db.update('market_products', { id: p.id }, { removed_at: at });
    counts.removed = gone.length;
  }

  await db.insert('market_runs', [{ competitor_id: competitor.id, started_at: at, finished_at: new Date().toISOString(), ...counts, error: result.status === 'error' ? result.note : null }]);
  const update = { method: result.method, status: result.status, note: result.note || null, last_checked_at: at, check_requested: false };
  if (result.status === 'ok') update.product_count = counts.found;
  await db.update('competitors', { id: competitor.id }, update);
  return counts;
}

// ---------- the database over Supabase's REST API ----------

export function restDb(url, key, fetch = globalThis.fetch) {
  const base = `${url.replace(/\/$/, '')}/rest/v1`;
  const headers = { apikey: key, 'content-type': 'application/json' };
  const filterQs = (f) => Object.entries(f).map(([k, v]) => `${encodeURIComponent(k)}=${Array.isArray(v) ? `in.(${v.map((x) => encodeURIComponent(x)).join(',')})` : `eq.${encodeURIComponent(v)}`}`).join('&');
  const call = async (method, path, body, prefer) => {
    const res = await fetch(`${base}/${path}`, { method, headers: { ...headers, ...(prefer ? { prefer } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (!res.ok) throw new Error(`${method} ${path.split('?')[0]}: ${res.status} ${await res.text()}`);
    return res.status === 204 ? null : res.json().catch(() => null);
  };
  const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
  return {
    async select(table, f = {}) {
      const arrays = Object.entries(f).filter(([, v]) => Array.isArray(v));
      if (arrays.length && arrays[0][1].length > 100) {
        const [k, list] = arrays[0];
        const out = [];
        for (const part of chunks(list, 100)) out.push(...await this.select(table, { ...f, [k]: part }));
        return out;
      }
      return (await call('GET', `${table}?select=*${Object.keys(f).length ? `&${filterQs(f)}` : ''}`)) ?? [];
    },
    async upsert(table, rows, onConflict) {
      const out = [];
      for (const part of chunks(rows, 500)) out.push(...((await call('POST', `${table}?on_conflict=${onConflict}`, part, 'resolution=merge-duplicates,return=representation')) ?? []));
      return out;
    },
    async insert(table, rows) {
      for (const part of chunks(rows, 500)) await call('POST', table, part, 'return=minimal');
    },
    async update(table, f, values) { await call('PATCH', `${table}?${filterQs(f)}`, values, 'return=minimal'); },
  };
}
