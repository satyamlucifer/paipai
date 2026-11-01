# PaiPai

A personal money manager for India: bank SMS become entries you confirm, with budgets, splits, savings plans, insights and tracked assets. The Android app works offline on its own data; signing in with Google syncs it with other devices and the web tracker. Nothing in the code is specific to one person: a new install starts with generic categories (`src/lib/default-categories.json`), no plan, no habits and no people.

## Run

```sh
npm install
npm run dev        # landing: http://localhost:3000; tracker: /app
```

The public landing page is `/`, the tracker is `/app`, and the privacy and account-deletion pages are `/privacy` and `/delete-account`. The web tracker requires Google sign-in and keeps a local browser copy that syncs with the account. The Android app uses native SQLite and can work without signing in. Node 24 LTS is recommended. Use the localhost origin configured in Better Auth and Google OAuth for real sign-in.

Each device ledger is bound to its first Google account. Signing out preserves the local copy; signing into a different account is blocked to prevent uploading someone else's records. Export first, then clear app/site data or use another browser profile before switching accounts. The server also checks the intended account on sync requests so a browser session change cannot redirect an in-flight upload.

## Backend: Vercel + Neon

- **Routes** (`src/app/api`): `auth/*` (Better Auth: Google sign-in, session, delete account), `sync` (push and pull changes, `src/server/sync.ts`), `community` and `community/lookup` (the shared payee directory, `src/server/community.ts`).
- **Database:** Neon Postgres in Singapore (`ap-southeast-1`), production branch capped at 0.25 CU in `neon.ts`. The app uses the pooled URL through node-postgres with Vercel's `attachDatabasePool` (`src/server/db/index.ts`).
- **Settings:** see `.env.example`. `npx neon env pull` writes the database URLs into `.env.local`; secrets go into Vercel's project settings, never into git.
- **Schema:** edit `src/server/db/schema.ts`, then `npm run db:generate` and `npm run db:migrate` (uses the direct URL).
- **Smoke test:** `npm run smoke:db` runs sign-in, sync, a community vote and account deletion against the database in `.env.local`, then removes everything it created.

### Learned payees and the community directory

Each entry from SMS keeps a payee ID. Your own last choice for that payee always wins. If you have never categorised a UPI ID, the app can ask the community directory what other users file it under. Privacy rules, enforced in `src/server/community.ts` and tested in `tests/server.test.ts`:

- Only users who opt in contribute. Opting out deletes every vote they gave; deleting the account does too.
- A vote holds the category, its group and cleaned tags under a keyed hash of the UPI ID. No amount, date, name, note or description is stored.
- A suggestion appears only when at least 5 users agree and they are a majority of everyone who voted, so one person's label for a friend's UPI ID never reaches anyone else. Tags need 5 users too.
- Only money you paid counts, never money you received.

## Accounting

Every transaction produces signed postings that sum to zero. A split names the people who share it: your share counts as spending and each other share is money that person owes you, until they settle up. A card payment moves value between accounts and creates no new expense. Amounts are integer paise, parsed with `BigInt`; leftover paise go to the payer.

## Checks

```sh
npm run lint
npm run typecheck
npm test            # unit tests, including the real auth and sync stack on in-memory Postgres
npm run build
npm run android:ui
npm run test:e2e    # production server on isolated port 3101; phone bridge is mocked
npm run build
```

See [the product review](docs/PRODUCT_REVIEW.md) for scope and accounting decisions.

## Two Android builds (0.12.0)

- **Standard** (`npm run android:apk` → `apk/standard/debug/app-standard-debug.apk`) declares **internet access** for optional sign-in and sync, notifications and run-at-startup for the optional evening reminder (`ReminderReceiver`), and no SMS permissions. Bank SMS come in when you share one from Messages (long-press → Share → PaiPai) or paste it on the Review screen. This is the APK to send to the phone through chat.
- **SMS** (`npm run android:apk:sms` → `apk/sms/debug/app-sms-debug.apk`) adds automatic capture (READ_SMS, RECEIVE_SMS, notifications). In India, Google Play Protect blocks apps declaring SMS permissions when they are sideloaded from a browser, messaging app or file manager, and Android 15+ locks the SMS permission for such installs. Install this build only over USB: `~/Library/Android/sdk/platform-tools/adb install -r android/app/build/outputs/apk/sms/debug/app-sms-debug.apk`. If SMS still shows "Restricted setting": App info → ⋮ → Allow restricted settings.
- Both builds share the app ID and signing key, so either installs over the other and keeps your data.

