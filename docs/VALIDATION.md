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
