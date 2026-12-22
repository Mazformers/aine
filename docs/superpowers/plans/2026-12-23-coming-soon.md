# aineandco.com Coming Soon Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A one-screen AÏNE holding page on `aineandco.com` with a slow fading carousel of real Debel photographs and an email sign-up that feeds a Waiting list in the back office.

**Architecture:** The page is a static site in a new repository, `Mazformers/aineandco`, published to GitHub Pages by a workflow. Sign-ups call one new add-only Supabase function, `join_waitlist`, in the back office's existing project; the back office (repository `Mazformers/aine`) gains a `waitlist` table, a Waiting list screen and a CSV download.

**Tech Stack:** HTML, CSS, ES modules, no framework; Node 22 test runner; PGlite for SQL tests (already in `backoffice/`); Python with Pillow for one-off photo processing; Playwright + `/usr/bin/google-chrome` for the visual check.

**Spec:** `docs/superpowers/specs/2026-12-23-coming-soon-design.md` (repository `aine`). Photos: `/mnt/user-data/uploads/1bef5c4d-image.jpg` (hand from above), `5893c6d3-image.jpg` (side by side: left front view, right held in the fingers), `b0e42a8c-image.jpg` (side profile), `91cd68d7-image.jpg` (gallery underneath).

## Global Constraints

- Two repositories: database and back office changes in `/home/claude/aine` (branch `coming-soon`); the page in `/home/claude/aineandco` (clone of `Mazformers/aineandco`, branch `main` is empty, work on `coming-soon`).
- Palette: ground `#2A1D16`, cream `#F8F4EE`, linen `#F2EDE3`, gold `#C4AA7E` (accent on dark only). Cormorant 300 for the wordmark and line, Cormorant Garamond for text, self-hosted woff2 copied from `aine/backoffice/src/fonts/` with `OFL.txt`.
- Copy, exactly: wordmark `AÏNE`; line `Made once. Meant entirely.`; `Commissions open in early 2027.`; field label `Your email`; button `Be the first to know`; consent `We will email you once, when commissions open. Unsubscribe any time.`; thanks `Thank you. We will be in touch when commissions open.`; error `That did not send. Please try again.`; invalid `Please check your email address.`; footer `Instagram` linking to `https://www.instagram.com/aineatelier_/`, `عيوني · my eyes` (Arabic in `lang="ar" dir="rtl"`), `© 2026 AÏNE`.
- Supabase: `https://ttbjmhozdrvnxlyqopfd.supabase.co`, publishable key `sb_publishable_Ur_5bJ5LifUUDFJ9HvCShQ_gCPXpbTL`, sent in the `apikey` header only.
- Anon may execute `join_waitlist` and nothing else new; the table is readable by members only.
- Motion: cross-fade 1.2 s, a slide every 5 s; with `prefers-reduced-motion: reduce` nothing moves and the first photo shows.
- No analytics, cookies, trackers or third-party requests other than Supabase.
- Plain copy, no em dashes, Australian spelling. Test command in each repository: `node --test 'tests/*.test.mjs'` (in `aine/backoffice` for the back office).

## Review Focus

1. **Someone signs up twice, or checks whether an address is on the list.** Expected: the same thanks message, one row, no error. Pinned by Task 1 and Task 4.
2. **A bot submits the form.** Expected: the hidden field set means no request is sent; overlong or malformed emails are refused by the function. Pinned by Task 1 and Task 4.
3. **Reduced motion on.** Expected: no timer starts, first photo shown, dots still work. Pinned by Task 4.
4. **A slow phone connection.** Expected: the first photo loads first; the others are lazy and do not block. Pinned by Task 3 and Task 5.
5. **JavaScript off.** Expected: the wordmark, first photo, line and Instagram link still show, with a note that the sign-up needs JavaScript. Pinned by Task 4.

---

### Task 1: Waiting list in the database (repository `aine`)

**Files:** Create `backoffice/supabase/migrations/0002_waitlist.sql`. Test `backoffice/tests/waitlist-schema.test.mjs`.

**Interfaces (Produces):** table `public.waitlist(email text primary key, joined_at timestamptz default now(), source text not null default 'coming-soon', consent text not null)`; function `public.join_waitlist(p_email text, p_consent text) returns void`, `security definer`, `set search_path = ''`.

- [ ] **Step 1: Failing tests**, using the same Supabase stub as `schema.test.mjs` and running 0001 then 0002: anon can call `join_waitlist('Sam@Example.com ', '<consent>')` and the row is stored as `sam@example.com`; calling it again returns without error and leaves one row; an invalid email raises; an email over 254 characters raises; anon cannot select, insert, update or delete `waitlist`; a member can select it; a signed-in non-member sees no rows; the function pins its search path.
- [ ] **Step 2: Run, expect FAIL** (file missing). **Step 3: Write the migration** (RLS on, select policy `is_member()`, `insert ... on conflict (email) do nothing`, consent cut to 300 characters, grants as in 0001). **Step 4: Run, expect PASS**, plus the existing schema tests. **Step 5: Commit** "Add waiting list table and sign-up function".

### Task 2: Waiting list screen in the back office (repository `aine`)

**Files:** Modify `backoffice/src/js/data.js`, `router.js`, `views/nav.js`, `app.js`, `css/app.css`. Create `backoffice/src/js/views/waitlist.js`. Test `backoffice/tests/waitlist.test.mjs`.