## SMS capture details

- **What it reads:** `SmsCapture.java` passes on only inbox messages whose sender ID contains letters (bank and merchant headers) and whose text has a ₹/Rs/INR amount. `src/capture/sms.ts` parses them into suggestions in Review. Nothing is added until you tap Add, Add N ready, or Link.
- **Why the inbox and not only live SMS:** the inbox is rescanned every time the app opens or resumes, so a broadcast missed by vivo's background limits loses nothing. `SmsReceiver` only posts a "Payment to review" notification, with no amount or merchant on the lock screen.
- **Duplicates:** fingerprints of added, linked and ignored SMS are stored in the snapshot, so they survive backup, restore and reinstall. Two SMS for one payment are merged (same reference, a debit and credit between your own accounts within 10 minutes, or both sides of a card bill within 3 days). If a manual entry has the same amount within a day, the card offers Link.
- **Learning:** each entry keeps a payee ID (the UPI ID when the SMS has one, else the payee name). The next SMS for that payee comes back with the name, category, tags and "What for" you last chose (`src/lib/payees.ts`). The first account you pick for a masked number (XX1234) is remembered.
- **Limits:** UPI Lite payments usually send no per-payment SMS, so keep quick-adding those. Payee names come from generic rules until real samples are added (`tests/fixtures/sms/README.md`, TODO(me)).
- **Permission blocked?** Android 15+ restricts SMS access for sideloaded apps: App info → ⋮ → Allow restricted settings, then tap Allow SMS access in Review again. On vivo, also turn on Autostart for PaiPai.


## Google Play release

- `npm run android:aab` builds `android/app/build/outputs/bundle/standardRelease/app-standard-release.aab` (standard build, internet access for optional sign-in/sync; no SMS permissions). It is signed with the upload key named in `~/.android-keys/upload.properties`; set `UPLOAD_KEY_PROPERTIES` to use another file. Without that file, release builds come out unsigned.
- Back up `~/.android-keys/`. If the upload key is lost, Google can reset it, but that takes days.
- The app ID `app.paipai` is permanent on Play. The Java package stays `app.paisa.personal`, which users never see. Recovery copies from the app's earlier name (`ClaimL-*.json`) are still recognised.
- Store text, the declaration answers and the release steps are in `store/listing.md`. `npm run store:images` regenerates `store/images/` from made-up data.
- The landing page, privacy policy, deletion instructions and tracker now live in this single project. `../paipai-site` is the older standalone site. The public pages bundle Manrope locally with its OFL license; builds do not fetch fonts.

## Current scope and verification

Implemented: Android manual/share-SMS entry; optional Google sign-in and sync; learned payees and opt-in community suggestions; desktop and narrow-screen tracker; editable transactions, categories, budgets, splits, savings, income, habits, recovery copies and exports. The public site uses made-up screenshots.

Implemented since this checkpoint: bank-statement CSV import, reviewable duplicates, portfolio tracking with CDSL CAS import, repeating-payment detection, reminders, an installable web app, multiple transaction currencies and onboarding. Still pending: live bank/card connections and physical-device Google sign-in/recovery verification. Account linking in the current code means Google sign-in, not bank linking. No bank credentials are requested.

`npm test` runs deterministic parser and accounting checks plus the real auth/sync stack on in-memory Postgres. The real Neon smoke test and private bank-SMS samples are separate: `npm run smoke:db` and `npm run test:sms:real`. The latter requires at least three private sample files, as described in `tests/fixtures/sms/README.md`; no real samples are bundled.

See `docs/VALIDATION.md` for the checked build and known verification limits. The Play listing is a release draft; it must describe the actual permissions, optional sync and data collection. No Play upload or store submission has been performed here.

## Production addresses and Android launch

One Vercel project (`paipai`, deployed from `main` on GitHub) serves both addresses:

- **Landing and privacy:** https://getpaipai.vercel.app (also the project default, paipai-three.vercel.app). `paipai.vercel.app` belongs to another Vercel account.
- **Web app and API:** https://paipai-web.vercel.app. `next.config.ts` rewrites its root to `/app` and sends `/app` on any other host here, because sign-in cookies and Google’s callback belong to this address. Both rules turn on only when `NEXT_PUBLIC_APP_URL` is set, so `/app` works locally and in tests.
- **Production settings (Vercel, Production only):** `DATABASE_URL`, `BETTER_AUTH_SECRET` (its own, not the local one), `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` (both `https://paipai-web.vercel.app`), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Preview deployments get no database or auth settings.
- **Google OAuth (Web client):** authorized JavaScript origin `https://paipai-web.vercel.app` and redirect URI `https://paipai-web.vercel.app/api/auth/callback/google`.
- `npm run check:deployment -- https://paipai-web.vercel.app` checks the live API. The Vercel CLI uploads ignore only `.vercelignore` (not `.gitignore`), which keeps local data and keys out of manual deploys.

