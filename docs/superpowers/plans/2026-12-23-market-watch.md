# Market watch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Weekly collection of competitors' published jewellery into Supabase, shown in the back office as a pricing matrix beside AÏNE's guide price, with changes, products and competitor management.

**Architecture:** A dependency-free Node collector (`market/`) runs hourly on GitHub Actions and collects each active competitor that is due (7 days) or has Check now set, writing through Supabase's REST API with the secret key from an Actions secret. The back office reads the tables and does the matrix maths in a pure module. AÏNE's guide price comes from the website builder's `quote()`, copied into the back office and kept identical by a test.

**Tech Stack:** Node 22 (built-in fetch, test runner), PGlite 0.6.4, vanilla JS back office, GitHub Actions.

**Spec:** docs/superpowers/specs/2026-12-23-market-watch-design.md

## Global Constraints

- Politeness: robots.txt obeyed; 3 s between requests per site; user agent `AINE-market-watch/1.0 (+https://aineandco.com; no-reply@mail.aineandco.com)`; cap 2,000 products per site per run; AUD only.
- No competitor photos or descriptions stored: title, link, details and price only.
- Matrix uses complete variants only: piece, shape, carat, metal, stone type (laboratory-grown or natural) and price all read; 9K, moissanite and other stones never enter it.
- Shapes, settings, bands and metals use the back office's `OPTIONS` ids from `backoffice/src/js/model.js`.
- Secrets only as GitHub Actions secrets `SUPABASE_URL`, `SUPABASE_SECRET_KEY`.
- Copy: plain, Australian spelling, no em or en dashes, "laboratory-grown" in full.
- Tests, from backoffice/: `node --test 'tests/*.test.mjs'`.

## Review Focus

1. A title with two numbers ("2mm band, 1.5ct oval") must read carat 1.5, not 2. Test in Task 1.
2. A shop whose feed answers 404 or HTML must fall back to the sitemap, and a site with neither ends as "Not collected: no product data", not a crash. Test in Task 2.
3. A price change of zero (same price re-seen) must not add a price row. Test in Task 2.
4. A matrix cell with one or two variants shows its count and no bold median. Test in Task 4.
5. A competitor URL typed without https or with a path ("vyor.com.au/collections") is saved as its origin. Test in Task 3.

---

### Task 1: Reading a product

**Files:** Create `market/read.mjs`; Test `backoffice/tests/market-read.test.mjs`.

**Produces:** `readVariant({ title, productType, tags, options, description, price, currency }) -> { piece, shape, carat, setting, band, metal, stone_type, price_cents, currency, complete }`; `isJewellery(product) -> boolean`; `MATRIX_STONES = ['laboratory-grown', 'natural']`. Ids from `OPTIONS` (import `../backoffice/src/js/model.js`); metal adds `9k-yellow|9k-white|9k-rose` (kept out); stone adds `moissanite`, `other`.

- [ ] Tests (table): `1.5ct` `1.50 carat` `1 1/2 ct` `1½ct` → 1.5; `2mm band 1.5ct oval` → 1.5; `18ct yellow gold` `18K Yellow Gold` `yellow gold 18k` → `18k-yellow`; `Platinum` `950 Plat` → `platinum`; `14k white` → `14k-white`; `9ct` → `9k-yellow` and complete false; `lab grown` `Lab-Grown` `laboratory` `lab created` `created diamond` → laboratory-grown; `natural` `mined` → natural; `moissanite` → moissanite, complete false; shape from title/options incl. `Elongated Cushion` and `Emerald cut`; setting `hidden halo` beats `halo`; band `pavé`/`pave` → pave; piece from product type, tags, then title (`Tennis Bracelet` → bracelet; `Studs` → earrings; `Pendant` → necklace); a title with nothing readable → complete false and no throw; price `"4,250.00"` → 425000.
- [ ] Watch fail, implement, green, commit.

### Task 2: Collecting

**Files:** Create `market/collect.mjs`, `market/run.mjs`, `market/fixtures/` (shop feed page 1 and empty page 2, meta.json AUD and USD, robots allow/deny, sitemap index + product sitemap + two JSON-LD pages); Test `backoffice/tests/market-collect.test.mjs`.

