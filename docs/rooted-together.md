# Rooted Together: weekly studies and linked-couple mode

Rooted Together's 52 weekly sessions reuse stable plan/week ordinals. There are six optional, independent daily conversation prompts between weekly sessions, and three optional date ideas per week. Neither creates a completion record or influences a streak. The original study catalog and normal Study Together groups continue using their existing rules.

## Private commitments and notes

- A private commitment is explicitly saved into a dedicated private key in the existing account-synced plan-answer map; it never appears as a discussion answer or creates a social/activity event. Clearing leaves a private sync tombstone.
- Before the next weekly session, the previous commitment appears for a gentle optional check-in. No response, grade, score, or completion is recorded.
- Private weekly commitments are removed from the local device when switching from a previously authenticated account, alongside the existing account-scoped Live It protections. Guest data may become that guest's signed-in data under the app's existing account model.
- Private notes and personal Nudges never become linked-couple content.

## Shared mode (off by default)

The new versioned SQL migration is a draft until explicitly applied to an isolated staging project and independently reviewed. Do not enable this flag or apply the migration to production just because solo study content has been approved.

`EXPO_PUBLIC_ROOTED_COUPLE_ENABLED=true` enables the client UI for testing in a configured staging build. The flag is not set in normal production web/store workflows. A partner is selected from accepted Omeora friends, receives an in-app invitation, and must accept; the link covers only Rooted Together. Both users' shared journey starts at Week 1, independent of any earlier solo progress. An explicit solo/private mode is available while the network cannot check a link.

Canonical progress is read from the pair ledger and projected into study views; no service writes a partner's individual account data. Either partner can mark complete; undo explicitly affects both. Linked progress is not mixed into individual badge, public friend activity or private journey counters. Shared commitment text uses a separate ledger field and explicit save. Completion and commitment have independent per-week revision counters. The client sends intended state + revision; identical retries are safe, stale conflicting changes require reviewing the refreshed state. Shared actions require connectivity and there is no background write queue. On focus/foreground and while viewing the app, reads refresh the current state. On failed reads, account change, block, unfriend, unlink or deletion, access is not inferred from stale shared text. Unlink destroys the shared session; each account retains its own separate solo progress and private material. A new invitation begins a fresh shared ledger.

## Review and release

- Source content must receive independent biblical/pastoral editorial review; schema and verse bounds tests do not establish theological accuracy.
- Review `supabase/migrations/20261228190031_rooted_together_pairs.sql` against the exact staging schema and current Supabase docs/advisors. Do not deploy or expose `rooted_private` as a Data API schema. Apply only to a disposable local/staging project first.
- Run the isolated SQL test using PGlite 0.6.4 installed in a temporary test directory (no app dependency): `ROOTED_PGLITE_MODULE=/absolute/path/to/@electric-sql/pglite/dist/index.js node tests/sql/rooted-together-pairs.test.mjs`. This verifies SQL semantics against the checked-in social schema with fixture auth. It does not replace two real simultaneous PostgreSQL sessions or Supabase PostgREST/RLS tests.
- Test two distinct staging accounts, a third outsider and a signed-out user. Check accept/decline, exclusive pair, two-device completion, concurrent stale update vs undo, shared commitment conflict/clear, network loss/retry, sign-out/account switch, blocking/unfriending, unlink/rejoin and account deletion. Verify generic study groups and old clients cannot create Rooted Together generic groups or mutate the pair ledger. Confirm no private text in friend activity, push lock screens, or a partner's personal data.
- Verify web and actual iOS/Android devices, including small widths, text sizing, VoiceOver/TalkBack, keyboard and Duo/tablet split panes. Only after all checks pass should release owners wire the flag into staging then production deployment/build environment. Do not enable it if staging or real-device testing is outstanding.

## Staging test builds

- Actions > Build store apps > profile `staging` builds "Omeora Staging" (`com.omeora.app.staging`), a separate app that installs beside the store app. Its env lives only in the `staging` profile in `eas.json` (staging project `bjdxmduhvnmdvnewwhxt`, publishable key, `EXPO_PUBLIC_ROOTED_COUPLE_ENABLED=true`). The workflow runs tsc/tests/lint and refuses to build unless the URL, flag and bundle IDs match; it never submits a staging build.
- Staging builds sign in with a normal Supabase password for any email (`lib/staging.ts`), only when the build variant is staging AND the URL is the exact staging project. Store and web builds keep emailed codes. No password is bundled.
- iOS staging builds are ad hoc: each test iPhone must be registered with Apple first.

## Reading and accessibility polish

- Guided studies use the existing device-local reader font and five text-size preferences. The study gear opens the same settings controls, without unrelated chapter-only settings. Bold start applies to Scripture passages. Normal OS Dynamic Type remains enabled for reading and UI text; don't multiply the system scale into a font size a second time.
- Large system text or narrow widths reflow action controls, and cover titles move below the art at larger system text sizes. Duo split mode falls back to one wider column for large system text. Normal-size artwork and the established Duo split remain. Test the highest supported OS accessibility sizes on iOS and Android as well as the in-app largest size, including focus and keyboard.
- The in-app privacy and terms draft in `data/legal.ts` now describes private and shared Rooted Together data, explicit sharing, linked completion, deletion/unlinking and retention of independently saved copies. Confirm the actual production retention/backups and deletion behavior before publication; review with the privacy owner, align store disclosures (and public app privacy link), and set the effective updated date at release. The draft is not legal sign-off.