Android 0.12.0 requests portrait orientation and uses the current PaiPai mark for the launcher, shortcut, native splash and UI loading screen. New phone users see a sign-in prompt; continuing offline leaves a persistent account action on app pages. The production API origin is `https://paipai-web.vercel.app`, overridable with `PAIPAI_API` for development.

## Local database (Neon `dev` branch)

`.env.local` points at Neon's `dev` branch: the same tables as production, none of its data, never expires. Production's connection lines live in the git-ignored `.env.neon-production`, which Next never loads. Apply a migration to production deliberately, after testing it on dev:

```sh
npm run db:migrate                                                       # dev (from .env.local)
env $(grep -v '^#' .env.neon-production | xargs) npm run db:migrate      # production, on purpose
```

## Portfolio

Mutual funds are valued with AMFI's daily NAV file (`/api/funds`, public, cached 6 hours per server instance; `src/lib/amfi.ts` finds columns by header name). Other assets are valued by the user. Units × NAV is computed in BigInt and rounded half up to the paisa (`src/lib/portfolio.ts`). CDSL CAS PDFs are read on the device with pdf.js (`src/lib/pdf.ts`, loaded only when importing) and parsed by position in `src/imports/cas.ts`: one holdings table per demat account, checked against the account's own "Portfolio Value" line and the statement's total, plus the mutual fund folio table. Funds are matched to AMFI schemes by ISIN (`/api/funds?isins=`) and then valued at the daily NAV; shares keep the statement's price. A newer statement replaces the accounts it lists (`importStatement` in `src/lib/portfolio.ts`), and sync keeps the newer statement per account. The parser came from a real CDSL statement read with names and numbers masked; NSDL and CAMS/KFintech statements need samples first.

- `npm run test:cas:real` checks PDFs named `data/samples/cas*.pdf` (git-ignored) against their own totals, printing only counts. Set `CAS_PASSWORD` for a protected PDF.
- `tests/fixtures/cas-sample.ts` is a made-up statement in the same layout; `tests/e2e/pdf.ts` writes it to a real PDF for the browser tests.

## 0.12.0: currencies and setup

First-run setup asks for a reporting currency (INR by default), optional preferred name, income/ceiling and habits. It explains Google sync and external recovery copies. SMS and notification permissions are requested only through their optional controls; the standard APK never declares SMS permission. Setup can be skipped and reopened in More → Currency & setup.

Each expense, refund, income or other manual entry can use an ISO currency. Original integer minor units and the historical quote are retained on the entry; INR remains the canonical accounting unit for existing imports and sync. Reports use saved historical INR-to-reporting-currency quotes, with a preview before a settings change. Missing conversions are explicitly flagged and excluded from reporting totals until resolved; no live rate silently changes saved entries. Original amounts, quote source/date and reporting amounts are included in CSV, JSON backups and sync. JPY and BHD use their ISO minor-unit precision.

`GET /api/fx?from=USD&to=INR&date=2026-10-29` uses Frankfurter v2, then dated fawazahmed0 snapshots and their mirror. Only currency codes and dates go to rate providers. Effective dates may be earlier on non-publishing days and are shown. Public server instances use a bounded cache; Next's fetch cache and a bounded device cache reduce repeat requests. Saved transaction and reporting quotes survive backup/restore. Manual INR-per-original-currency rates allow offline entry when no quote is available. No API keys or new environment variables are needed.

Changing reporting currency leaves the canonical ledger intact. Budget targets use the saved reference quote shown in settings, while transactions use historical quotes. Bank SMS/CSV/CAS and investment valuations remain INR and are labelled; foreign-currency SMS parsing and foreign portfolio valuation are outside this release. Portfolio totals are labelled tracked assets rather than net worth because liabilities are not included.

Reliability fixes: portfolio deletion markers survive concurrent sync; same bank evidence can be reviewed across two SMS captures; recurring-series dismissal uses a per-series identity; ambiguous AA account identity is rejected. There is still no live Account Aggregator consent/fetch integration.
