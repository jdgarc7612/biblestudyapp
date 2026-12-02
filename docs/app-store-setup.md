# Omeora on the App Store and Google Play

The app is set up to build as an iPhone/iPad app and an Android app with Expo's build service
(EAS). Builds run from GitHub: **Actions → Build store apps → Run workflow**. They use the same
settings as the website (the four `EXPO_PUBLIC_…` variables), so there's nothing to copy.

App IDs (permanent once published): **com.omeora.app** on both stores.

## 1. Expo account (free, 5 minutes)

1. Done: the Expo account `omeora` and its project `omeora` are linked in `app.json`. The free
   plan includes 15 iPhone and 15 Android builds a month, plenty for launch.
2. **Account settings → Access tokens → Create token.** Copy it.
3. In GitHub, **Settings → Secrets and variables → Actions → New repository secret**:
   name `EXPO_TOKEN`, value the token.

You can now run a **preview** Android build: it gives a file you can install on any Android
phone to try the app.

## 2. Apple (after the developer account is approved)

1. In **App Store Connect → Users and Access → Integrations → App Store Connect API**, make a
   key with the **Admin** role. Download the `.p8` file (Apple only lets you download it once).
2. Add four GitHub secrets: `EXPO_ASC_API_KEY` (the whole `.p8` file's text),
   `EXPO_ASC_KEY_ID`, `EXPO_ASC_ISSUER_ID` (both on that page) and `EXPO_APPLE_TEAM_ID`
   (Membership details on developer.apple.com).
3. In App Store Connect, **Apps → + → New App**: name Omeora, bundle ID `com.omeora.app`,
   SKU `omeora`.
4. In Supabase, **Authentication → Sign In / Providers → Apple → Client IDs**, add
   `com.omeora.app` (needed for Sign in with Apple inside the app).
5. Run the workflow with platform **ios**, profile **production**, submit ticked. The build
   lands in TestFlight about 30 minutes later.

## 3. Google Play (after the developer account is approved)

1. In Play Console, **Create app**: Omeora, free.
2. Run the workflow with platform **android**, profile **production**, submit **not** ticked.
   Download the `.aab` from the build page on expo.dev and upload it by hand to **Testing →
   Closed testing** (Google requires the first upload by hand).
3. Google needs 12 testers opted in for 14 days on a closed test before the app can go public
   (personal accounts). Later uploads can be sent automatically once a Google service account
   key is added to the project on expo.dev (**Credentials → Android → Google Service Account**).

## Store listings (both stores)

- Privacy policy: https://app.omeora.com/privacy. Terms: https://app.omeora.com/terms.
- Support URL / email: hello@omeora.com.
- App review sign-in: reviewers must be able to get past the invite gate. Give them a test
  account in the review notes, or open the gate before submitting.
- Privacy questions (Apple's nutrition label, Google's Data safety): the app collects email
  (account), the user's notes, answers, journal and progress (synced to their account), and
  questions sent to the AI (passed to Anthropic, not used for tracking). No ads, no tracking,
  nothing sold. Web-only Google Analytics doesn't run in the phone apps.
- Age rating: user-generated content between friends (with block and report), no mature
  content. Apple's questionnaire will likely land at 12+ or 13+ because friends can share
  answers and prayer requests with each other.
- Screenshots: 6.9" iPhone and 13" iPad (the app supports iPad), and Android phone.

## Already handled in the app

- Delete account in Profile (Apple requires it).
- Sign in with Apple wherever Google sign-in shows on iPhone.
- Block and report on every person, a username filter, and community rules in the Terms.
- A one-time notice before the first AI question that it goes to Anthropic (Apple 5.1.2).
- Export compliance: the app uses only standard encryption (set in app.json).

## Still to build

- Plus subscription with in-app purchase (RevenueCat), once the store accounts exist.
- Email alert on each user report: code is in `supabase/functions/report-alert` and
  `supabase/report-alert.sql`; it goes live once the function is deployed and the SQL is run.
- Revoking the Apple sign-in when an Apple user deletes their account (Apple asks for it);
  needs a Sign in with Apple key from the developer account.