**Produces:**
- `collectSite(competitor, { fetch, sleep, now }) -> { method, status, note, products: [{ external_id, url, title, piece, variants: [readVariant result + external_id, title] }] }`. Order: robots.txt (disallow of `/products.json` and of all product paths → status `not-collected`, note `robots.txt`), shop feed with currency check (non-AUD → `not-collected`, note `Prices not in AUD`), else sitemap + JSON-LD, else `not-collected`, note `No product data`. Sleeps 3000 ms before every request after the first. Stops at 2,000 products.
- `saveRun(db, competitor, result, now) -> { found, added, removed, changed }` against a `db` with `select(table, query)`, `upsert(table, rows, onConflict)`, `insert(table, rows)`, `update(table, match, values)`. Marks products not seen as removed (sets `removed_at`), clears `removed_at` when seen again, adds a `market_prices` row only when a variant is new or its price changed, writes `market_runs`, updates the competitor (`method`, `status`, `note`, `last_checked_at`, `product_count`, `check_requested = false`).
- `restDb(url, key, fetch)` implements that `db` over PostgREST.
- `run.mjs`: reads env, selects active competitors due (`check_requested` or `last_checked_at` null or older than 7 days), collects each in turn, logs one line each, exits 0 even when a site fails (the error goes into `market_runs.error` and the competitor's note).

- [ ] Tests: feed path with variants and AUD; USD shop → not collected; robots deny → not collected and no other request made; feed 404 → sitemap path reading two JSON-LD pages; nothing → not collected; sleeps 3000 between requests (count); cap at 2,000; saveRun twice with one price changed and one product gone → `changed 1`, `removed 1`, one new price row, unchanged price adds none; a product reappearing clears `removed_at`.
- [ ] Watch fail, implement, green, commit.

### Task 3: Database and data layer

**Files:** Create `backoffice/supabase/migrations/0005_market.sql`, `backoffice/tests/market-schema.test.mjs`; Modify `backoffice/src/js/data.js`, `backoffice/tests/fake-client.mjs` (tables), Test `backoffice/tests/market-data.test.mjs`.

**Produces:** tables per spec section 4 (uuid ids, `unique (competitor_id, external_id)` on products, `unique (product_id, external_id)` on variants, `method in ('shop-feed','product-pages','none')`, `status in ('ok','not-collected','error','new')`); members select all; members insert and update `competitors` only; no delete; service role writes everything (it bypasses RLS). data.js: `loadMarket() -> { competitors, products, variants, prices, runs }` (fail soft to empties), `addCompetitor({ name, url })` (url normalised by `originOf(url)`, exported), `setCompetitor(id, { active })`, `requestCheck(id)`; all writes refused offline.

- [ ] Tests: member can add and pause a competitor, cannot insert products/variants/prices/runs, cannot delete; anon sees nothing; duplicate external ids refused; `originOf('vyor.com.au/collections')` → `https://vyor.com.au`, `originOf('http://Shop.com.au/')` → `https://shop.com.au`, bad input throws `Enter a website address, for example vyor.com.au`.
- [ ] Watch fail, implement, green, commit.

### Task 4: Matrix maths and AÏNE's price

**Files:** Create `backoffice/src/js/market.js`, `backoffice/src/js/aine-price/{price,rates,options}.js` (copies of `src/js/builder/`); Test `backoffice/tests/market-model.test.mjs`.

**Produces:** `BANDS = [{ id:'0.5', from:0.5, to:0.99 }, { id:'1', from:1, to:1.49 }, { id:'1.5', from:1.5, to:1.99 }, { id:'2', from:2, to:2.99 }, { id:'3', from:3, to:Infinity }]`; `median(numbers)`; `matrix({ variants, products, competitors, pick }) -> { rows: [{ band, n, low, typical, high, thin, aine, gap, byCompetitor: { [id]: { n, typical } } }] }` where pick = `{ piece, shape, setting, metal, stone_type }` (setting may be `any`), only live products (`removed_at` null) and complete variants, `thin = n < 3`, `aine = aineGuide(pick, band.from)`, `gap = (aine - typical) / typical`; `aineGuide(pick, carat) -> cents|null` via `quote()` with grams = the setting's lower grams, band mapped (`split-shank` → `split`, `pave`/`half-pave` → `pave`, else `plain`), null for pieces other than ring or settings the rate card lacks; `changes({ products, variants, prices, since }) -> [{ kind:'new'|'removed'|'price', at, product, variant?, from?, to?, pct? }]` newest first.

- [ ] Tests: copies identical to `src/js/builder` byte for byte; medians odd/even; a removed product and an incomplete variant are excluded; thin flag at 2; gap sign; aineGuide null for toi-et-moi and bracelet; changes lists a 5% rise with pct 0.05.
- [ ] Watch fail, implement, green, commit.

### Task 5: The Market screen

**Files:** Create `backoffice/src/js/views/market.js`; Modify `router.js` (`#market`, `#market/<tab>` with tabs matrix, changes, products, competitors), `views/nav.js` (Market link and tab), `app.js` (screen, forms `add-competitor`, actions `pause`, `resume`, `check-now`, `download-market`, matrix pick form, filters), `src/css/app.css`; Test `backoffice/tests/market-view.test.mjs`; demo fixture gains sample market data.

**Produces:** `renderMarket({ tab, market, pick, filters, now })`. Matrix: pick selects (defaults ring, round, solitaire, 18k-yellow, laboratory-grown), table columns Carat, Market low, Typical, High, Count, AÏNE guide (header note "rate card, placeholder"), Gap, then one column per competitor; thin cells `class="thin"`; gap beyond ±10% marked. Changes: 7/30/90 day switch. Products: filters and `Download CSV` (`marketCsv(rows)` exported: header `competitor,title,piece,shape,carat,setting,band,metal,stone_type,price_aud,url`). Competitors: list with method, status/note, last checked, count, Pause/Resume, Check now (all `data-write`), add form (name, website). Product titles link out with `rel="noopener"`.

- [ ] Tests: matrix table headers and a known cell; thin cell; competitor columns; changes text `Price up 5%`; CSV quoting; add form fields; offline marks `data-write`; nav has Market.
- [ ] Watch fail, implement, green, browser check in the demo on phone and desktop, commit.

### Task 6: Schedule and README

**Files:** Create `.github/workflows/market.yml` (hourly cron `17 * * * *`, `workflow_dispatch`, Node 22, `node market/run.mjs`, env from secrets, `permissions: contents: read`); Modify `backoffice/README.md` (Market watch setup: run 0005, two Actions secrets, add competitors, Check now, what Not collected means); Test in `backoffice/tests/deploy.test.mjs`.

- [ ] Tests: workflow has the cron, dispatch, the two secrets by name, read-only permissions, no key text; README strings present.
- [ ] Commit; full suite; build.
