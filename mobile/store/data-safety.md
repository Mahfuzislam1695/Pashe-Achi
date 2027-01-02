# Data safety answers (Google Play) and App privacy (App Store)

These answers are for app 1.0.8 and later, and follow what the app and the server actually do (see `/privacy` on the website). Versions before 1.0.8 have a map that can read the phone's location: while Play still offers one of them on any track, keep **Location → Precise location** and **Approximate location** declared (collected, optional, App functionality). Review them before submitting; if the server's data handling changes, update this file and the Play Console together.

## Overview

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **Yes** (HTTPS only; release builds refuse plain http) |
| Do you provide a way for users to request that their data is deleted? | **Yes**: in the app (Profile → Delete account) and on the web, `https://kingfisherbd24.com/account-deletion` |
| Is any data shared with third parties? | **No.** Push delivery (Firebase Cloud Messaging) is a service provider working for us, which Play does not count as sharing. Staff and riders are the developer. |
| Advertising / tracking | None: no ads, no advertising ID, no analytics SDK |

## Data types collected

For every type below:
- **Processed ephemerally:** No (each one is stored).
- **Required or optional:** as listed.
- **Shared:** No.

| Category → type | Collected | Required? | Purposes |
|---|---|---|---|
| Personal info → **Name** | Yes | Required | App functionality, Account management |
| Personal info → **Phone number** | Yes | Required | App functionality, Account management |
| Personal info → **Address** | Yes | Required (delivery addresses typed by the customer, with house/flat/road) | App functionality |
| Financial info → **Purchase history** | Yes | Required (orders and their bills) | App functionality |
| Health and fitness → **Health info** | Yes | Optional (prescriptions and medicine lists, when ordering medicine) | App functionality |
| Photos and videos → **Photos** | Yes | Optional (prescription photos the customer chooses) | App functionality |
| Files and docs → **Files and docs** | Yes | Optional (prescription PDFs) | App functionality |
| App activity → **Other actions** | Yes | Required (the security log of account actions, and which customer invited which) | App functionality, Fraud prevention, security, and compliance |
| Device or other IDs → **Device or other IDs** | Yes | Optional (the push-notification token, when notifications are on) | App functionality |

Not collected: email, contacts, calendar, messages, SMS, audio, app interactions or analytics, crash logs, web browsing, payment card details, the phone's location.

Refer & share (since 1.0.9): a customer who invites friends sees each one's first name, the day they joined and whether they count yet. Anyone who types a code sees the first name of its owner. Nothing else about another customer is shown, and the app never reads the phone's contacts.

## Deletion and retention (for the privacy policy and reviewers)

**Deleted at once** when a customer deletes their account:
- name, mobile number and saved address
- sessions on every device
- push tokens
- unused free deliveries, and referrals that don't count yet
- notifications
- prescription files
- the addresses, phone numbers and notes on their past orders (and the map pins older versions sent)

**Kept, without identifying details:**
- past orders, as sales records (order number, service, lines, bill, dates)
- the security log of account actions, for fraud prevention
- counted referrals, without a name, because a friend's reward rests on them

## App Store Connect (App privacy)

Data linked to the user, used for App Functionality only, not used for tracking:

- **Contact info:** Name, Phone Number, Physical Address
- **Health & Fitness:** Health (prescriptions)
- **User Content:** Photos or Videos, Other User Content (prescription files)
- **Purchases:** Purchase History
- **Identifiers:** Device ID (push token)