**Interfaces:** `load()` also returns `waitlist` (array, newest first; `[]` if the table is missing so an older database still loads); `parseRoute('#waitlist') -> {name:'waitlist'}`; `renderWaitlist({waitlist}) -> html`; `waitlistCsv(rows) -> string` with header `email,joined_at` and each field quoted when it holds a comma or quote.

- [ ] **Step 1: Failing tests:** the snapshot includes the waiting list; route parses; the screen shows the count ("12 people waiting"; "One person waiting"; "Nobody yet" when empty), emails newest first, escaped; the download button carries `data-action="download-waitlist"`; CSV of a sample matches exactly; nav has a `#waitlist` link.
- [ ] **Step 2: FAIL. Step 3: Implement**; the download builds a Blob from `waitlistCsv` named `aine-waiting-list-YYYY-MM-DD.csv`. **Step 4: PASS**, whole back-office suite. **Step 5: Commit** "Add the waiting list screen".

### Task 3: Photos (repository `aineandco`)

**Files:** Create `tools/photos.py` (not published), `site/img/slide-1-800.webp` … `slide-5-1600.jpg`, `site/img/share.jpg`. Test `tests/photos.test.mjs`.

**Interfaces:** five slides at 4:5, each in widths 800 and 1600, WebP and JPEG; `share.jpg` 1200×630 from slide 1 for link previews. Slide order: 1 hand from above, 2 front view (left half of the side-by-side), 3 side profile, 4 held in the fingers (right half), 5 gallery underneath.

- [ ] **Step 1: Failing test:** all 21 files exist; each JPEG has no Exif (APP1) segment; each slide is 4:5 within one pixel; the 1600 JPEGs are under 450 KB and the 800 WebPs under 120 KB.
- [ ] **Step 2: FAIL. Step 3: Write `photos.py`** (Pillow: open, crop the side-by-side at its dividing line, crop each to 4:5 keeping the ring centred, resize with LANCZOS, save without metadata). Run it. Look at a contact sheet of the five and fix any crop that cuts the ring. **Step 4: PASS. Step 5: Commit** "Add Debel photographs".

### Task 4: The page (repository `aineandco`)

**Files:** Create `site/index.html`, `site/css/site.css`, `site/js/carousel.js`, `site/js/signup.js`, `site/js/config.js`, `site/fonts/*`, `site/favicon.png`. Test `tests/carousel.test.mjs`, `tests/signup.test.mjs`, `tests/page.test.mjs`.

**Interfaces:**
- `carousel.js`: `createCarousel({count, interval = 5000, reducedMotion, onChange, timer = {set, clear}})` returning `{index, go(i), next(), pause(), play(), playing}`; `next` wraps; reduced motion means `play()` starts nothing. `mountCarousel(root)` wires it to `.slide` elements (class `is-on`), dot buttons (`aria-current` on the shown one), the pause button (`aria-pressed`, label "Pause" / "Play"), hover and focus pause, and `visibilitychange`.
- `signup.js`: `validEmail(s)`; `createSignup({fetchImpl, url, key})` returning `submit({email, website})`: if `website` (the hidden field) is filled, resolves `{ok:true}` without a request; invalid email resolves `{ok:false, error:'Please check your email address.'}`; otherwise POSTs `{"p_email":…, "p_consent":…}` to `${url}/rest/v1/rpc/join_waitlist` with headers `Content-Type: application/json` and `apikey` only; any 2xx is `{ok:true}`; anything else `{ok:false, error:'That did not send. Please try again.'}`.

- [ ] **Step 1: Failing tests** for both modules as above (fake timer and fake fetch), plus `page.test.mjs`: `lang="en-AU"`, one `<h1>`, every slide `<img>` has non-empty alt, only the first slide is `loading="eager"` with `fetchpriority="high"`, `<picture>` offers WebP then JPEG with `srcset` 800w/1600w, the form has a `<label>`, the hidden field is `aria-hidden` and `tabindex="-1"`, a `<noscript>` note exists, the meta description and Open Graph tags are present, every local URL is relative, and no `<script src>` points off-site.
- [ ] **Step 2: FAIL. Step 3: Implement.** Layout per the design's sketch: wordmark top, photo frame centred (max 520 px wide, 4:5), dots and pause under it, line and timing line, the form, then the footer. On phones the photo fills the width. **Step 4: PASS. Step 5: Commit** "Add the coming soon page".

### Task 5: Publish and connect the domain

**Files:** Create `.github/workflows/pages.yml`, `README.md` (repository `aineandco`). Test `tests/deploy.test.mjs`.

- [ ] **Step 1: Failing test:** the workflow uploads `site/` with `actions/upload-pages-artifact` and deploys with `actions/deploy-pages`, with `pages: write` and `id-token: write`; nothing under `tools/` or `tests/` is in `site/`; the README lists the Namecheap records: four `A` records for host `@` to `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`, and `CNAME` host `www` to `mazformers.github.io.`, plus the Pages settings (Source: GitHub Actions; custom domain `aineandco.com`; Enforce HTTPS).
- [ ] **Step 2: FAIL. Step 3: Write both. Step 4: PASS.** Then serve `site/` locally and screenshot at 390×844 and 1440×900, with motion and with reduced motion; check no sideways scroll, the first photo appears first, the sign-up shows the thanks message against a fake endpoint, and the page still reads with JavaScript off. **Step 5: Commit** "Add publishing and setup guide".

## Final checks

- `cd /home/claude/aineandco && node --test 'tests/*.test.mjs'` and `cd /home/claude/aine/backoffice && node --test 'tests/*.test.mjs'`: both exit 0.
- The owner runs `0002_waitlist.sql` in the Supabase SQL Editor before the page goes live.
