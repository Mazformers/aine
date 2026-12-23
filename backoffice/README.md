# AÏNE back office

A private app for AÏNE's enquiries and commissions. It installs to a phone or computer from the browser, works offline for reading, and keeps its data in Supabase behind sign-in. Only the people on the members list can see or change anything.

## Set it up (about 45 minutes, once)

You need a free Supabase account, a GitHub account, and an email account for AÏNE that can send mail (for sign-in codes).

### 1. Protect the accounts first

1. Turn on two-factor sign-in for your GitHub account and your Supabase account (Account, Security). Use an authenticator app.
2. Store every password and key below in a password manager, never in chat or email.

### 2. Create the project

1. In Supabase, create a new project. Region: **Sydney (ap-southeast-2)**. Use the generated database password and save it in your password manager; the app never needs it.
2. On the creation screen, leave **Automatically expose new tables** off. The database file grants exactly what the app needs and nothing else.

### 3. The database

1. Open **SQL Editor**, paste the whole of `supabase/migrations/0001_back_office.sql`, and run it.
2. Add the three of you, with your real emails:

   ```sql
   insert into members (email, name, initials) values
     ('you@example.com', 'Your name', 'YN'),
     ('partner@example.com', 'Partner name', 'PN'),
     ('marketing@example.com', 'Marketing', 'MK');
   ```

3. Open **Advisors, Security Advisor** and run it. It should show no errors. It will mention that `submit_brief` can be called without signing in: that is intended, it is how website briefs arrive, and it can only add a brief.
4. In **Database, Settings**: turn on **Enforce SSL**, and under **Network Restrictions** allow only your own internet address, or none if it lets you. Nothing connects to the database directly; the app uses the API, which this setting does not affect.

### 4. Email for sign-in codes

Supabase's built-in email only reaches people on your Supabase team and sends a couple of messages an hour, so it is for testing only.

1. Set up a sending service (Resend, Postmark or Brevo all have free tiers) on AÏNE's own domain, and add the DNS records it asks for.
2. In **Authentication, Emails, SMTP Settings**, turn on custom SMTP with that service's details. Sender: for example `no-reply@` your domain, name AÏNE.
3. In **Authentication, Emails, Templates, Magic link**, replace the message with a code only, so email scanners cannot use up a link:

   ```html
   <h2>Your AÏNE sign-in code</h2>
   <p>Your code: {{ .Token }}</p>
   <p>It expires in 15 minutes. If you did not ask for it, ignore this email.</p>
   ```

### 5. Sign-in rules

1. **Authentication, Sign In / Providers:** turn off **Allow new users to sign up**. Keep **Email** on and **Confirm email** on. Leave every other provider off.
2. **Email OTP expiration:** 900 seconds (15 minutes). **Email OTP length:** 8.
3. **Authentication, URL Configuration:** set **Site URL** to the app's address (for example `https://mazformers.github.io/aine/`) and add exactly the same address under **Redirect URLs**. No wildcards.
4. **Authentication, Rate Limits:** leave the defaults; they are far above what three people need.
5. **Authentication, Users:** choose **Add user, Create new user** for each of the three emails, with **Auto confirm** ticked. Nobody needs a password; they sign in with the emailed code.

### 6. Keys and publishing

1. **Project Settings, API Keys:** copy the **Project URL** and the **publishable key** (`sb_publishable_...`).
2. Put them in `backoffice/src/js/config.js`, and the same two in the website's `src/js/config.js` so website briefs arrive here. The publishable key is safe to publish: the database lets it add a brief and nothing else.
   Never put a **secret key** (`sb_secret_...`) or the legacy `service_role` key anywhere in this project.
3. In the GitHub repository, open **Settings, Pages** and set **Source** to **GitHub Actions**. The workflow in `.github/workflows/backoffice-pages.yml` publishes the app on every push to `main`.

### 7. On each phone and computer

- **iPhone or iPad:** open the address in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open it in Chrome, open the menu, then **Install app**.
- **Mac or PC:** open it in Chrome or Edge and choose **Install app** from the address bar.

Open it, enter your email, and type the code from the email. You stay signed in on that device.

### Keeping it safe

- **Removing someone:** delete their row from `members` and their user in Authentication, Users. They lose access at once.
- **A lost phone:** sign that person out everywhere from Authentication, Users, then remove and re-add them.
- **Free projects** can be paused after a week with no activity. Opening the app regularly prevents it; a paused project is restored from the dashboard.
- Run the Security Advisor again after any change to the database.

## Upgrading to 1.5

Version 1.5 adds CAD versions and grading reports on each commission, pick lists for the stone and setting, deleting a duplicate, the new Today screen, a bottom menu on phones, a limit on the website's two forms, and new-brief alerts. Do these in order. Steps 1 and 2 must be done before the new version is published, or saving details will fail.

### 1. The database

