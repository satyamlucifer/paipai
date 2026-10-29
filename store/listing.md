# PaiPai on Google Play

Copy-paste text for Play Console, plus the answers for each declaration. Images come from `npm run store:images` (made-up data, never your ledger) and land in `store/images/`.

## Release 0.6.0 (closed testing)

- Bundle: `android/app/build/outputs/bundle/standardRelease/app-standard-release.aab` (`npm run android:aab`)
- Package name: `app.paipai` · version 0.6.0 (code 6) · standard build, internet access for optional sign-in/sync; no SMS permission
- Signing: choose **Google-generated app signing key**. The bundle is signed with your upload key in `~/.android-keys/`.
- Release notes (en-US):

  > First test release: quick add with Paid to and What for, categories that learn from you, share a bank SMS to add it, budgets, insights, income, habits, CSV and JSON export, and recovery copies.

## Store listing

**App name** (30): `PaiPai: Expense Tracker`

**Short description** (80): `Every rupee accounted for: bank SMS to entries, budgets, insights. Private.`

**Full description** (4000):

```
PaiPai keeps pai-pai ka hisaab: every rupee you spend, earn and save, in one calm place on your phone.

ADD IN SECONDS
• A big keypad and two quick fields: Paid to (tea stall, barber, landlord) and What for (cutting chai, haircut, rent).
• Your usual purchases show up as one-tap chips, so a repeat chai takes two taps.
• Categories sort themselves as you type, using hundreds of everyday Indian words like chai, sabzi, petrol, recharge and momos. They learn from the choices you make.

TURN BANK SMS INTO ENTRIES
• Share any bank or card SMS to PaiPai, or paste it in. PaiPai reads the amount, who you paid and the account, and you confirm before anything is saved.
• Works with UPI, debit card and credit card alerts from Indian banks.
• The same message is never added twice.

SEE WHERE IT GOES
• Monthly budgets with a pace line that shows whether you're on track.
• Insights: spending by category, this month against last, top payees, fixed against flexible spending.
• Income from salary, a side business or freelancing, tracked on its own.
• Savings, transfers, card bill payments and flatmate splits are handled properly, so they don't inflate your spending.

HABITS NEXT TO MONEY
• Tick off daily habits and tasks alongside your spending.

PRIVATE BY DESIGN
• Use the phone app offline, or sign in with Google to sync your entries, categories and settings across your phone and the web.
• SMS parsing happens on your device. Raw SMS text is never uploaded.
• No ads or third-party analytics. You can delete your synced account and data.
• Recovery copies go only to a folder you choose, so you can restore after reinstalling.
• Export to CSV or JSON any time.

Made in India, for the way we pay.
```

**App category:** Finance · **Tags:** pick Budgeting / Personal finance if offered

**Contact details:** email = satyamrajarya@gmail.com · website = https://paipai.vercel.app (verify live after deployment)

**Graphics** (`store/images/`): `icon-512.png` (app icon), `feature-1024x500.jpg` (feature graphic), `1-home.jpg` … `6-share-sms.jpg` (phone screenshots, 1080×1920)

## App content (Policy → App content)

| Form | Answer |
|---|---|
| Privacy policy | `https://paipai.vercel.app/privacy` (must be live before submission) |
| App access | Phone tracking works without an account. Optional sync requires Google sign-in; provide current reviewer instructions in Play Console. |
| Ads | No, my app does not contain ads |
| Content rating | Category "All other app types". Answer **No** to violence, sexuality, language, drugs, gambling, user interaction and sharing, and digital purchases |
| Target audience | 18 and over only. Not designed to appeal to children |
| News app | No |
| Data safety | **Yes** for optional account/sync: Google identity and the financial entries/settings users sync, plus related user-entered content. Complete the detailed form against the actual release; raw SMS is parsed locally and never synced. |
| Advertising ID | No (no ads SDK, no AD_ID permission) |
| Government app | No |
| Financial features | Describe actual budgeting/expense-tracking features using the current Console choices. PaiPai does not move money, lend, trade or link banks. Revisit the declaration before adding financial integrations. |
| Health apps | No health features: habits are plain checkboxes you name yourself |

**Google sign-in is implemented now.** Do not use the former “no account / no internet / no data collected” answers. Account-deletion URL: `https://paipai.vercel.app/delete-account` (must be live). Review the exact collection types, purposes and sharing classifications against the release and its SDKs. References: [Google’s account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111), [financial features declaration](https://support.google.com/googleplay/android-developer/answer/13849271). These are draft release notes, not evidence of Google approval.

## Closed test → production (personal accounts)

1. **Test and release → Closed testing → Create track.** Add testers as an email list or Google Group (at least 12 people).
2. **Create release:** upload the `.aab` and paste the release notes above. Roll out and send the changes for review.
3. **Share the opt-in link.** Each tester must accept it and install the app from Play. Keep at least 12 opted in for 14 days in a row.
4. **Dashboard → Apply for production.** Google asks how testing went: note feedback and the fixes you made.
5. **After the first upload:** go to Test and release → App integrity → App signing and copy the **SHA-1 of the app signing key**. Google sign-in needs it.
