# AÏNE Website Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the AÏNE website as a static multi-page site: home, collection, a page per piece, how it works, questions, and a line-drawing ring builder that turns a visitor's choices and a guide price into an emailed brief.

**Architecture:** Hand-written HTML pages share one stylesheet and one header and footer, inlined by a dependency-free Node build script into `dist/`. The builder is plain ES modules: pure functions for options, pricing, drawing, state and the brief (all unit tested), plus a thin DOM layer. Briefs post to a form-to-email service.

**Tech Stack:** HTML, CSS, vanilla JavaScript ES modules, Node 20+ (`node --test` and `node build.mjs`, no npm dependencies), FormSubmit for email delivery.

**Spec:** AÏNE website redesign: design (Claude Doc, https://claude.ai/artifact/CaA1dXLZthKfsViDpjrvHa). Read it before starting.

## Global Constraints

- Palette: AÏNE Black `#2A1D16` (structure), Cream `#F8F4EE` (reading), Cocoa Deep `#6B4D3A` (stage for jewellery), Gold `#C4AA7E` (Arabic, accents), Linen `#F2EDE3` (secondary text on dark), Cocoa `#7D5A44` (text on cream), Stone `#9A7260` (hairlines only, never text).
- Type: Cormorant 300 for display, Cormorant Garamond 400/700 for body and tracked small capitals (11px, letter-spacing 0.32em), Amiri for Arabic. No sans-serif. Google Fonts.
- Text contrast at least 4.5:1; real `<a>` and `<button>`; every animation off under `prefers-reduced-motion: reduce`; no horizontal scroll at 375px wide.
- Prices in Australian dollars including GST, written `$7,700 AUD`. Guide prices are always ranges.
- Never on the site: "Passenger Club", "GIA", "IGI", a Box or unboxing section, a Stone or certification section, a service strip above the navigation. The one permitted line on grading: "Every stone comes with its own independent grading report."
- Arabic never appears without its English meaning beside it ("Ayouni · my eyes").
- Briefs post to `https://formsubmit.co/test@test.com` (constant `BRIEF_ENDPOINT` in `src/js/config.js`).
- Copy source: the refined home page `/home/claude/aine_refined/project/Main.dc.html` and the first site's pages in `/home/claude/aine_site/project/` (Process, Questions, Work). Reuse their wording, minus anything banned above.
- Images: `/home/claude/aine_site/assets/debel-render.jpg`, `rmeish-render.jpg`, `rmeish-detail.jpg`. Photo-pending spaces are `<div class="slot">` with a short label.

## Review Focus

- A preset link with unknown or misspelled values (`design.html?shape=ovl`) loads the builder with those values ignored, not broken. Test in Task 4.
- The brief fails to send (network error or non-2xx): the visitor sees an error, keeps every answer, and can retry. Test in Task 5.
- Pressing Send twice sends one brief; the button is disabled while sending. Test in Task 5.
- Going back and changing the shape keeps the setting, band and metal already chosen and updates price and drawing. Test in Task 4.
- On a phone the drawing stays above the choices and the page never scrolls sideways. Test in Task 6.

---

### Task 1: Project, design system and shared layout

**Files:**
- Create: `src/css/aine.css`, `src/partials/header.html`, `src/partials/footer.html`, `src/index.html` (placeholder body for now), `build.mjs`, `package.json`, `tests/build.test.mjs`, `src/img/` (copy the three renders)

**Interfaces:**
- Produces: `build({ srcDir, outDir }) -> Promise<string[]>` (written file paths) in `build.mjs`. Pages include `<!-- include:header -->` and `<!-- include:footer -->`; the build replaces them with the partials and copies `css/`, `js/`, `img/`.
- Produces CSS classes later tasks use: `.wrap` (max-width 1320px, inline padding 48px, 24px under 760px), `.stage` / `.cream` / `.dark` (section surfaces), `.label` (tracked small caps), `.display` (Cormorant 300), `.rule` (1px Stone hairline), `.btn` (solid), `.btn-light` (cream on dark), `.link` (tracked caps with gold underline), `.float` (radial edge mask that dissolves render edges into the stage), `.slot` (photo space), `.reveal` (scroll rise, CSS only).
- Header: wordmark AÏNE centred linking `index.html`; left links The Collection (`collection.html`), How it works (`how-it-works.html`); right Questions (`questions.html`) and a `.btn` Design yours (`design.html`). Footer: wordmark, "Made once. Meant entirely.", columns The House, Client care, Contact (`[EMAIL]`, `Instagram [HANDLE]`, "Online only · Australia"), "© 2026 AÏNE · ABN [NUMBER]", "Prices in Australian dollars, including GST."

- [ ] **Step 0: Set up** `git init` in `/home/claude/aine_build`.
- [ ] **Step 1: Write the failing test** `tests/build.test.mjs`: `test('build inlines header and footer into every page')` builds `src/` into a temp dir and asserts each output `.html` contains `href="design.html"` and `Made once. Meant entirely.` and no `<!-- include:`. `test('build copies assets')` asserts `css/aine.css` and `img/debel-render.jpg` exist in the output.
- [ ] **Step 2: Run** `node --test tests/` — expect FAIL (`build.mjs` missing).
- [ ] **Step 3: Implement** `build.mjs`, the partials, `aine.css` with the classes above and the palette as CSS custom properties, and `package.json` with scripts `"test": "node --test tests/"`, `"build": "node build.mjs"`. Paths in nested pages (`pieces/`) use a `{{root}}` token in partials that the build fills with `''` or `'../'`.
- [ ] **Step 4: Run** `node --test tests/` — expect PASS.
- [ ] **Step 5: Commit** `git add -A && git commit -m "Scaffold site, design system and shared layout"`

### Task 2: Builder options and guide price

**Files:**
- Create: `src/js/builder/options.js`, `src/js/builder/rates.js`, `src/js/builder/price.js`, `tests/price.test.mjs`

**Interfaces:**
- Produces `OPTIONS` in `options.js`: `{ shape, size, setting, band, metal }`, each an array of `{ id, label }`, plus the id `'unsure'` (label "Not sure") in every list. Ids exactly:
  - shape: `round oval emerald pear cushion radiant princess marquise asscher heart`
  - size: `under-1` (0.5 to 0.75ct), `1-1.5`, `1.5-2`, `2-3`, `3-plus` (3 to 4ct)
  - setting: `solitaire hidden-halo halo three-stone bezel`
  - band: `plain pave split`
  - metal: `10k-yellow 10k-rose 10k-white 14k-yellow 14k-rose 14k-white 18k-yellow 18k-rose 18k-white platinum`
- Produces `RATES` in `rates.js`, copied from the Rate Card in `/home/claude/ctx_txt/V1_15.txt` (centre stone cost by carat for Round, Oval, Emerald, Other fancy; melee cost by mm; metal per gram; base fabrication ring 120; centre setting 45; melee setting 3.5 each; complexity 0/80/220; packaging 55; sizer 18; domestic shipping 35; multiples 5.2/4.6/4.1/3.7/3.3 at cost bands 0/400/900/2000/4500). Add 10K and 14K per-gram rates as 18K × 0.56 and × 0.78 (marked PLACEHOLDER). Shapes other than round, oval, emerald use "Other fancy". Interpolate carats linearly between table rows.
- Setting and band map to components (my calls, mark in comments): solitaire 0 melee, simple, 3 to 4g; hidden-halo 20 × 1.2mm, moderate, 3.5 to 4.5g; halo 32 × 1.4mm, moderate, 4 to 6g; three-stone 2 side stones each costed at the 0.5ct row, moderate, 4 to 5g; bezel 0 melee, moderate, 3.5 to 4.5g; band pave adds 24 × 1.2mm; split adds 0.8g and raises complexity one level.
- Produces `quote(spec, overrides = {}) -> number` (AUD incl. GST, rounded to nearest $50) where `spec = { shape, carat, setting, band, metal, grams }` and `overrides.melee = { count, mm }` replaces the setting's default melee: cost = sum of components; sale = cost × multiple for the cost band; × 1.1; round to 50.
- Produces `guideRange(selection) -> { low: number, high: number } | null`: `null` until `shape` is set. Low uses the smallest carat and grams for the choices, high the largest; any `'unsure'` or unset step uses the cheapest option for low and the dearest for high.
- Produces `formatRange({low, high}) -> string`: `"$6,950 to $9,600 AUD"`; equal ends give `"$7,700 AUD"`.

- [ ] **Step 1: Write the failing tests** `tests/price.test.mjs`:
  - `quote({ shape:'oval', carat:4, setting:'halo', band:'plain', metal:'18k-yellow', grams:4.5 })` with 38 melee at 1.4mm overridden via `quote(spec, { melee: { count:38, mm:1.4 } })` equals `7700` (cost 1706.8 × 4.1 × 1.1 = 7697.67, rounded to 50).
  - `guideRange({})` is `null`; `guideRange({ shape:'round' })` returns `low < high`.
  - `guideRange({ shape:'round', size:'under-1', setting:'solitaire', band:'plain', metal:'10k-yellow' }).low` is less than the same with `metal:'platinum'`.
  - choosing `size:'unsure'` gives a wider range than `size:'1-1.5'` with the other choices fixed.
  - `formatRange({ low:6950, high:9600 })` is `'$6,950 to $9,600 AUD'`.
  - every `OPTIONS` list contains `'unsure'` and the exact ids above.
- [ ] **Step 2: Run** `node --test tests/price.test.mjs` — expect FAIL.
- [ ] **Step 3: Implement** the three modules.
- [ ] **Step 4: Run** — expect PASS.
- [ ] **Step 5: Commit** `git commit -am "Add builder options and guide price from the rate card"` (add new files first).

### Task 3: Line drawing

**Files:**
- Create: `src/js/builder/drawing.js`, `tests/drawing.test.mjs`

**Interfaces:**
- Consumes: option ids from Task 2.
- Produces `STONE_PATHS: Record<shapeId, string>` (one SVG path `d` per shape, drawn in a 400 × 400 box) and `renderDrawing(selection) -> string`: an SVG (`viewBox="0 0 400 400"`, `role="img"`, `aria-label` describing the choices in words) composed of three groups, `<g data-part="band" data-band="…">`, `<g data-part="setting" data-setting="…">`, `<g data-part="stone" data-shape="…">`. Strokes 1.2px, no fills. Stone stroke `#F8F4EE`; band and setting stroke by metal: yellow `#C4AA7E`, rose `#D9A891`, white and platinum `#F2EDE3`. Unset or `'unsure'` parts draw the round, solitaire, plain defaults with `stroke-dasharray="3 5"` and `data-unsure="true"`.
- Each shape is one path; each setting adds its own elements around the stone (halo ring, hidden-halo arc under the stone, two side stones, a bezel outline); pave adds a row of small circles on the band; split draws the shank as two lines meeting under the head.

- [ ] **Step 1: Write the failing tests:** each of the 10 shapes yields a distinct stone path `d`; `renderDrawing({ shape:'oval', metal:'18k-rose' })` contains `data-shape="oval"` and `#D9A891`; `renderDrawing({})` contains `data-unsure="true"`; `setting:'halo'` output differs from `'solitaire'`; output parses as one `<svg>` root with an `aria-label` containing "oval".
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement** `renderDrawing`.
- [ ] **Step 4: Run** — expect PASS. Also open the 10 shapes × 5 settings in a scratch HTML page and look at them; fix any part that does not join cleanly.
- [ ] **Step 5: Commit** `"Add line-drawing ring preview"`

### Task 4: Builder state and preset links

**Files:**
- Create: `src/js/builder/state.js`, `tests/state.test.mjs`

**Interfaces:**
- Produces `STEPS = ['shape','size','setting','band','metal','about','sent']`.
- Produces `parsePreset(search: string) -> Partial<selection>`: reads `shape size setting band metal notes` from a query string, keeping only ids present in `OPTIONS` (and any `notes` text, max 500 chars).
- Produces `createBuilder(preset = {}) -> { state(), choose(key, id), setAbout(fields), next(), back(), goTo(step) }`. `state()` returns `{ step, selection, about, range }` with `range = guideRange(selection)`. The first step is the first of shape to metal not set by the preset. `back()` from `shape` stays on `shape`. `choose` never clears other keys.

- [ ] **Step 1: Write the failing tests:** `parsePreset('?shape=ovl&setting=halo')` equals `{ setting:'halo' }` (Review Focus); `createBuilder({ shape:'oval' }).state().step` is `'size'`; choose shape, size, setting, then `goTo('shape')` and choose `'pear'`: setting is still `'halo'` and `range` changed (Review Focus); `back()` at `shape` stays at `shape`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `"Add builder state and preset links"`

### Task 5: The brief and sending it

**Files:**
- Create: `src/js/config.js`, `src/js/builder/brief.js`, `tests/brief.test.mjs`

**Interfaces:**
- Produces `BRIEF_ENDPOINT = 'https://formsubmit.co/test@test.com'` in `config.js`.
- Produces `validateAbout(about) -> string[]` (messages): name required ("Please tell us your name."), email required and shaped like an email ("Please check your email address."). `wearsNow`, `date`, `notes` optional.
- Produces `buildBrief(state) -> Record<string,string>`: keys `_subject` ("New AÏNE brief from <name>"), `name`, `email`, `wears_now`, `date`, `notes`, `shape`, `size`, `setting`, `band`, `metal` (labels, "Not sure" for unsure or unset), `guide_range` (from `formatRange`, or "Not shown"), `_template` = `"table"`, `_captcha` = `"false"`.
- Produces `createSender(fetchImpl = fetch) -> { send(fields) -> Promise<{ ok: boolean, error?: string }>, sending: boolean }`: posts JSON to `BRIEF_ENDPOINT` with `Accept: application/json`; ignores a second `send` while one is in flight (returns the same promise); network errors and non-2xx return `{ ok:false, error:"Your brief did not send. Your answers are still here; please try again." }`.

- [ ] **Step 1: Write the failing tests:** `validateAbout({ name:'', email:'x' })` returns both messages; `buildBrief` of a state with `size:'unsure'` has `size: 'Not sure'` and `guide_range` like `/^\$[\d,]+ to \$[\d,]+ AUD$/`; with a fake `fetchImpl` that rejects, `send` resolves `{ ok:false }` with the message above (Review Focus); two `send` calls before the first resolves call `fetchImpl` once (Review Focus).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `"Add brief building and sending"`

### Task 6: Builder page

**Files:**
- Create: `src/design.html`, `src/js/builder/view.js`, `src/js/builder/ui.js`, `tests/view.test.mjs`
- Modify: `src/css/aine.css` (builder layout)

**Interfaces:**
- Consumes: Tasks 2 to 5.
- Produces `renderStep(state) -> string` in `view.js`: the HTML for the right-hand panel. Choice steps render a heading (shape: "Begin with a shape", size: "How large a stone?", setting: "How is it held?", band: "The band", metal: "The metal"), one `<button type="button" data-choose="<key>:<id>" aria-pressed>` per option, a Back button except on shape, and a Continue button. The about step renders labelled inputs `name`, `email`, `wearsNow` (label "What do they wear now?"), `date` (label "Is there a date?"), `notes` (label "Anything else?", prefilled from a preset), a "Send your brief" button, and an error region `role="alert"`. The sent step: "Received." and "A person will reply within 24 hours with our recommendation and a render. Nothing is owed until you approve a render." Every step shows the guide price line: `formatRange` or "Choose a shape to see a guide price."
- `ui.js` wires `createBuilder(parsePreset(location.search))` to `#builder-panel` (via `renderStep`) and `#builder-drawing` (via `renderDrawing`), and to `createSender`. On a send error it re-renders the about step with the answers kept and the message in the alert region.
- Layout: two columns over 960px (drawing on `.stage` left, sticky at top 0; panel on `.cream` right); under 960px the drawing sits on top at 300px tall, sticky, and the panel scrolls beneath it. No element wider than the viewport.

- [ ] **Step 1: Write the failing tests:** `renderStep` for shape has 11 `data-choose="shape:` buttons and no Back; for size has a Back; the selected option has `aria-pressed="true"`; the about step contains inputs with `id="name"` and `id="email"` and labels "What do they wear now?" and "Is there a date?"; a state with no shape shows "Choose a shape to see a guide price."; `src/design.html` contains `<meta name="viewport" content="width=device-width, initial-scale=1">`, `#builder-drawing` and `#builder-panel` (Review Focus, phone).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS, then `node build.mjs`, serve `dist/` (`python3 -m http.server -d dist`) and walk the builder at 1440px and 375px wide: no sideways scroll, drawing visible while choosing, price updating, preset link `design.html?shape=oval&setting=halo` lands on size.
- [ ] **Step 5: Commit** `"Add the ring builder page"`

### Task 7: Home page

**Files:**
- Modify: `src/index.html`
- Create: `tests/pages.test.mjs`

**Interfaces:**
- Consumes: Task 1 classes; `OPTIONS.shape` ids for the shape row links.
- Sections in this order, each a `<section>` with the given id: `opening` (`.stage`: Debel render with `.float`, `<h1>` "You already know who it is for.", one supporting line, nothing to click); `shapes` (`.cream`: label "Begin with a shape", ten line-icon links to `design.html?shape=<id>`, each an inline `<svg viewBox="0 0 400 400">` using that shape's `d` from `STONE_PATHS` (Task 3), then "Then the setting, the band and the metal. A guide price follows you the whole way."); `collection` (`.stage`: Debel and Rmeish linking to `pieces/debel.html` and `pieces/rmeish.html`, "None of these are available. Every one of them is possible.", "Most commissions sit between $2,500 and $6,000."); `commission` (`.cream`: four steps I to IV from the refined home page); `name` (`.dark`: عيوني with "Ayouni · my eyes", and the paragraph about Ain El Ebel, ain as the eye and the spring, Ayouni, and every design carrying a village's name); `promises` (`.cream`: ring sizer, revisions, delivery, warranty); `begin` (`.dark`: "Yours does not exist yet." and a Design yours button).

- [ ] **Step 1: Write the failing tests** in `pages.test.mjs` (reading `dist/` after `build()`): `index.html` section ids appear in the order above; its `<h1>` text is "You already know who it is for."; it has ten `href="design.html?shape=` links; it contains "Ayouni · my eyes".
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; view at 1440px and 375px.
- [ ] **Step 5: Commit** `"Add home page"`

### Task 8: Collection and piece pages

**Files:**
- Create: `src/collection.html`, `src/pieces/debel.html`, `src/pieces/rmeish.html`
- Modify: `tests/pages.test.mjs`

**Interfaces:**
- Collection: a grid of both pieces on `.stage` (image, name, setting in italics, metal and price as `.label`), each linking to its page, and a Design yours link.
- Piece page: gallery (the render(s) plus four `.slot`s labelled "Held", "Worn", "Detail", "Render beside the finished piece"); name; "Named after <village>, a village in the south of Lebanon."; a two-to-three sentence description in the site's voice; specification list (stone shape and size, setting, band, metal, "Every stone comes with its own independent grading report."); price as made; actions "Design one like this" and "Ask about this piece" (`mailto:[EMAIL]?subject=<Piece>`); "Also in the collection" linking the other piece.
- Debel: oval 11.77 × 8.09 mm, halo of thirty-eight stones, 18K yellow gold band with an 18K white gold head, price `[DEBEL PRICE]`; Design one like this → `../design.html?shape=oval&size=3-plus&setting=halo&band=plain&metal=18k-yellow`.
- Rmeish: bracelet, emerald cut 7 × 5 mm, bezel set on a fine cable chain, 18K yellow gold, 6 inch chain with a 1 inch extension, $3,700 AUD; Design one like this → `../design.html?shape=emerald&setting=bezel&metal=18k-yellow&notes=A%20bracelet%20like%20the%20Rmeish`.

- [ ] **Step 1: Write the failing tests:** each piece page has four `.slot` elements, a link starting `../design.html?shape=`, and the grading line; `collection.html` links both piece pages.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `"Add collection and piece pages"`

### Task 9: How it works and Questions

**Files:**
- Create: `src/how-it-works.html`, `src/questions.html`
- Modify: `tests/pages.test.mjs`

**Interfaces:**
- How it works: the steps from the first site's Process page reworded for the builder (you shape it and send it; we reply within 24 hours; the ring sizer; the render and unlimited revisions; you say yes; four to six weeks; it arrives), the payment table (enquiry, consultation, ring sizer, render: nothing; on approval: 50%; before dispatch: the balance), and what the price includes and does not (import duties outside Australia).
- Questions: the first site's questions, minus any mention of GIA, plus "What is the stone's report?" answered with the grading line; ring size help (borrow one, ask someone, do nothing); the price range.

- [ ] **Step 1: Write the failing tests:** `how-it-works.html` contains a `<table>` with "50%"; `questions.html` contains "Every stone comes with its own independent grading report."
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `"Add how it works and questions pages"`

### Task 10: Site-wide checks and a preview

**Files:**
- Modify: `tests/pages.test.mjs`

- [ ] **Step 1: Write the failing tests** over every built page: none contains "Passenger Club", "GIA", "IGI" or "The Box"; every page that contains Arabic script also contains "my eyes"; every page has one `<h1>`; every `<img>` has non-empty `alt`; every internal link resolves to a built file.
- [ ] **Step 2: Run** — fix any page that fails; **Step 3: Run** — PASS.
- [ ] **Step 4: Preview** — `node build.mjs`, then publish `dist/` as a private artifact (all files, `index.html` first) so the owner can click through it, and look at every page at 1440px and 375px.
- [ ] **Step 5: Commit** `"Add site-wide checks"`
