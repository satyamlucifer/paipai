# PaiPai on Google Play

Copy-paste text for Play Console, plus the answers for each declaration. Images come from `npm run store:images` (made-up data, never your ledger) and land in `store/images/`.

## Release 0.11.0 (closed testing)

- Bundle: `android/app/build/outputs/bundle/standardRelease/app-standard-release.aab` (`npm run android:aab`), signed with the upload key in `~/.android-keys/` (SHA-1 `87:FB:63:2A:90:B3:78:A9:50:18:59:D7:78:F9:A4:32:95:4E:79:6B`).
- Package name: `app.paipai` · version 0.11.0 (code 11) · standard build: internet for optional sign-in and sync, notifications and run-at-startup for the optional evening reminder; no SMS permission.
- Signing: choose **Google-generated app signing key** (Play App Signing).
- Release notes (en-US):

  > First test release. Add expenses in seconds, share a bank SMS to fill one in, import a bank statement CSV and review possible duplicates, see your net worth with mutual funds at the day’s NAV, and know which repeating payments are due this month, with an optional evening reminder. Import your CDSL statement (CAS) to add your shares and funds in one go. Budgets, insights, people and splits. Sign in with Google to sync with the web app at paipai-web.vercel.app.

## Store listing

**App name** (30): `PaiPai: Money Manager`

**Short description** (80): `Spending, budgets and net worth in one place. Bank SMS and CAS import. Private.`

**Full description** (4000):

```
PaiPai keeps pai-pai ka hisaab: every rupee you spend, earn and save, in one calm place on your phone.

ADD IN SECONDS
• A big keypad and two quick fields: Paid to (tea stall, barber, landlord) and What for (cutting chai, haircut, rent).
• Your usual purchases show up as one-tap chips, so a repeat chai takes two taps.
• An optional evening reminder, only when nothing is logged, something needs a check or a payment is due tomorrow.
• Categories sort themselves as you type, using hundreds of everyday Indian words like chai, sabzi, petrol, recharge and momos. They learn from the choices you make.

TURN BANK SMS INTO ENTRIES
• Share any bank or card SMS to PaiPai, or paste it in. PaiPai reads the amount, who you paid and the account, and you confirm before anything is saved.
• Import a bank statement CSV and review every row. PaiPai spots payments you already have, from an SMS or typed in, so nothing counts twice.
• Works with UPI, debit card and credit card alerts from Indian banks.
• The same message is never added twice.

SEE WHERE IT GOES
• Monthly budgets with a pace line that shows whether you're on track.
• Net worth: import the CAS PDF that CDSL emails you each month and your shares, ETFs and mutual funds come in at once, read on your phone. Funds are valued at AMFI's daily NAV.
• Repeating payments (rent, subscriptions, SIPs, recharges) are spotted for you, with what's still due this month.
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

**Contact details:** email = satyamrajarya@gmail.com · website = https://getpaipai.vercel.app

**Graphics** (`store/images/`): `icon-512.png` (app icon), `feature-1024x500.jpg` (feature graphic), `1-home.jpg` … `6-share-sms.jpg` (phone screenshots, 1080×1920)

## App content (Policy → App content)

| Form | Answer |
|---|---|
| Privacy policy | `https://getpaipai.vercel.app/privacy` |
| App access | All features work without an account. Google sign-in is only for sync; reviewers can use any Google account once the OAuth consent screen is **In production** (Google Auth Platform → Audience → Publish app). |
| Ads | No, my app does not contain ads |
| Content rating | Category "All other app types". Answer **No** to violence, sexuality, language, drugs, gambling, user interaction and sharing, and digital purchases |
| Target audience | 18 and over only. Not designed to appeal to children |
| News app | No |
| Data safety | **Yes**, see the Data safety answers below. |
| Advertising ID | No (no ads SDK, no AD_ID permission) |
| Government app | No |
| Financial features | Describe actual budgeting/expense-tracking features using the current Console choices. PaiPai does not move money, lend, trade or link banks. Revisit the declaration before adding financial integrations. |
| Health apps | No health features: habits are plain checkboxes you name yourself |

**Google sign-in is implemented now.** Do not use the former “no account / no internet / no data collected” answers. Account-deletion URL: `https://getpaipai.vercel.app/delete-account` (must be live). Review the exact collection types, purposes and sharing classifications against the release and its SDKs. References: [Google’s account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111), [financial features declaration](https://support.google.com/googleplay/android-developer/answer/13849271). These are draft release notes, not evidence of Google approval.

### Data safety answers (0.11.0)

- Collects or shares required user data types: **Yes**. Encrypted in transit: **Yes**. Users can request deletion: **Yes**, in the app, on the web, and at https://getpaipai.vercel.app/delete-account.
- Every type below is **collected, not shared**, and **optional** (the phone app works without an account). Purposes: **App functionality** and **Account management**.
  - Personal info: **Name**, **Email address**, **User IDs** (the Google account ID).
  - Financial info: **Purchase history** and **Other financial info** (synced entries, budgets, account names, payees and UPI IDs, and portfolio holdings, including those imported from a CAS: securities, quantities, values, and broker names with the last 4 digits of account numbers).
- Not collected: location, contacts, messages (SMS text is read on the device and never sent), photos, app activity, diagnostics, device or advertising IDs.
- Community suggestions are optional: a keyed hash of the UPI ID with a category and tags, shown to others only as an aggregate of at least 5 people, so it is not sharing. Declare it under Other financial info, App functionality.

## Closed test → production (personal accounts)

1. **Test and release → Closed testing → Create track.** Add testers as an email list or Google Group (at least 12 people).
2. **Create release:** upload the `.aab` and paste the release notes above. Roll out and send the changes for review.
3. **Share the opt-in link.** Each tester must accept it and install the app from Play. Keep at least 12 opted in for 14 days in a row.
4. **Dashboard → Apply for production.** Google asks how testing went: note feedback and the fixes you made.
5. **After the first upload, before testers sign in:** Test and release → App integrity → App signing → copy the **SHA-1 of the app signing key**. Then Google Auth Platform → Clients → Create client → Android: name `PaiPai Android Play`, package `app.paipai`, that SHA-1. Without it, sign-in in the Play build fails with "Developer console is not set up correctly".
6. **OAuth consent screen:** Google Auth Platform → Audience → **Publish app** (In production) so testers and reviewers can sign in. PaiPai asks only for name, email and profile photo, which need no Google verification.
