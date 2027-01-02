# Switching on accounts (no terminal needed)

Omeora's accounts run on **Supabase**: sign-in, plus one small saved copy of each person's
progress. Until you do the steps below, the app works exactly as before, as a guest on each
device, and the Profile page says accounts are coming soon.

**Cost.** Supabase's free plan covers sign-in for up to 50,000 monthly users and a 500 MB
database (each account's progress is a few kilobytes). The one catch: a free project pauses
after a week with no visits, and you wake it with one click in the dashboard. Move to the
$25/month plan when real users arrive and it can't pause. Check supabase.com/pricing for the
current numbers.

## 1. Create the project (5 minutes)

1. Sign up at supabase.com and create a new project. Name it `deepword`, pick a strong
   database password (save it in your password manager), and choose a US Central or US East
   region.
2. When it's ready, open **SQL Editor**, click **New query**, paste everything in
   [`supabase/schema.sql`](../supabase/schema.sql) and press **Run**. It should say
   "Success. No rows returned."
3. Open **Project Settings → API Keys** and copy the **Publishable key** (it starts with
   `sb_publishable_`; older projects call it the `anon` key). Then open **Project Settings →
   Data API** and copy the **Project URL** (`https://<something>.supabase.co`).
   Both are safe to put in the app. Never copy the **secret** (service role) key anywhere.

## 2. Email codes (10 minutes)

People sign in by typing a 6-digit code from an email; there are no passwords to manage.

1. **Authentication → Sign In / Providers → Email:** make sure Email is on. Leave
   "Confirm email" on.
2. **Authentication → Emails → Templates:** in both **Magic Link** and **Confirm signup**,
   replace the body with something like:
   `Your Omeora code is {{ .Token }}. It expires in an hour.`
   The `{{ .Token }}` part is the code; without it the email only has a link, which the app
   doesn't use.
3. **Send emails from your own address.** Supabase's built-in sender only allows a few emails
   an hour and is meant for testing. You already use Resend, whose free plan covers 3,000
   emails a month:
   - In Resend, add and verify a domain you own, then create an API key with "Sending access".
   - In Supabase, **Authentication → Emails → SMTP Settings**, turn on custom SMTP:
     host `smtp.resend.com`, port `465`, username `resend`, password = that Resend API key,
     sender email e.g. `hello@yourdomain.com`, sender name `Omeora`.

## 3. Where sign-in may return to (2 minutes)

**Authentication → URL Configuration:**

- **Site URL:** `https://app.omeora.com/`
- **Redirect URLs** (add each one):
  - `https://app.omeora.com/**`
  - `https://jdgarc7612.github.io/biblestudyapp/**`
  - `http://localhost:8081/**`
  - `biblestudyapp://**`
  - `exp://**` (only needed while testing in Expo Go)

## 4. Point the app at it (3 minutes)

In GitHub, open the repository's **Settings → Secrets and variables → Actions → Variables**
tab and add:

| Name | Value |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | the Project URL from step 1 |
| `EXPO_PUBLIC_SUPABASE_KEY` | the Publishable key from step 1 |
| `EXPO_PUBLIC_AUTH_PROVIDERS` | leave out for email only; later `google`, `apple` or `apple,google` |

Then on the **Actions** tab run **Deploy AI worker** and **Deploy web to GitHub Pages** (or
merge to `main`, which runs both). The worker picks up the same two values, so signed-in
readers' 5 free questions a day are counted on their account and can't be reset by
reinstalling. Guests still get 5 a day per device.

For phone builds later, the same three values go in the EAS build environment.

## 5. Optional: Continue with Google

1. In Google Cloud Console, create a project, set up the **OAuth consent screen** (app name
   Omeora, your support email), then **Credentials → Create credentials → OAuth client ID →
   Web application**. Under **Authorized redirect URIs** add
   `https://<your-project>.supabase.co/auth/v1/callback` (Supabase shows this exact address on
   its Google provider page).
2. In Supabase, **Authentication → Sign In / Providers → Google:** turn it on and paste the
   client ID and secret.
3. Add `google` to `EXPO_PUBLIC_AUTH_PROVIDERS` and redeploy.

On iPhone, Apple's rules say an app offering Google sign-in must offer Sign in with Apple too,
so the app hides the Google button on iPhone until Apple is switched on as well.

## 6. Optional: Sign in with Apple

This needs the Apple Developer Program ($99/year), which you'll need for the App Store anyway.

1. In the Apple Developer site, under **Identifiers**, create an App ID for Omeora
   (`com.omeora.app`, already set as `ios.bundleIdentifier` in `app.json`) with **Sign in with Apple** ticked.
2. In Supabase, **Authentication → Sign In / Providers → Apple:** turn it on and add that App
   ID under **Client IDs**. That's enough for iPhones, which use Apple's own sign-in sheet.
3. For the website and Android, Apple sign-in goes through Apple's web page and needs a
   **Services ID** and a **Sign in with Apple key**. Supabase's Apple page walks through
   these and makes the secret from them. That secret expires every 6 months, so put a
   reminder in your calendar.
4. Add `apple` to `EXPO_PUBLIC_AUTH_PROVIDERS` and redeploy. That switches it on for iPhones only. Add
   `apple-web` too once step 3 is done, to show it on the website and Android.

## 7. Revoking Sign in with Apple when an account is deleted

Apple requires that deleting an account also revokes its Sign in with Apple. At sign-in the iPhone app
sends Apple's one-time code to the `apple-sign-in` function, which swaps it for a refresh token and keeps
it in `apple_sign_in_tokens` (server only). `delete-account` revokes it before deleting the account.

1. In the Apple Developer site, **Keys** -> **+**. Name it "Omeora Sign in with Apple", tick **Sign in
   with Apple**, click **Configure** and pick the Omeora App ID, then **Continue** -> **Register** ->
   **Download**. The .p8 file downloads once only; keep it safe.
2. In Supabase, **Edge Functions** -> **Secrets**, add `APPLE_TEAM_ID` (top right of the Apple Developer
   site), `APPLE_KEY_ID` (shown with the key) and `APPLE_PRIVATE_KEY` (the whole text of the .p8 file,
   BEGIN and END lines included).
3. Deploy `apple-sign-in` with verify JWT off, and the updated `delete-account`.

## Invite-only test (family and friends)

While the gate is on, only invited emails can make an account, the app shows a welcome screen
to everyone else, and the database refuses synced progress and AI questions for anyone not
invited. The test ends at the end of December 20, 2026 (Central time) unless you change it.

**Set it up once (about 5 minutes):**

1. Supabase dashboard -> **SQL Editor** -> **New query**. Paste all of `supabase/schema.sql`,
   click **Run**. (Safe to run again.)
2. **New query** again. Paste `supabase/invite-gate-setup.sql`, replace
   `PUT-YOUR-EMAIL-HERE` with the email you sign in to Omeora with, click **Run**. You are now
   the organizer and the first invited tester.
3. **Authentication** -> **Auth Hooks** -> **Add hook** -> **Before User Created** ->
   type **Postgres**, schema **public**, function **beta_before_user_created** -> **Create**.
   This is the part that stops uninvited people from making an account.

**Every day:** in the app, Profile -> **Invite testers**. Type an email, tap **Add tester**.
Remove someone the same way. The same list is in **Table Editor -> beta_invites**.

**Ending or extending the test:** Profile -> Invite testers -> **The test**. Change the last
day, or switch **Invite only** off to open Omeora to anyone with the link (guest reading
comes back). Or in **Table Editor -> beta_settings**, edit `ends_on` or set `enabled` to false.
The organizer can always sign in, even after the end date.

## What's built but not yet tested against a real project

These are written to Supabase's and Apple's documented behaviour, but nothing here has a live
Supabase project yet, so test each once you finish steps 1 to 4:

- Email code sign-in, sign-out and **Delete account** (deletes the account and everything
  synced to it).
- Sync between two devices, and a guest's progress moving into the account on first sign-in.
- The per-account AI limit (needs the AI worker switched on too).
- Google and Apple sign-in, and Apple's sheet on a real iPhone (needs a development build,
  not Expo Go, once the bundle ID is set).

