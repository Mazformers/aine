# Market watch: design

Status: proposed, 23 December 2026. A new part of the AÏNE back office.

## Why

AÏNE's prices come from a pricing matrix: shape, carat, setting, band and metal turn into a guide price (the website builder's rate card). Today that matrix is set without a clear view of what competitors charge for the same piece. Market watch collects competitors' published products every week, breaks each one into the same details the matrix uses, and shows AÏNE's price next to the market for like-for-like pieces. The aim, in the owner's words: to dominate this industry, by pricing with confidence and seeing every move competitors make.

## Goals

1. The team keeps a list of competitors in the back office and can add or pause one in seconds.
2. Every week, each competitor's published rings, bracelets, earrings and necklaces are collected, with price in AUD and a link.
3. Each product (and each priced variant, such as a carat or metal option) is broken into: piece type, shape, carat, setting, band, metal, stone type.
4. A matrix screen shows, for a chosen piece, the market's low, typical and high price by carat band and competitor, beside AÏNE's guide price and the gap.
5. A changes view shows what moved since last week: new products, removed products, price changes.
6. Filters and a CSV download for marketing.

## Non-goals

- Copying competitors' photos or descriptions. The screen links to each product instead.
- Sites that forbid automated collection in their robots.txt or terms. They are listed as "Not collected" with the reason.
- Signing in to any site, getting round any block or captcha, or collecting anything not shown to the public.
- Changing AÏNE's prices automatically. The matrix informs decisions; people make them.
- Natural-diamond market prices from loose-stone sites (the guides already cite those).

## Anti-goals

- Hammering a competitor's site. Collection is slow (one request every few seconds), weekly, and identifies itself honestly.
- A matrix that compares unlike pieces. A product whose carat or metal cannot be read is kept out of the matrix and listed as "Needs a look", never guessed.
- Any secret key in code or chat.

## Constraints

- Same stack: the aine repository, Supabase, the back office's vanilla JS, Node 22 tests, PGlite for database tests.
- Claude's workspace cannot reach most websites, so collection runs as a scheduled GitHub Actions job, which can.
- The job writes with a Supabase secret key stored only as a GitHub Actions secret. Members read through the existing `is_member()` rules; the public sees nothing.
- AÏNE's guide prices come from the builder's `quote()` in `src/js/builder/price.js`. The rate card is still a placeholder, and the matrix labels AÏNE's column as such until it is final.
- Copy: plain, Australian spelling, no em dashes, "laboratory-grown" in full.

## Approaches

| Decision | Options | Chosen | Why |
| --- | --- | --- | --- |
| Where collection runs | A. Scheduled GitHub Actions job. B. Supabase scheduled function. C. A paid scraping service | A | Free, no time limit per run, already used for publishing; B times out on large catalogues; C costs money and hides how sites are treated |
| How products are read | A. A site's own product feed (Shopify's public product list), then the structured product data on public pages (schema.org Product) found through the site's sitemap. B. Reading page layouts site by site | A | Feeds and structured data are what sites publish for machines, survive redesigns, and need no per-site code; B breaks whenever a site changes |

The owner approved the overall design ("Yes"), with the purpose stated as the pricing matrix.

## The design

### 1. Competitors

A **Market** item joins the back office menu (desktop side menu and phone bottom bar). Its first tab, **Competitors**, lists each competitor: name, website, how it is collected (Shop feed, Product pages, or Not collected with the reason), when it was last checked, how many products were found, and an on or paused switch. "Add competitor" takes a name and a web address. "Check now" asks for a run within the hour (it sets a flag the job reads; the job also runs on a schedule).

### 2. Collection (weekly, Monday 3am Sydney, and on request)

`market/collect.mjs`, run by `.github/workflows/market.yml` on a weekly schedule and hourly when any competitor has "Check now" set.

For each competitor that is on:
1. Read `robots.txt`. If it disallows the paths needed, mark "Not collected: robots.txt" and stop.
2. Try the shop feed: `/products.json?limit=250&page=N` until empty, plus `/meta.json` for the shop's currency. Accept only AUD.
3. Otherwise read the sitemap (`/sitemap.xml` and its children), keep product page addresses, and read each page's schema.org `Product` data (JSON-LD): name, offers (price, currency), and any listed properties.
4. One request every 3 seconds per site, a user agent naming "AÏNE market watch" with the contact address, and a cap of 2,000 products per site per run.
5. Keep only jewellery: rings, bracelets, earrings, necklaces and pendants (from product type, tags and title). Everything else is skipped.

