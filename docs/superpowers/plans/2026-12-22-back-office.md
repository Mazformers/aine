# AÏNE Back Office Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A private, installable AÏNE back office on GitHub Pages where three signed-in people track every enquiry from first contact to delivery, readable offline.

**Architecture:** A static vanilla-JS app in `backoffice/`, built by a small `build.mjs` into `backoffice/dist/` and deployed to GitHub Pages by a workflow. Data lives in Supabase (Postgres + email-link sign-in) behind row-level security that admits only listed members; the public website can only call one insert-only function. A service worker caches the app shell, and an IndexedDB snapshot of the data lets every screen render offline, read-only.

**Tech Stack:** HTML, CSS, ES modules, no framework. `@supabase/supabase-js@2.121.0` from `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm` at runtime only. Node 22 built-in test runner; `@electric-sql/pglite@0.6.4` (dev only) to run the SQL migration in tests; Playwright + `/usr/bin/google-chrome` for visual checks (already in the workspace at `/home/claude/scratch/shot.py`).

**Spec:** `docs/superpowers/specs/2026-12-22-back-office-design.md`. Approved look: canvas https://claude.ai/artifact/72osBz1PYYnjnPSUQQjuuX (files in `/home/claude/aine_backoffice/project/`: `Main.dc.html` Today, `Board.dc.html`, `Client.dc.html`).

## Global Constraints

