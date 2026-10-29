# Product review and first build

## The problem worth solving

The source records show a workflow problem: logging becomes incomplete, payments have several representations, and cash movement is mixed with expenses, repayments, and savings. The first useful product is a trustworthy personal ledger that can explain each total and expose what remains uncertain.

## Keep from the proposal

- Integer money, signed balanced entries, purchase-date recognition, and personal-share budgeting.
- Distinct transfers, deposits, debt payments, savings, income, expenses, and refunds.
- A review inbox, evidence provenance, idempotent imports, and retained original descriptions.
- Private payee labels and correction-driven rules after sufficient real examples exist.
- Separate one-time and recurring views, with all categories included in totals.

## Correct or narrow

1. **Income signs:** the provided example had positive bank and income entries, violating its own zero-sum rule. The receiving account is positive and the income category negative.
2. **Available spending:** an everyday-only budget should not have unrelated fixed bills subtracted again. There must be separate budget-headroom and cash-affordability measures. No safe-to-spend number is shown without reconciled balances and upcoming liabilities.
3. **Shared balances:** net household receivables do not imply every flatmate owes money. Receipts can exceed an individual's assumed allocation or cover someone else's share. Confirm before settlement.
4. **Evidence quality:** an expected-total fixture proves that code reproduces the supplied reconstruction. It does not prove the screenshots or the assumptions were correct. Uncertain amounts, cards, and splits remain review items.
5. **Missing days:** absence of an entry is not evidence of zero spending. Partial-month coverage must remain visible and forecasts should not pretend those days are complete.
6. **Scope:** authentication, database migration, full imports, mobile capture, OCR, recurring bills, AI classification, QR tagging, and community identity form several releases. This first build completes a local ledger and review loop.
7. **Notification coverage:** Android's [NotificationListenerService](https://developer.android.com/reference/android/service/notification/NotificationListenerService) receives posted notifications. Whether each payment posts one is a separate empirical question. A collect-only spike must measure that before promising automatic capture.
8. **Startup claims:** a shared merchant directory is an unvalidated product hypothesis. The attachments do not establish a competitive moat, willingness to pay, or permission to reuse people's identifiers. Keep private labels first; evaluate the wider business separately.

## Stack decisions

The public npm registry returned Next.js 16.4.2 and React 19.3.1 during this build. The app uses the [App Router](https://nextjs.org/docs/app/getting-started/installation), strict TypeScript, Zod, and a locally persisted SQLite database. This provides a working app without requiring cloud credentials or publishing personal records. SQLite is a development-stage choice; it is not presented as the proposed Neon production architecture.

The local API accepts only loopback Host values and rejects cross-origin requests. This limits accidental exposure but does not substitute for authentication. The future hosted build needs identity, authorization for every data operation, encrypted backups, and a verified restore process.

## Decisions still requiring user facts

- Confirm shared purchases, settlements on others' behalf, and opening balances.
- Confirm card identity, statement and due dates, and the TV EMI term.
- Identify the unclassified outgoing payments and ambiguous incoming receipts.
- Confirm recurring obligations and category changes before automatically applying rules.

Missing answers do not block the local build. They do block presenting estimates as confirmed balances or automatically parsing unseen payment formats.
