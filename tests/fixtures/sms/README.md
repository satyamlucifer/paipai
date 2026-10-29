# TODO(me): real SMS samples

The parser in `src/capture/sms.ts` only knows generic pieces: currency amounts, debit and credit words, masked numbers, references, and "to / at / from / by" payees. Bank-specific rules come only from real messages.

1. On your phone, copy 3–5 recent bank or card SMS: a UPI debit, a card spend, a credit, and one PaiPai showed wrongly (Review → "bank messages skipped" helps).
2. Save each one here as `icici-upi-debit.json` and so on. These files are gitignored.
   ```json
   {"body":"<paste the SMS exactly>","expected":{"ok":true,"amount":45000,"direction":"debit","payee":"Swiggy"}}
   ```
   Amounts are in paise. Mask account digits as XX, but keep the amount and the wording unchanged. Only list the fields you want checked. For a message that should be skipped, use `{"ok":false,"reason":"Reminder or future payment"}`.
3. Run `npm run test:sms:real` and fix `src/capture/sms.ts` until it passes, without breaking `tests/sms.test.ts`.

Hints: payee problems usually belong in `cleanPayee` (stop words) or the `PAYEE` keywords. Prefer a rule that holds for every bank. If one bank needs its own rule, key it on the sender suffix (for example `ICICIT`) and comment which sample it came from. I'll review your change.

With no private fixtures the normal unit suite reports this check as skipped. `npm run test:sms:real` remains strict and fails until at least three samples exist. Synthetic parser tests are not real-bank verification.