- Palette, exactly: Black `#2A1D16` (nav, structure), Cream `#F8F4EE` (page), Linen `#F2EDE3`, Cocoa Deep `#6B4D3A` (stage panels), Cocoa `#7D5A44` (secondary text on cream), Stone `#9A7260` (hairlines and outlines only), line-dark `#4A3328`, Gold `#C4AA7E` (accent on dark only, never text on cream), Rust `#A4533A` (quiet flag), hairline `#E3D9CC`, card `#FFFDF9`.
- Type: Cormorant 300 for display and numbers; Cormorant Garamond for body, labels as 11–12px caps at 0.26–0.32em tracking. No sans-serif.
- Stages, in order, ids and labels: `enquiry` Enquiry, `replied` Replied, `render` Render, `approved` Approved, `maker` With the maker, `balance` Balance due, `delivered` Delivered; plus `closed` Closed (off the board).
- Sources: `website` Website brief, `instagram` Instagram, `email` Email, `referral` Referral, `pinterest` Pinterest, `other` Other. Segments: `A`, `B`, `C`, `D`.
- Quiet: 5 or more whole days since `last_contact_at` (or `created_at` if none), on any stage except `delivered` and `closed`.
- Money in whole AUD cents as integers in the database; shown as `$7,900`.
- No secrets in the repository. Only the Supabase project URL and anon key go in `backoffice/src/js/config.js` (and the website's `src/js/config.js`), as placeholders `https://YOUR-PROJECT.supabase.co` and `YOUR-ANON-KEY` until the owner fills them.
- The anon role can execute `submit_brief` and nothing else: no select, insert, update or delete on any table.
- Offline is read-only: every control that writes is `disabled` with the note "You are offline. Changes will be possible once you reconnect." Nothing is queued.
- Every value from the database or the website is escaped before it joins HTML (`esc()` from `backoffice/src/js/html.js`).
- All motion stops under `prefers-reduced-motion: reduce`; every element's finished look is in its own style.
- Test command: `cd backoffice && node --test 'tests/*.test.mjs'` (a directory argument fails on Node 22). Website tests stay `node --test 'tests/*.test.mjs'` at the repo root.
- Copy: plain, short sentences, no em dashes; Australian spelling (enquiry, jewellery, colour).

## Review Focus

1. **An anonymous caller floods or abuses `submit_brief`** (huge fields, missing name, script tags). Expected: required name and email checked, every text field cut to its limit, stored as plain text, rendered escaped. Pinned by Task 1 and Task 7 tests.
2. **Someone signs in who is not on the members list** (a removed partner, a guessed email). Expected: they see "This account does not have access" and no rows. Pinned by Task 1 (RLS) and Task 6 tests.
3. **The app is opened offline before it has ever synced.** Expected: a clear "Connect once to load your records" screen, no crash. Pinned by Task 4 test.
4. **A shared or lost device after sign-out.** Expected: the offline snapshot is deleted on sign-out, so the next person sees nothing cached. Pinned by Task 4 and Task 6 tests.
5. **Two people change the same record within seconds** (one moves the card, one logs a contact). Expected: both history entries kept; the record shows the later stage; the board refreshes from the server after each write. Pinned by Task 4 test.

---

### Task 1: Database schema and security

**Files:**
- Create: `backoffice/package.json`, `backoffice/.gitignore`, `backoffice/supabase/migrations/0001_back_office.sql`
- Test: `backoffice/tests/schema.test.mjs`

**Interfaces:**
- Produces tables `public.members(email text primary key, name text not null, initials text not null)`, `public.enquiries`, `public.history`, and function `public.submit_brief(payload jsonb) returns uuid`.
- `enquiries` columns: `id uuid pk default gen_random_uuid()`, `created_at timestamptz default now()`, `client_name text not null`, `email text`, `phone text`, `instagram text`, `for_whom text`, `source text not null check (in Sources)`, `segment text check (in A–D)`, `owner_email text references members(email)`, `stage text not null default 'enquiry' check (in Stages)`, `closed_reason text`, `shape, size, setting, band, metal, guide_range, wears_now, occasion_date, notes text`, `quote_cents int`, `deposit_cents int`, `deposit_paid_on date`, `balance_cents int`, `balance_paid_on date`, `maker_cost_cents int`, `maker_ref text`, `maker_sent_on date`, `maker_due_on date`, `maker_received_on date`, `next_step text`, `next_step_owner text references members(email)`, `next_step_due date`, `last_contact_at timestamptz`, `updated_at timestamptz default now()`.
- `history` columns: `id uuid pk`, `enquiry_id uuid references enquiries on delete cascade`, `at timestamptz default now()`, `kind text check (in 'contact','note','stage','payment','created')`, `actor text not null` (member email or `website`), `body text not null`.

- [ ] **Step 1: Write the failing tests** in `backoffice/tests/schema.test.mjs`. Before each test, create a PGlite instance, run a stub that creates schema `auth` with `auth.jwt()` returning `current_setting('test.jwt', true)::jsonb` and roles `anon` and `authenticated`, then run the migration. Tests:
  - `members can read and write enquiries`: with role `authenticated` and jwt `{"email":"you@aine.test"}` (a member), insert then select returns 1 row.
  - `signed-in non-members see nothing and cannot write`: jwt `{"email":"stranger@x.test"}`; select returns 0 rows; insert throws.
  - `anon cannot touch tables`: role `anon`; select on enquiries, history and members each throws.
  - `submit_brief creates an enquiry and a history entry`: as anon, `select submit_brief('{"name":"Sam","email":"sam@x.test","shape":"Oval","guide_range":"$6,950 to $9,600 AUD"}')` returns a uuid; as postgres the row has `source='website'`, `stage='enquiry'`, `client_name='Sam'`, and one history row `kind='created'`, `actor='website'`.
  - `members cannot delete`: as a member, delete affects 0 rows.
  - `submit_brief refuses a brief without a name or a valid email`: both raise.
  - `submit_brief cuts long fields`: a 5,000-character `notes` is stored as 1,000 characters; `name` cut to 120.
- [ ] **Step 2: Run** `cd backoffice && npm install && node --test tests/schema.test.mjs`. Expected: FAIL, migration file missing.
- [ ] **Step 3: Write the migration.** RLS on all three tables; for `authenticated`, separate `select`, `insert` and `update` policies (no `delete` policy, so records are removed only by the owner in the Supabase dashboard), each using and with check `exists (select 1 from public.members m where m.email = auth.jwt()->>'email')`; members table readable by members only. `submit_brief` is `security definer`, `set search_path = public`, validates name non-blank and email matching `^[^@\s]+@[^@\s]+\.[^@\s]+$`, applies limits (name 120, email 200, notes 1,000, wears_now 500, every other text 200), inserts the enquiry and a `created` history row with body `Brief received from the website.`. `revoke all on all tables in schema public from anon; grant execute on function submit_brief(jsonb) to anon;`. A trigger keeps `updated_at` current.
- [ ] **Step 4: Run the tests.** Expected: PASS, 7 tests.
- [ ] **Step 5: Commit** "Add back office database schema".

### Task 2: Domain rules

**Files:** Create `backoffice/src/js/model.js`, `backoffice/src/js/html.js`. Test `backoffice/tests/model.test.mjs`.

**Interfaces (Produces):**
- `STAGES` (array of `{id,label}` incl. `closed` last), `BOARD_STAGES` (the seven), `SOURCES`, `SEGMENTS`, `labelOf(list, id)`.
- `daysSince(iso, now: Date) -> int` (whole days, floor).
- `isQuiet(rec, now) -> bool`.
- `nextStage(id) -> id | null` (`delivered` → null).
- `needsToday(recs, now) -> [{rec, reason}]`: reasons in this priority, one per record: `New brief` (stage enquiry, no contact yet), `Quiet for N days`, `Next step due` (next_step_due ≤ today), `Balance due` (stage balance). Sorted by reason priority then oldest first.
- `stageCounts(recs) -> {[id]: n}` for board stages.
- `conversionBySegment(recs, now, days=90) -> [{segment, enquiries, approved, rate}]`: among records created in the window, approved = stage index ≥ approved and not closed; rate 0–1, `null` when no enquiries.
- `sourcesThisMonth(recs, now)`, `approvedThisMonth(recs, now, histories) -> {count, cents}` (stage entries to `approved` dated this calendar month, Australia/Sydney).
- `commissionStats(recs, now, days=90) -> {count, averageCents, marginRate}` over records approved or later in the window (margin = 1 − maker cost ÷ (quote ÷ 1.1), records without both figures left out; `null`s when none).
- `askedFor(recs, field: 'metal'|'size'|'shape'|'setting') -> [{value, n}]`, most asked first, `Not sure` and blanks left out.
- `formatCents(n) -> "$7,900"`; `esc(s)` in `html.js` escapes `& < > " '`.

- [ ] **Step 1: Write failing tests**, including: `isQuiet` true at 5 days, false at 4, false on delivered; `needsToday` gives one reason per record in the stated priority; `conversionBySegment` returns `rate: null` for an empty segment; `formatCents(790000) === '$7,900'`; `commissionStats` margin on quote 1,100,000 and maker cost 250,000 is 0.75; `askedFor` drops `Not sure`; `esc('<b>&"\'')` equals `&lt;b&gt;&amp;&quot;&#39;`.
- [ ] **Step 2: Run, expect FAIL** (module missing).
- [ ] **Step 3: Implement.** Pure functions, no DOM.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** "Add back office domain rules".

### Task 3: Pasted brief parser

**Files:** Create `backoffice/src/js/brief-parse.js`. Test `backoffice/tests/brief-parse.test.mjs`.

**Interfaces:** `parseBrief(text: string) -> {client_name, email, shape, size, setting, band, metal, guide_range, wears_now, occasion_date, notes}` with missing fields omitted. Reads FormSubmit's table email pasted as text: lines `key<TAB or 2+ spaces or colon>value` for the website keys `name, email, wears_now, date, notes, shape, size, setting, band, metal, guide_range` (see `src/js/builder/brief.js`). Values `Not sure` and `Not shown` are dropped.

- [ ] **Step 1: Failing tests:** a tab-separated sample, a colon-separated sample, and one with extra lines and blank values each parse to the expected object; unknown keys ignored.
- [ ] **Step 2: Run, expect FAIL.** **Step 3: Implement.** **Step 4: Run, expect PASS.** **Step 5: Commit** "Add pasted brief parser".

### Task 4: Data layer and offline snapshot

**Files:** Create `backoffice/src/js/data.js`, `backoffice/src/js/cache.js`. Test `backoffice/tests/data.test.mjs`.

**Interfaces:**
- `cache.js`: `createCache(kind = 'indexeddb' | 'memory') -> { read(): Promise<{records, histories, members, syncedAt} | null>, write(snapshot), clear() }`.
- `data.js`: `createData({ client, cache, isOnline: () => bool, actor: () => email, now: () => Date })` returns:
  - `load() -> {records, histories, members, syncedAt, offline}`: online → select all three tables, write the snapshot, `offline:false`; offline or network error → cached snapshot with `offline:true`; offline with no snapshot → throws `OfflineEmptyError`.
  - writes, each refusing with `OfflineError` when offline, each inserting its history row then calling `load()`: `addEnquiry(fields)` (history `created`), `logContact(id, note)` (sets `last_contact_at`, history `contact`), `moveStage(id, to)` (history `stage` body `Moved to <Label>`), `addNote(id, note)`, `update(id, fields)`, `closeEnquiry(id, reason)` (stage `closed`, history `stage`), `recordPayment(id, kind:'deposit'|'balance', cents, on)`.
  - `signOutClear()` → `cache.clear()`.

- [ ] **Step 1: Failing tests** with a fake `client` (records calls, returns canned rows) and `createCache('memory')`: load online writes the snapshot; load offline returns it with `offline:true`; offline with an empty cache throws `OfflineEmptyError`; every write offline throws `OfflineError` and calls the client zero times; `moveStage` then `logContact` on the same record leaves two history rows and the record at the later stage after reload; `signOutClear` empties the cache.
- [ ] **Step 2: Run, expect FAIL.** **Step 3: Implement**; `cache.js`'s IndexedDB store is `aine-backoffice`/`snapshot`, key `current`. **Step 4: PASS.** **Step 5: Commit** "Add data layer and offline snapshot".

### Task 5: App shell, build, install and offline shell

**Files:** Create `backoffice/build.mjs`, `backoffice/src/index.html`, `backoffice/src/manifest.webmanifest`, `backoffice/src/sw.js`, `backoffice/src/img/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (AÏNE wordmark in Cream on Black, drawn with cairo), `backoffice/src/js/router.js`. Test `backoffice/tests/shell.test.mjs`.

**Interfaces:**
- `build({srcDir:'src', outDir:'dist'})` copies `src` to `dist` and writes into `sw.js` the constant `SHELL = [...]` listing every built file (relative paths), plus a version hash of their contents.
- `router.js`: `parseRoute(hash) -> {name:'today'|'board'|'client'|'new'|'closed'|'signin', id?}`; unknown → `today`.
- `sw.js`: precaches `SHELL` on install, serves them cache-first, deletes old caches on activate, never caches requests to the Supabase origin or the jsdelivr CDN (the CDN module is cached by the browser; the app shows the offline screen if it cannot load).

- [ ] **Step 1: Failing tests:** `parseRoute('#client/abc')` → `{name:'client', id:'abc'}`, `''` → today; after `build()`, `dist/sw.js` contains every file in `dist` except itself in `SHELL`; manifest has `display: "standalone"`, `background_color: "#2A1D16"`, `theme_color: "#2A1D16"`, `start_url: "./"`, three icons; all URLs in `index.html` are relative (no leading `/`), since the site lives under `/<repo>/` on github.io.
- [ ] **Step 2: FAIL.** **Step 3: Implement.** **Step 4: PASS.** **Step 5: Commit** "Add app shell, install and offline shell".

### Task 6: Sign-in and access

**Files:** Create `backoffice/src/js/config.js`, `backoffice/src/js/auth.js`, `backoffice/src/js/app.js`, `backoffice/src/js/views/signin.js`. Test `backoffice/tests/auth.test.mjs`.

**Interfaces:**
- `config.js`: `SUPABASE_URL`, `SUPABASE_ANON_KEY` placeholders (Global Constraints).
- `auth.js`: `createAuth(client) -> { session(), sendLink(email), signOut(), memberFor(email, members) }`; `sendLink` uses `signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: location.href.split('#')[0] } })`.
- `views/signin.js`: `renderSignIn({sent, error}) -> html`; `renderNoAccess(email) -> html` with "This account does not have access" and a sign-out button.
- `app.js`: boots, reads config, shows sign-in when no session, no-access when the session email is not in `members`, else routes. Online state from `navigator.onLine` plus `online`/`offline` events; an offline banner "Offline. Showing records from <time>."; body class `is-offline` disables every `[data-write]` control and shows the offline note.

- [ ] **Step 1: Failing tests:** `sendLink` calls the client with `shouldCreateUser:false`; `memberFor` is case-insensitive; `renderNoAccess` escapes the email; `signOut` calls `data.signOutClear()` before the client's `signOut` (fake call order).
- [ ] **Step 2: FAIL.** **Step 3: Implement.** **Step 4: PASS.** **Step 5: Commit** "Add sign-in and access check".

### Task 7: Today screen

**Files:** Create `backoffice/src/js/views/today.js`, `backoffice/src/js/views/nav.js`, `backoffice/src/css/app.css`. Test `backoffice/tests/today.test.mjs`.

**Interfaces:** `renderNav({route, member, members, online})`, `renderToday({records, histories, members, now, newSinceLastVisit}) -> html`. Layout and copy follow `Main.dc.html`: greeting by Sydney hour (Good morning before 12, Good afternoon before 18, else Good evening); summary line built from counts ("Three people are waiting on a reply. Two briefs came in since you last looked."; numbers 1–9 in words); four figures; Needs you today; Where everything is; What is converting (last 90 days, `—` for null rate); a line under it with average commission and margin from `commissionStats`; What people ask for (top metal, size and shape from `askedFor`); Where enquiries came from this month. The new-briefs count gets class `glow` when `newSinceLastVisit > 0` (last visit kept in `localStorage`).

- [ ] **Step 1: Failing tests:** a fixture with a quiet record shows "Quiet for 6 days"; a client name `<img onerror=x>` appears escaped; an empty dataset shows "No enquiries yet. Add the first one." and no NaN anywhere; the four figures match the fixture.
- [ ] **Step 2: FAIL.** **Step 3: Implement**; CSS ports the mockup's tokens, nav, figures, rows, bars and `rise`/`grow`/`glow` animations with the reduced-motion block. **Step 4: PASS.** **Step 5: Commit** "Add Today screen".

### Task 8: Board

**Files:** Create `backoffice/src/js/views/board.js`, `backoffice/src/js/board-drag.js`. Test `backoffice/tests/board.test.mjs`.

**Interfaces:** `renderBoard({records, members, now, filter:'all'|'mine'|'quiet', me}) -> html` (columns per `Board.dc.html`; each card `<a href="#client/<id>" data-id draggable="true">`, rust when quiet; each card also has a `<select data-write data-move="<id>">` labelled "Move to" for keyboard and touch users). `attachDrag(root, onMove(id, toStage))` wires pointer drag between `[data-stage]` columns and the selects.

- [ ] **Step 1: Failing tests:** filter `quiet` shows only quiet cards; `mine` only `owner_email === me`; column counts match `stageCounts`; delivered cards are never rust; closed records never appear.
- [ ] **Step 2: FAIL.** **Step 3: Implement**; drop or select change calls `data.moveStage`, then re-renders. **Step 4: PASS.** **Step 5: Commit** "Add the board".

### Task 9: Client record, new enquiry, closed list

**Files:** Create `backoffice/src/js/views/client.js`, `backoffice/src/js/views/new.js`, `backoffice/src/js/views/closed.js`, `backoffice/src/js/ring-drawing.js`. Test `backoffice/tests/client.test.mjs`.

**Interfaces:**
- `renderClient({rec, history, members, now}) -> html` per `Client.dc.html`: header with name, piece line (shape, setting, metal), quote, segment, source; buttons Log a contact, Move to <next stage> (absent on delivered), Close; stage line; next step; history newest first with add-note form; brief; money (deposit and balance with paid dates, maker's cost); maker. Every form and button that writes carries `data-write`.
- `ringDrawing({shape, setting}) -> svg`: the line drawing from the mockup, centre stone path by shape (reuse the website's `STONE_PATHS` by copying `src/js/builder/drawing.js` paths into this file), side stones for three stone.
- `renderNew({draft}) -> html`: name, source, contact fields, owner, what they want, plus a "Paste a website brief" box that fills fields via `parseBrief`.
- `renderClosed({records}) -> html`: name, closed date, reason, newest first.

- [ ] **Step 1: Failing tests:** no "Move to" on a delivered record; history newest first; a record with no brief fields shows "No brief yet"; money shows "Not paid" when no date; pasting the Task 3 sample fills name and shape in the rendered draft; all fields escaped.
- [ ] **Step 2: FAIL.** **Step 3: Implement**, wiring forms to the Task 4 writes in `app.js`. **Step 4: PASS.** **Step 5: Commit** "Add client record, new enquiry and closed list".

### Task 10: Website briefs flow into the back office

**Files:** Modify `src/js/config.js`, `src/js/builder/brief.js`, `tests/brief.test.mjs` (website, repo root).

**Interfaces:** `config.js` gains `SUPABASE_URL`, `SUPABASE_ANON_KEY` (placeholders). `createSender(fetchImpl)` keeps its contract (`{ok}` / `{ok:false,error:SEND_ERROR}`, in-flight sharing); `send(fields)` now also POSTs `{"payload": <fields mapped to submit_brief keys>}` to `${SUPABASE_URL}/rest/v1/rpc/submit_brief` with headers `apikey` and `Authorization: Bearer <anon key>`. The brief counts as sent when either request succeeds. While the URL is still the placeholder, the Supabase call is skipped.

- [ ] **Step 1: Failing tests:** both requests made when configured; skipped when placeholder; email fails but Supabase succeeds → `{ok:true}`; both fail → `SEND_ERROR`; still one call each for two sends in flight.
- [ ] **Step 2: FAIL.** **Step 3: Implement.** **Step 4: PASS**, and the whole website suite still passes. **Step 5: Commit** "Send website briefs to the back office".

### Task 11: Deploy, setup guide and visual check

**Files:** Create `.github/workflows/backoffice-pages.yml`, `backoffice/README.md`, `backoffice/tests/fixtures/demo.html` (loads the app with a fake client and sample data; not copied to `dist`). Test `backoffice/tests/deploy.test.mjs`.

- [ ] **Step 1: Failing tests:** the workflow builds with `node build.mjs` in `backoffice/` and deploys `backoffice/dist` with `actions/upload-pages-artifact` and `actions/deploy-pages`; `dist/` contains no `tests/` or `fixtures/` file; README contains each setup step below.
- [ ] **Step 2: FAIL.** **Step 3: Write** the workflow and README. README steps for the owner: create a Supabase project; run `0001_back_office.sql` in its SQL editor; add the three people to `members`; in Authentication turn off sign-ups and set the site URL and redirect URL to the Pages address; copy the project URL and anon key into both `config.js` files; create the GitHub repository, push, set Pages source to GitHub Actions; open the address on each phone and Add to Home Screen.
- [ ] **Step 4: PASS.** Then serve `backoffice/tests/fixtures/demo.html` locally and screenshot Today, Board and a client record at 1440×900 and 390×844 with `/home/claude/scratch/shot.py`; compare against the mockups; check offline mode by toggling the fake `isOnline`. Expected: matches the mockups' layout, no sideways scroll at 390px, write controls disabled offline.
- [ ] **Step 5: Commit** "Add Pages deploy, setup guide and demo".

## Final checks

- Run `cd backoffice && node --test 'tests/*.test.mjs'` and, at the repo root, `node --test 'tests/*.test.mjs'`. Expected: both exit 0.
- `grep -rn "service_role\|sk_live\|password" backoffice/src src` returns nothing.
