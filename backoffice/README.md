# AÏNE back office

A private app for AÏNE's enquiries and commissions. It installs to a phone or computer from the browser, works offline for reading, and keeps its data in Supabase behind sign-in. Only the people on the members list can see or change anything.

## Set it up (about 30 minutes, once)

You need a free Supabase account and a GitHub account.

### 1. The database

1. In Supabase, create a new project. Pick the Sydney region. Save the database password somewhere safe; the app never needs it.
2. Open **SQL Editor**, paste the whole of `supabase/migrations/0001_back_office.sql`, and run it.
3. Add the three of you, in the same SQL editor, with your real emails:

   ```sql
   insert into members (email, name, initials) values
     ('you@example.com', 'Your name', 'YN'),
     ('partner@example.com', 'Partner name', 'PN'),
     ('marketing@example.com', 'Marketing', 'MK');
   ```

4. Open **Authentication, Users** and choose **Add user, Send invitation** for each of the same three emails.

### 2. Sign-in

1. In **Authentication, Sign In / Providers**, turn off **Allow new users to sign up**. Only invited people can then sign in.
2. In **Authentication, Emails, Magic Link**, add the code to the message so it can be typed into the installed app. Put this line in the template, near the link:

   ```
   Your code: {{ .Token }}
   ```

3. In **Authentication, URL Configuration**, set **Site URL** to the app's address (step 3 tells you what it is, such as `https://your-name.github.io/aine/`), and add the same address under **Redirect URLs**.

### 3. Publishing

1. In Supabase, open **Project Settings, API**. Copy the **Project URL** and the **anon public** key.
2. Put them in `backoffice/src/js/config.js`, replacing the placeholders. Put the same two values in the website's `src/js/config.js` so website briefs arrive here.
   The anon key is safe to publish: the database rules let it add a brief and nothing else. Never use the `service_role` key anywhere in this project.
3. Create a repository on GitHub and push this project to its `main` branch.
4. In the repository, open **Settings, Pages** and set **Source** to **GitHub Actions**. The workflow in `.github/workflows/backoffice-pages.yml` publishes the app on every push. Its address appears on the Actions run and in Settings, Pages.

### 4. On each phone and computer

- **iPhone or iPad:** open the address in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open it in Chrome, open the menu, then **Install app**.
- **Mac or PC:** open it in Chrome or Edge and choose **Install app** from the address bar.

Open it, enter your email, and type the code from the email. You stay signed in on that device.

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
