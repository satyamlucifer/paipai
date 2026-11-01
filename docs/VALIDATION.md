# PaiPai 0.12.0 release checkpoint — 1 November 2026

## Verified locally

- Lint, TypeScript, production Next build and Android UI build pass.
- 211 unit/integration tests pass; three opt-in checks are skipped in the default suite (real Neon, private bank-SMS fixtures and private CAS fixtures). Today's FX quote refreshes consistently through provider, server and browser caches; historical and saved transaction rates stay fixed.
- All 30 production browser tests pass, including original/reporting currencies, editing and restoring foreign entries, offline rates, sync field retention, and phone/desktop onboarding.
- The separate real-Neon smoke test passes against the configured development branch with a temporary synthetic account: sign-in handling, FX metadata sync, conflict handling, community contribution and account deletion. Google token verification is stubbed, so this does not verify actual Google consent or the Android account chooser.
- Standard debug APK and signed release AAB build. The AAB is `app.paipai`, version 0.12.0/code 12, targeting API 36. Its merged manifest has internet, notification and boot permissions, with no SMS permissions. `jarsigner` verifies the upload-key signature.
- AAB SHA-256: `3e1896827b6d3c3280e8bfa50c717693b3c4fbf5193115a9f5bc65a1fd6582cf`.

## Still required before public Play release

- Verify the exact pushed commit is deployed to the production backend, including `/api/fx`. A local build does not establish live behavior.
- Register Play's app-signing certificate for Android Google sign-in after the first AAB upload; complete developer verification, the listing and policy declarations in Play Console. `store/listing.md` is a draft, not an approved submission.
- Install from a Play testing track and verify real Google login, offline entries, two-device sync, notification/splash/orientation behavior, recovery-folder permissions and update retention on physical devices. No phone was connected during this checkpoint; no user data was cleared.
- Check backup/reinstall recovery using synthetic data. Local app storage alone cannot survive uninstall or Clear data; users need their chosen external recovery copy or account sync.
- Complete any closed-testing requirement shown for the developer account, gather feedback and apply for production access. No Play upload or submission has been performed here.
- Live bank/account-aggregator consent and ingestion are not implemented. Foreign bank SMS and foreign portfolio valuation remain outside this release; portfolio/import data is explicitly INR. Missing historical rates are flagged instead of silently replacing them with today's rates.

The following sections are historical checkpoints, retained for context.

# PaiPai development checkpoint — 29 October 2026

This checkout continues the desktop/landing-page handoff. No public deployment or Play submission was performed.

## Checked

- ESLint and TypeScript checks pass. `typecheck` now regenerates Next route types before checking, so moving the tracker to `/app` does not leave stale route errors.
- 131 deterministic unit/integration tests pass, including the real auth/sync stack on in-memory Postgres, account-identity mismatch rejection, persistent ledger ownership, split accounting, SMS parsing and weekday totals. Two external/private checks are separate: real Neon and real bank-SMS samples.
- All 11 browser tests pass against the production build, including desktop and 390px landing/privacy/deletion navigation, Google request wiring, mock phone sync, exact shared amounts, editing, delete/undo, CSV export, habits and backup restore.
- Production Next build passes for `/`, `/app`, `/privacy`, `/delete-account` and the auth/sync/community APIs. Manrope’s Latin and Latin-extended subsets are local, including the rupee glyph, with the upstream OFL license.
- The standard Android debug APK builds with the installed Android SDK. Its bundled UI starts with generic categories and no personal ledger. The native account binding is persisted through the existing encrypted store.

## Review changes

- A ledger is bound to its first Google account before sync can run. Another account is refused; signing out preserves the owner and data. Legacy cursors are used to infer ownership conservatively. Native storage also retains the binding separately from the WebView cache. Export and clear app/site data, or use another browser profile, before changing accounts.
- Sync includes the intended account ID. The server compares it with the authenticated session before processing any changes, preventing browser cookie changes from redirecting a request into another account.
- Sign-out/account deletion waits for an in-flight sync. A failed account check reaches the sign-in UI as an actionable error.
- Weekday insights now group personal, undeleted everyday entries Monday–Sunday. Refunds subtract; fixed commitments, business rows and transfers do not inflate the pattern.
- The landing site, privacy policy and deletion instructions share the project with the tracker; current Google OAuth callbacks return to `/app`.
- README and the Play listing draft now reflect internet permission and optional Google sign-in/sync. The former unsupported seven-day provider-backup guarantee was removed.

## Limits

- Browser phone tests mock the native bridge and Google account chooser. Real Google sign-in, native recovery-folder permissions, clear-data/reinstall restoration and real-device sync still need physical-device verification.
- `npm run smoke:db` is opt-in and was not run in this review; it accesses the database in `.env.local`.
- No private SMS fixtures are present. The default suite marks that check skipped. `npm run test:sms:real` remains strict and requires at least three samples; synthetic parser tests do not establish real-bank coverage.
- Bank-statement import, live bank/card connections and portfolio/holdings tracking remain unimplemented. Google account sign-in is not bank linking.
- No secrets or personal ledger data were read into the review output or embedded in the APK.

## 0.7.0 launch update

- Standard Android APK builds with the current PaiPai launcher/shortcut logo, AndroidX splash screen, and portrait orientation. The web loading screen uses the same mark. Rotation and the native splash still need a physical-device check; Android may override orientation restrictions on large-screen devices.
- A first-launch phone prompt offers Google sign-in/account creation or continuing offline. An account action remains visible throughout offline phone screens.
- Scoped desktop watch/month-switch CSS so it cannot remove phone card padding. Browser checks assert Recent and Watch these insets and absence of horizontal overflow.
- 131 unit/integration tests and all 13 production browser tests pass; lint, typecheck, production web build and standard Android APK build pass.
- Source pushed to the existing private `satyamlucifer/paipai` repository. Local ledgers, environment files, downloaded client secrets, private SMS samples and signing keys are excluded.
- Deployment target: landing at `paipai.vercel.app`, app at `paipai-web.vercel.app`. The latter host rewrites its root to `/app`; `NEXT_PUBLIC_APP_URL` sets landing links. Live deployment status must be confirmed in Vercel.
