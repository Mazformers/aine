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