1. Open **SQL Editor**, paste the whole of `supabase/migrations/0003_v1_5.sql`, and run it.
2. Then paste the whole of `supabase/migrations/0004_storage.sql`, and run it. This makes a private place for CAD images and reports: nothing in it opens without signing in as one of the team.
3. Run **Advisors, Security Advisor** again. It should show no errors.

### 2. Fix the names

If "Looked after by" shows "Your name", the names from setup were never changed. For each of you, run:

```sql
update public.members set name = 'Your real name' where email = 'you@example.com';
```

Until then the app shows the start of each email address instead.

### 3. Alerts (about 15 minutes)

Alerts reach the phones and computers that turn them on, and email reaches all of you.

1. **Make the alert keys.** On any computer with Node, run `npx web-push generate-vapid-keys`. It prints a public key and a private key. Keep the private key in your password manager.
2. **Make a Resend key for the function.** In Resend, **API Keys, Create API key**: permission **Sending access**, domain **mail.aineandco.com**. This is a separate key from the one used for sign-in codes.
3. **Make a webhook secret.** Any long random string, for example from your password manager's generator.
4. **Add the four secrets.** In Supabase, **Edge Functions, Secrets**, add `WEBHOOK_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `RESEND_API_KEY` with the values from steps 1 to 3.
5. **Add the function.** In **Edge Functions, Deploy a new function, Via Editor**, name it `notify-brief`, replace the code with the whole of `supabase/functions/notify-brief/index.ts`, and deploy. In its settings, turn **Verify JWT** off: the webhook proves itself with the secret instead.
6. **Add the webhook.** In **Database, Webhooks, Create a new hook**: table `enquiries`, events **Insert** only, type **Supabase Edge Functions**, function `notify-brief`, and add an HTTP header `x-webhook-secret` with the secret from step 3.
7. **Put the public key in the app.** Paste the public key from step 1 into `VAPID_PUBLIC_KEY` in `src/js/config.js`. It is public by design. Then publish.
8. On each phone, open the back office **from the home screen** (iPhone needs iOS 16.4 or later) and tap **Turn on alerts** in the top bar.

### 4. Check it works

1. Open a commission, tap **Add CAD**, and pick a photo. It should appear as V1 within a few seconds, and on Today.
2. Submit a test brief on the website with test@test.com. Within a minute, phones with alerts on show "New brief", and you all get an email.
3. Open that test brief, scroll to **Delete this commission**, and delete it.

## Market watch

Market watch collects competitors' published rings, bracelets, earrings and necklaces every week and shows them in the back office under **Market**: a pricing matrix beside AÏNE's guide price, what changed, every product, and the competitor list. It collects slowly, obeys each site's robots.txt, and keeps names, prices and links only, never photos.

### Set it up (about 10 minutes, once)

1. In Supabase, open **SQL Editor** and run the whole of `supabase/migrations/0005_market.sql`, then the whole of `0006_market_job.sql` (it lets the collector write to the market tables).
2. In Supabase, open **Settings, API Keys** and copy a **secret key** (it starts `sb_secret_`). Paste it only into GitHub in the next step, never into chat or code.
3. In GitHub, open the aine repository, then **Settings, Secrets and variables, Actions, New repository secret**, and add two secrets:
   - `SUPABASE_URL`: your project URL, `https://ttbjmhozdrvnxlyqopfd.supabase.co`
   - `SUPABASE_SECRET_KEY`: the secret key from step 2
4. In the back office, open **Market, Competitors** and add each competitor by name and website. Each new one is checked within the hour.

### How it behaves

- The job runs every hour and collects a competitor when it has not been checked for 7 days, or when someone pressed **Check now**.
- **Not collected** means the site asked crawlers to stay away (robots.txt), prices in another currency, or publishes no product data. It is left alone.
- A piece enters the matrix only when its shape, carat, metal, stone type and price can all be read. Everything else is under **Products** as "Needs a look".
- AÏNE's column uses the website builder's rate card, marked as a placeholder until the manufacturer's real costs are in.
- To run it straight away: in GitHub, **Actions, Market watch, Run workflow**.

## How it behaves

- **Offline:** every screen opens from the last sync, with the time shown at the top. Nothing can be changed until you reconnect.
- **Signing out** deletes the copy of the data on that device.
- **Website briefs** appear as new enquiries on their own. The email copy carries on as a backup.
- **Deleting** a record is only possible in Supabase (Table Editor). In the app, enquiries that do not go ahead are closed, with a reason, and kept for the numbers.
- **Removing someone:** delete their row from `members` and their user from Authentication. They lose access at once.

## For developers

- Tests: `cd backoffice && npm install && node --test 'tests/*.test.mjs'`
- Build: `node build.mjs` writes `dist/`.
- Demo with sample data: serve the `backoffice` folder (for example `python3 -m http.server`) and open `tests/fixtures/demo.html`. Add `?offline=1` to see it offline.
- Fonts are Cormorant and Cormorant Garamond under the SIL Open Font License (`src/fonts/OFL.txt`). The Supabase library is MIT licensed (`src/vendor/supabase-LICENSE.txt`).