One more before the App Store: when someone who used Sign in with Apple deletes their
account, Apple asks apps to also revoke the Apple sign-in. That needs a small server step
not built yet; it's a launch item, not needed for testing.

## Account deletion (server)

Deleting an account runs in the `delete-account` server function, not in the app, so a profile
photo can never outlive its account. Order: clear the profile photo, empty the person's
`avatars/<user id>/` folder through the Storage API and check it is empty, then delete the sign-in
(which removes every row tied to it and, by trigger, their beta invite). If photos can't be
removed, nothing is deleted and the app says to try again.

Setup, once per project (staging first, production only with Josh's OK):

1. Apply `supabase/migrations/20261231010000_account_deletion.sql`.
2. Deploy `supabase/functions/delete-account` with **verify JWT off** (it checks the sign-in or the
   cron secret itself). Include `lib/account-deletion.ts`.
3. `select vault.create_secret('https://<ref>.supabase.co/functions/v1/delete-account', 'account_cleanup_url');`

Every 10 minutes pg_cron runs the function to carry out verified manual requests and to empty
photo folders whose account is gone (for example, one deleted by an older app build).

**Manual deletion request** (someone who can't sign in): check the request came from the
account's own email address, then
`insert into public.account_deletion_requests (user_id, verified_how) select id, 'Replied from account email, <date>' from auth.users where email = '<their email>';`
The next run deletes the account; the request row goes with it.

What is kept is listed at the top of the migration (moderation reports without the account link,
other people's groups and churches, the website launch list).