### 3. Reading each product

`market/read.mjs` turns a product (and each variant) into:

| Detail | How it is read | Values |
| --- | --- | --- |
| Piece | product type, tags, title | ring, bracelet, earrings, necklace |
| Shape | title, options, tags | the back office's shape list (17 shapes) |
| Carat | variant option or title: `1.5ct`, `1.50 carat`, `1 1/2 ct` | a number |
| Setting | title, tags | the back office's setting list |
| Band | title, tags | the back office's band list |
| Metal | variant option or title: `18K`, `18ct`, `14k white`, `platinum`, `950 plat` | the back office's metal list (10K to 18K, three colours, platinum); 9K is recorded as 9K and kept out of the matrix |
| Stone type | title, tags, description keywords: laboratory, lab-grown, lab created, created, natural, mined; moissanite and cubic zirconia are recorded as such and kept out of the matrix | laboratory-grown, natural, moissanite, other |
| Price | the variant's price, AUD, as listed (GST included for Australian sites) | cents |

Each detail records whether it was read or missing. A variant enters the matrix only when piece, shape, carat, metal, stone type and price are all read.

The back office's pick lists (`model.js` OPTIONS) are the single source for shapes, settings, bands and metals, so market data and AÏNE's own commissions use the same words.

### 4. Storage (migration 0005)

- `competitors(id, name, url, method, status, note, active, check_requested, last_checked_at, product_count, created_at)`. Members read, add and update.
- `market_products(id, competitor_id, external_id, url, title, piece, first_seen_at, last_seen_at, removed_at)`.
- `market_variants(id, product_id, external_id, title, shape, carat, setting, band, metal, stone_type, price_cents, currency, complete, last_seen_at)`.
- `market_prices(variant_id, price_cents, seen_at)`: one row each time a price is first seen or changes.
- `market_runs(id, competitor_id, started_at, finished_at, found, added, removed, changed, error)`.
- Members may select everything; only the job (service role) writes products, variants, prices and runs. A product not seen in a run is marked removed, not deleted.

### 5. The matrix

The **Matrix** tab is the heart of it. The team picks a piece: piece type, shape, setting, metal and stone type (defaults: ring, round, solitaire, 18K yellow gold, laboratory-grown). The table shows carat bands down the side (0.5 to 0.99, 1 to 1.49, 1.5 to 1.99, 2 to 2.99, 3 and above) and, across:
- **Market low, typical, high**: lowest, median and highest price of complete matching variants that are live, with how many were counted;
- **AÏNE guide**: the builder's `quote()` for that spec at the band's starting carat, labelled "rate card, placeholder" while it is;
- **Gap**: AÏNE against the market median, as a percentage, coloured only when beyond 10%;
- one column per competitor with its median, so you see who prices where.

A cell with fewer than 3 matching variants shows its count and greys out the median. Tapping a cell lists the products behind it, with links.

### 6. Changes

The **Changes** tab lists, for the last 7 days (choose 30 or 90): new products, removed products and price changes (old, new, percentage), newest first, filterable by competitor and piece.

### 7. Products and export

The **Products** tab is the full table with filters (competitor, piece, shape, metal, stone type, price range, complete or "Needs a look") and **Download CSV** of what the filters show.

### 8. Setup the person does once

- Run `0005_market.sql` in Supabase.
- Add two GitHub Actions secrets in the aine repository: `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (the `sb_secret_` key from Supabase, pasted only into GitHub).
- Add competitors in the back office, then press Check now.

## Testing

- `read.mjs`: carat, metal, shape, setting, stone type and piece parsing against a table of real-style titles and options, including fractions, "ct" vs "carat", "18ct" vs "18K", moissanite, 9K, and titles with nothing readable.
- `collect.mjs`: against recorded sample responses (a Shopify feed, a sitemap with JSON-LD pages, a robots.txt that disallows, a non-AUD shop, a failing site), with the network stubbed: politeness delay, caps, removed products, price-change rows, run records.
- Database (PGlite): members read, cannot write products; the public sees nothing; removal marks not deletes.
- Matrix maths: medians, bands, the under-3 rule, the gap, AÏNE's column from `quote()`.
- Browser (demo fixture): the four tabs on phone and desktop.

## Left to the builder

Exact table styling within the back office look; the order of columns beyond the three market figures and AÏNE; how the CSV names its columns; recorded fixture contents.

## Open questions

None for the build. The team adds its own competitor list in the app.
