# PaiPai on Google Play

Copy-paste text for Play Console, plus the answers for each declaration. Images come from `npm run store:images` (made-up data, never your ledger) and land in `store/images/`.

## Release 0.12.0 (closed testing)

- Bundle: `android/app/build/outputs/bundle/standardRelease/app-standard-release.aab` (`npm run android:aab`), signed with the upload key in `~/.android-keys/` (SHA-1 `87:FB:63:2A:90:B3:78:A9:50:18:59:D7:78:F9:A4:32:95:4E:79:6B`).
- Package name: `app.paipai` · version 0.12.0 (code 12) · standard build: internet for optional sign-in and sync, notifications and run-at-startup for the optional evening reminder; no SMS permission.
- Signing: choose **Google-generated app signing key** (Play App Signing).
- Release notes (en-US):

  > First test release. Track expenses and income in their original currency, choose your reporting currency, and get started with guided setup. Budgets, insights, habits, splits, statement imports, duplicate review and tracked assets, with optional Google sync and recovery backups.

## Store listing

**App name** (30): `PaiPai`

**Short description** (80): `Expenses in any currency, budgets, assets and bank SMS. Private to you.`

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
• Tracked assets (INR): import the CAS PDF that CDSL emails you each month and your shares, ETFs and mutual funds come in at once, read on your phone. Funds are valued at AMFI's daily NAV.
• Repeating payments (rent, subscriptions, SIPs, recharges) are spotted for you, with what's still due this month.
• Insights: spending by category, this month against last, top payees, fixed against flexible spending.
• Income from salary, a side business or freelancing, tracked on its own.
• Savings, transfers, card bill payments and flatmate splits are handled properly, so they don't inflate your spending.

HABITS NEXT TO MONEY
• Enter payments in their original currency and choose your reporting currency. Historical rates are saved; you can enter your actual rate.
• First-run setup helps you choose a currency, budget, habits and recovery protection.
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
| Health apps | Declare **Activity and Fitness** for manual gym and steps tracking, and **Nutrition and Weight Management** for healthy-meal check-ins. No Health Connect, sensors, diagnosis or medical advice. Check the current form against the release. |

**Google sign-in is implemented now.** Do not use the former “no account / no internet / no data collected” answers. Account-deletion URL: `https://getpaipai.vercel.app/delete-account` (must be live). Review the exact collection types, purposes and sharing classifications against the release and its SDKs. References: [Google’s account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111), [financial features declaration](https://support.google.com/googleplay/android-developer/answer/13849271). These are draft release notes, not evidence of Google approval.

### Data safety answers (0.12.0)

- Collects or shares required user data types: **Yes**. Encrypted in transit: **Yes**. Users can request deletion: **Yes**, in the app, on the web, and at https://getpaipai.vercel.app/delete-account.
- Draft collection types below are **optional** (the phone app works without an account). Purposes: **App functionality** and **Account management**. Confirm sharing exceptions and security-related processing as noted below.
  - Personal info: **Name**, **Email address**, **User IDs** (the Google account ID).
  - Financial info: **Purchase history** and **Other financial info** (synced entries, budgets, account names, payees and UPI IDs, and portfolio holdings, including those imported from a CAS: securities, quantities, values, and broker names with the last 4 digits of account numbers).
  - Health and fitness: **Fitness info** (manual gym and steps check-ins synced with the account). Review **Health info** for user-entered dietary or health habit details.
  - App activity: **Other user-generated content** (habit names, tasks, notes and setup preferences that sync).
- No contacts or location permission, raw SMS upload, photo upload, analytics or advertising IDs. The server stores session IP/user-agent information and the host keeps request logs: include the applicable data types and security purposes when completing the Console form. A Google profile-photo URL is received at sign-in; review its classification too.
- Community suggestions are optional: a keyed hash of the UPI ID with a category and tags is linked to the contributing account; others receive only an aggregate after at least 5 matching contributions. Declare collection under Other financial info, App functionality. Assess Google's anonymisation/sharing exception against this implementation; a threshold alone does not establish exemption. Service-provider transfers also need to meet the relevant exception before declaring **not shared**.
- These are draft mappings, not final Console answers. Compare them with [Google's current data-type definitions](https://support.google.com/googleplay/android-developer/answer/10787469) and [Health apps declaration](https://support.google.com/googleplay/android-developer/answer/14738291) before submission.

## Upload → testing → production

1. Finish developer-account identity/device verification and choose the public developer name. Create **PaiPai**, a free Finance app, using package `app.paipai`.
2. Complete the listing, current screenshots, privacy/deletion links, app-access instructions, content rating, audience and declarations above. Confirm the current release backend is live.
3. **Internal testing → Create release:** upload the standard `.aab`, enable Play App Signing and paste the release notes. Do not upload the SMS flavor.
4. **Before testers sign in:** App integrity → App signing → copy the **SHA-1 of the app signing key**. In Google Auth Platform create an Android OAuth client for `app.paipai` and that SHA-1. The upload/debug certificate is different. Complete the Audience/production/verification steps shown by Google Auth Platform so reviewers can sign in.
5. Install from Play and test Google sign-in, add/edit/delete, original/reporting currencies, offline use, two-device sync, CSV/JSON export and recovery-folder restore. Test update retention with synthetic data; do not erase a user's ledger to test reinstall.
6. **If the developer account is a personal account created after 13 November 2023:** create a closed test with at least **12 testers opted in continuously for 14 days**. Ask them to use it and record feedback/fixes. Internal testing does not replace this gate. [Official testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465).
7. Apply for production access when eligible, answer the testing questions, then submit a production release for Google's review. Passing 14 days is not automatic production approval.

Current local package targets Android 16/API 36, as required for new app submissions on 1 November 2026. [Target API policy](https://support.google.com/googleplay/android-developer/answer/11926878).
