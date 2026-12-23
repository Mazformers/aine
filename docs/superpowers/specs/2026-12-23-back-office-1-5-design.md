# Back office 1.5: design

Status: proposed, 23 December 2026. Builds on the back office already live at office.aineandco.com.

## Why

The back office works, but three things slow the team down. The commission record is mostly free text, so nobody can see trends (what people ask for, what gets approved). The CAD, which is the fastest way to know where a commission is, lives outside the app. And the Today screen shows counts, not the commissions themselves. Version 1.5 makes the back office the one place to see, at a glance, what needs doing, where each piece is up to and how far the business has come. Version 1.5 also fixes two bugs and adds the safeguards a public site needs.

## Goals

1. CAD images live on the commission they belong to, as numbered versions, with the newest leading everywhere.
2. The stone, setting and metal are recorded through fixed pick lists, so trends can be counted.
3. A duplicate commission can be deleted.
4. Buttons and calls to action read in sentence case.
5. Today shows, at a glance: what needs us, every live commission with its latest CAD, where it is up to, the latest thing that happened, and how far we have come.
6. The team hears about a new website brief within a minute, by phone notification and email.
7. On phones, the menu sits in a bar at the bottom and nothing hides under the iPhone clock.
8. Each commission can hold its stone's grading report number and PDF.
9. The two public forms refuse floods of entries.
10. Fix: "Approved in December" shows the real count and value.
11. Fix: "Looked after by" shows people's names.

## Non-goals

- Client-facing pages (sharing a render with the client to approve). Later.
- 3D files and video. CAD is images only.
- Lists the team edits in the app. Options are fixed in code (approach A below).
- Changing the website's builder or its brief form, beyond what the spam guard needs.

## Anti-goals (a failure even if it works)

- Any CAD image, report or client detail reachable without signing in.
- A notification or email that shows more than a first name and the piece on a lock screen.
- Losing anything typed into an existing commission's free-text fields during the switch to pick lists.
- A delete that happens from one mistaken tap.

## Constraints

- Same stack as today: static vanilla JavaScript on GitHub Pages, Supabase (database, auth, and now file storage and one edge function), Node test runner, PGlite for database tests. No framework.
- Security stays as hardened: sign-ups disabled, everything behind `is_member()`, the public key may only call `submit_brief` and `join_waitlist`. No secret key in code or chat; the person pastes secrets into Supabase themselves.
- Offline stays look-only. Anything that writes (upload, delete, edit) is disabled offline, as `data-write` controls are now.
- Copy rules: plain, Australian spelling, no em dashes, "laboratory-grown" in full, AÏNE spelling.
- Supabase free plan: 1 GB of file storage. Images are shrunk before upload so that lasts years.

## Approaches chosen

| Decision | Options considered | Chosen | Why |
| --- | --- | --- | --- |
| Where CAD images and report PDFs are kept | A. Supabase Storage, private bucket. B. Google Drive | A | Same sign-in, private to members, no second account |
| New-brief alerts | A. Push and email. B. Email only. C. Push only | A | Push is fastest; email catches anyone who declined notifications |
| Pick lists | A. Fixed in the app. B. Edited by the team in a settings screen | A | Clean trend counts, no settings screen to build; adding an option is a one-line change |

The spam guard has one sensible approach: the database counts recent entries per email and per network address and refuses beyond a limit.

## The design

### 1. CAD versions on a commission

On the commission page, a CAD panel sits beside the client's name, replacing the ring drawing once a CAD exists. It shows the newest image large, the version label and date ("V3 · 22 Dec"), and a row of earlier versions as thumbnails. Tapping a thumbnail shows it large. "Add CAD" opens the phone's photo picker (`accept="image/*"`, several at once allowed; each becomes the next version in the order picked).

Each upload is shrunk in the browser to at most 2000 px on the long edge, saved as JPEG at quality 0.85, and stored with a 480 px thumbnail. Uploads over 25 MB before shrinking are refused with a plain message. A version can be removed ("Remove V2"), with a confirmation; version numbers are never reused.

Storage: a private bucket `commission-files`. Paths: `<enquiry id>/cad/v<n>.jpg`, `<enquiry id>/cad/v<n>-thumb.jpg`, `<enquiry id>/report/<timestamp>.pdf`. Storage policies allow select, insert and delete only when `is_member()`. Images are shown through signed URLs that last one hour.

A new table records each file:

