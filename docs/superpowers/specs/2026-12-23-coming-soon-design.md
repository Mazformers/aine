# aineandco.com coming soon page: design

Date: 23 December 2026. Short design (small project).

## Intent

Put something on `aineandco.com` that looks and feels like AÏNE while the full website's placeholders are finished, so anyone who finds AÏNE on Instagram lands somewhere real, and start a list of people who want to hear when commissions open.

## Goals

1. One screen, beautiful on a phone first: the AÏNE wordmark, real photographs of Debel in a slow fading carousel, the line "Made once. Meant entirely.", one sign-up field, Instagram, and "عيوني · my eyes".
2. Sign-ups are saved in the back office's Supabase database and shown on a new Waiting list screen in the back office, with a way to export them for the launch email.

## Non-goals

- No menus, prices, ring builder, collection or other pages.
- No renders (owner's decision: real photographs only).
- No automatic copy of sign-ups into Resend for now (owner chose to export at launch instead).
- No analytics, cookies or tracking.

## Anti-goals

- A carousel that feels like a shop: no sliding, no arrows racing, nothing that moves fast.
- Revealing whether an email is already on the list, or letting the page read the list.
- Anything that slows the page on a phone: photos are sized for screens, not straight from the camera.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A** | **Second GitHub repository with Pages; sign-ups into Supabase through an add-only function; Waiting list screen in the back office** | **Free, uses what exists, sign-ups beside everything else. Chosen.** |
| B | Cloudflare Pages or Netlify | Stricter browser security headers and stronger spam protection, but another account and possibly moving DNS |
| C | Sign-ups straight into an email tool (Resend audience) | Ready for the launch email, but list outside the back office; the A + C combination needs a broader Resend key kept as a Supabase secret and a server-side function |

The owner chose A for now; the list is exported to Resend in one step at launch.

## Decisions

- **Look:** near-black ground (#2A1D16), cream type, gold detail; Cormorant wordmark and Cormorant Garamond text, self-hosted. Not the website's cocoa: the photos are shot against cool grey.
- **Carousel:** five slides from the four photos (the side-by-side photo becomes two slides), in this order: hand from above, stone close up, side profile, held in the fingers, the gallery underneath. Cross-fade about every 5 seconds. Dots to jump to a photo and a pause button. Pauses while hovered or focused and when the tab is hidden. With reduced motion turned on it does not move and shows the first photo. Each photo has descriptive alt text.
- **Photos:** cropped to the slide's frame, resized for screens (two widths), served as WebP with JPEG fallback; location and camera data removed. Owner supplied them for publication.
- **Sign-up:** one email field and the button "Be the first to know". Under it: "We will email you once, when commissions open. Unsubscribe any time." The same thanks message shows whether or not the email was already on the list. A hidden field catches simple bots.
- **Database:** new table `waitlist` (email, joined_at, source, consent text) readable only by members; new function `join_waitlist(email)` callable without signing in, which checks and lower-cases the email, caps its length, ignores duplicates and returns nothing. No one outside the members can read, change or delete the list.
- **Back office:** a Waiting list screen with the count, emails newest first, and a button to download them as a CSV for Resend.
- **Hosting:** repository `Mazformers/aineandco`, published by GitHub Actions; `aineandco.com` with `www.aineandco.com` redirecting to it; HTTPS enforced. The domain is already verified with GitHub. `office.` and `mail.` records stay as they are.
- **Instagram:** links to https://www.instagram.com/aineatelier_/ (handle @aineatelier_).
- **Sharing:** page title, description and a link preview image from the first photo.

## Left to the builder

Exact copy spacing and type sizes, crop positions, fade timing within about 4 to 6 seconds, the bot check, and how the CSV is built, within the rules above.

## Owner to confirm

1. "Commissions open in early 2027." Is that line right, or should it say something else, or nothing?
2. (Answered: @aineatelier_.)
3. The owner creates the empty repository `Mazformers/aineandco` (as before for `aine`).