`files(id uuid pk, enquiry_id uuid references enquiries on delete cascade, kind text check in ('cad','report'), version int (cad only), path text, thumb_path text, width int, height int, bytes int, uploaded_by text, uploaded_at timestamptz default now())`, with RLS: members may select, insert and delete. Uploading writes a history line ("CAD V3 added.").

Offline: the newest CAD thumbnail of each live commission is saved in the offline copy, so Today and the commission page still show it. Full-size images and older versions need a connection.

The newest CAD is also the image on the Board card and on Today.

### 2. Pick lists

The commission's brief becomes these fields. Every one is optional. Options are fixed in code (`model.js`); the database stores the option id as text.

| Field | Options |
| --- | --- |
| Diamond type | Laboratory-grown, Natural |
| Shape | Round, Oval, Emerald, Pear, Cushion, Elongated cushion, Radiant, Princess, Marquise, Asscher, Heart, Old mine, Old European, Hexagon, Kite, Trillion, Baguette (the website builder's ten, plus seven more) |
| Size asked for | Under 1 carat, 1 to 1.5, 1.5 to 2, 2 to 3, 3 and above (the builder's ranges) |
| Carat | a number, two decimals |
| Colour | D, E, F, G, H, I, J, K |
| Clarity | FL, IF, VVS1, VVS2, VS1, VS2, SI1, SI2 |
| Cut | Excellent, Very good, Good, Not graded |
| Grading report number | text |
| Setting | Solitaire, Hidden halo, Halo, Three stone, Bezel, Toi et moi, Cluster |
| Side stone shape | the same shape list |
| Side stones | a number (how many side or accent stones, not counting pavé) |
| Claws | 4 claw, 6 claw, Double claw, Compass claw, Bezel |
| Basket (head) | Basket, Cathedral, Trellis, Tulip, Peg head, Bezel cup |
| Band | Plain, Pavé, Half pavé, Split shank, Knife edge, Twist |
| Band width | a number in millimetres, one decimal |
| Metal | 10K, 14K and 18K gold, each in yellow, rose and white, and Platinum (the website builder's list) |
| Ring size | Australian letters A to Z with half sizes (A, A½, B ... Z) |

The two side stone fields show for every setting but matter most for three stone, toi et moi and cluster. For a toi et moi, the second main stone is recorded as the side stone, with a count of 1.

Kept as free text: Wears now, Date, Notes, Guide shown.

Briefs from the website arrive as the builder's labels ("Oval", "Halo", "18K yellow gold"). `submit_brief` keeps storing them as now; the back office maps each to its option id when it reads them (case-insensitive label match). Anything that does not match is kept and shown as "As written: …" under the field, so nothing is lost, until someone picks an option.

Existing commissions are converted the same way by a one-off migration: matching text becomes the option id; anything else moves into Notes with a line saying where it came from.

Trends on Today (last 90 days, commissions that reached Approved or later): the top three shapes, metals and settings with counts, the laboratory-grown to natural split, and the average carat. Shown as the same thin bars Today already uses.

### 3. Delete a commission

At the bottom of the commission page, "Delete this commission". It opens a confirmation that names it ("Delete Zane's commission? Its history, CAD and report go too. This cannot be undone.") with "Delete for good" and "Keep it". Online only. The app deletes the commission's stored files first, then the row; history and file records go with it through the existing cascade. A delete policy for members is added to `enquiries` (none exists today).

### 4. Buttons in sentence case

Buttons, link buttons, "See the board"-style links and the breadcrumb change to sentence case in the body font, 16 px, semibold, normal letter spacing. Small section labels and form labels keep their spaced capitals (they are labels, not actions). This is the builder's call and easy to extend to labels if wanted.

### 5. Today, at a glance

Top to bottom:

1. Date, greeting and the one-line summary, as now.
2. **Needs you**: the existing rules (new brief, quiet for 5 days, next step due, balance due) plus "Maker due in N days" when `maker_due_on` is within 7 days. Each line has the commission's thumbnail.
3. **In progress**: one card per live commission, newest activity first. Each card: the latest CAD thumbnail (the ring drawing if none), name, the piece in a line ("Oval · Halo · 18K yellow gold"), a progress bar through the board stages with the stage named, the most recent history line with how long ago, and the next step with its owner's initials. Tapping opens the commission.
4. **How far we've come**: since the first record, commissions approved, their total value, and pieces delivered; plus this month's approved count and value (the fixed figure).
5. **Trends**, as in section 2.
6. The existing numbers (conversion by segment, sources this month, average commission and margin) stay below, unchanged.

### 6. New-brief alerts

When a brief arrives through `submit_brief`, a Supabase database webhook on `enquiries` insert (filtered to `source = 'website'`) calls an edge function `notify-brief`.

The function sends:
- a web push to every saved subscription: title "New brief", body "<first name> · <shape> <setting>", opening `#client/<id>` when tapped;
- one email through Resend from `no-reply@mail.aineandco.com` to every member: subject "New brief from <first name>", the same line, and a link to the commission. No email address, phone or notes in either.

The function checks a shared webhook secret before doing anything.

`push_subscriptions(endpoint text pk, member_email text references members, p256dh text, auth text, created_at timestamptz default now())`, RLS: a member may select, insert and delete only rows with their own email.

In the app, the top bar gains "Turn on alerts" (shown only where the browser supports push, and on iPhone only when the app is opened from the home screen, iOS 16.4 or later). Tapping asks permission and saves the subscription; once on, it reads "Alerts on" and can be turned off. The service worker shows the notification and opens the commission when tapped.

Setup the person does once (written into the README, step by step): generate VAPID keys, create a Resend API key restricted to sending from mail.aineandco.com, paste three secrets into Supabase (`VAPID_PRIVATE_KEY`, `RESEND_API_KEY`, `WEBHOOK_SECRET`), paste the function code into the Supabase dashboard, and create the webhook. The VAPID public key goes into `config.js` (it is public by design).

### 7. Phone layout

Below 760 px wide, the five links move to a fixed bar at the bottom (Today, Board, New, Closed, Waiting list), sentence case, with the current page marked. The top bar keeps the wordmark, Sync now and the alerts switch. Both bars respect the iPhone safe areas (`env(safe-area-inset-top/bottom)`), so nothing sits under the clock or the home indicator. Desktop stays as it is.

### 8. Grading report

The commission's stone section gains the report number field (section 2) and "Add report (PDF)", stored as described in section 1 (PDF up to 10 MB, not shrunk). The latest report opens in a new tab through a signed URL. Uploading writes a history line.

### 9. Spam guard

A table `form_log(kind text, key text, at timestamptz default now())`, no access for anyone but the functions. `submit_brief` and `join_waitlist` each:
- read the caller's network address from the request headers (`x-forwarded-for`, first entry) and hash it with `md5` together with the kind;
- refuse with "Too many requests, please try again later" when, in the last hour, the same email has sent more than 3 briefs, or the same address more than 5 briefs or 10 waiting-list sign-ups;
- log the attempt and delete log rows older than a day.

The website's existing error messages already cover a refusal.

### 10. Fix: approved this month

Today counts a commission as approved this month when its first move into Approved or any later stage (With the maker, Balance due, Delivered) happened this month. A commission added directly at one of those stages counts by its creation date. The value is the sum of quotes; when some have no quote, the line says so ("2 commissions · 1 without a quote").

### 11. Fix: names

The cause is data: setup inserted members with the placeholder name "Your name". The README gains the one-line fix (`update public.members set name = '…' where email = '…';`). The app also shows the part of the email before the @ wherever a member's name is empty or still "Your name", so the screen is never wrong.

### Version

The app shows "Version 1.5" under Sign out.

## Testing

- Database (PGlite): files table RLS and cascade, enquiries delete policy, push_subscriptions own-rows rule, spam limits for both functions including the header-missing case, the pick-list migration on sample free text.
- App logic (Node): label-to-option mapping, approved-this-month across skipped stages and direct creation, trends, the name fallback, needs-you maker rule, image shrink sizing maths.
- Browser (Playwright, sample data as now): Today cards with and without CAD, phone bottom bar and safe areas, delete confirmation, offline view with cached thumbnails and disabled writes, sentence-case buttons.
- Storage and the edge function cannot run here; their code is tested against stubs, and the README's setup ends with a checklist the person runs (upload a CAD, submit a test brief from the website, receive the alert).

## Left to the builder

File names and module split; exact card styling within the existing look; the order of thumbnails; which existing Today numbers move below the new sections; the webhook payload parsing details.

## Open questions

None. The person approved: the scope list, all four extras, images-only CAD, and approach A for storage, alerts and pick lists.
