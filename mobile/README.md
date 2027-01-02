# Kingfisher app (কিংফিশার)

The customer app for Android and iPhone, built with Flutter. It does everything the website does for a customer: the five services (কাঁচা বাজার, বাসা বদল, জরুরী ঔষুধ, পণ্য আদান প্রদান, LPG), order history with the price to confirm, notifications, today's offers and the profile. It talks to the same API as the website, `https://kingfisherbd24.com/api/v1`.

- **App ids.** Android has two, chosen by the build (`android/app/build.gradle.kts`). An id can never change once an app is on Google Play, and a phone updates an app only from a build with the same id and the same signing key.
  - `kingfisherbd24.com`: every build except the website's. It is the id of the live Google Play listing (<https://play.google.com/store/apps/details?id=kingfisherbd24.com>), so the bundle from `flutter build appbundle` updates that listing.
  - `com.kingfisherbd24.app`: the website's APK (`-P websiteApk=true`), which is the id phones that installed from the website already have. It is also the iOS bundle id and the code's `namespace`.
  - Phones treat the two as two apps. Someone with the website's APK who installs from Google Play has both until they remove one; their account and orders are on the server, so nothing is lost.
- **Version:** `version:` in `pubspec.yaml` (`1.1.0+11` means version 1.1.0, build 11). Raise the number after `+` for every APK or Play upload. Google Play refuses a bundle whose build number is not higher than every one uploaded to the listing before, on any track.
- **Same rules as the website.** The labels are the website's, word for word, and every price, fee and check comes from the server (`../CLAUDE.md` describes them).

## Building

The toolchain lives in one folder, `E:\kingfisher-dev`, outside the system PATH: Flutter 3.47.8, JDK 17 and the Android SDK. Open PowerShell and load it first:

```powershell
. E:\kingfisher-dev\env.ps1
cd E:\pashe-achi\Pashe-Achi\mobile
flutter pub get
flutter analyze
flutter test
# For the website: build/app/outputs/flutter-apk/app-release.apk, about 22 MB ("The APK on the website")
flutter build apk --release --target-platform android-arm,android-arm64 -P websiteApk=true
# For Google Play: build/app/outputs/bundle/release/app-release.aab
flutter build appbundle --release
```

To try the app against the server on this computer, run `npm run dev` in the project folder, start the emulator, then run the app on it. The emulator `kingfisher16k` is an Android 16 phone with 16 KB memory pages, the kind Google Play checks apps against.

```powershell
emulator -avd kingfisher16k        # opens the phone in its own window; leave it running
flutter run --dart-define=API_BASE=http://10.0.2.2:3000/api/v1
```

Release builds always use `https://kingfisherbd24.com`.

### The APK on the website

`/app-download` links to `/api/v1/app/apk` (`APP_DOWNLOADS` in `../src/shared/brand.ts`). That serves the APK uploaded on the admin panel's System page, or else the bundled `public/downloads/kingfisher.apk`. After a new build:

1. Raise the build number in `pubspec.yaml`.
2. Build it with the website command: `flutter build apk --release --target-platform android-arm,android-arm64 -P websiteApk=true`.
3. On the live site, open **/admin/system** (as the Super admin, or a role with System › App (APK)), choose `build/app/outputs/flutter-apk/app-release.apk`, type the version from `pubspec.yaml` and press **Upload**. It goes live at once, with no redeploy. The reverse proxy must allow the upload's size (Nginx: `client_max_body_size 200m;`).

You can still copy the APK to `../public/downloads/kingfisher.apk` and deploy instead, but an uploaded APK takes priority over it until you press **Remove upload** on the System page.

Phones that installed the APK from the website update by installing the new one over it.

**Why the website build is different.** A plain `flutter build apk --release` works too, but it comes to about 65 MB, because it carries uncompressed code for three kinds of processor. The website build keeps only the two that phones use (64-bit ARM and older 32-bit ARM) and compresses them. That brings it to about 22 MB, which matters on mobile data. Google Play gets the bundle, which keeps everything and sends each phone only its own part.

## The signing key (keep it safe)

Release builds are signed with the upload key `E:\kingfisher-dev\keys\kingfisher-upload.jks`. Its password is in `E:\kingfisher-dev\keys\KEEP-SAFE-kingfisher-upload.txt`, and `android/key.properties` (never committed) points to both.

- **Back up the `.jks` file and its password** to a password manager and a second drive. Every update, on the website and on Google Play, must be signed with this same key. Without it, existing installs can't be updated.
- **Google Play.** The live listing already has its keys: Google holds the app signing key, and accepts bundles signed with the **upload key** it has on record (Play Console → Test and release → App integrity → App signing → Upload key certificate). That certificate's SHA-1 must equal this key's:
  ```powershell
  keytool -list -v -keystore E:\kingfisher-dev\keys\kingfisher-upload.jks -alias upload
  ```
  If they differ, Play refuses the bundle ("signed with the wrong key"). On the same page choose **Request upload key reset**, and upload this key's certificate (`keytool -export -rfc -keystore E:\kingfisher-dev\keys\kingfisher-upload.jks -alias upload -file upload_certificate.pem`). Google switches it in about two days; installed apps are not affected.
- Without `key.properties`, a release build is signed with a debug key: fine for trying on a phone, refused by Google Play.

## Turning on push (popups when the app is closed)

Without these steps, popups come only through the live connection, so only while the app is open. Android freezes an app in the background within a minute or two, and a frozen app hears nothing (checked on Android 16). With Firebase Cloud Messaging (FCM, free) they also arrive in the background and when the app is closed. The store listing promises them, so set this up before publishing.

1. Go to <https://console.firebase.google.com>, then **Create a project** (for example "Kingfisher"). Google Analytics is not needed.
2. **Add app → Android**, twice, once for each app id:
   - Package name `kingfisherbd24.com` (the Google Play app), then **Add app** again with `com.kingfisherbd24.app` (the website's APK).
   - Only after both exist, download `google-services.json` (Project settings → General → either Android app) and put it in `mobile/android/app/`. The one file then names both ids. With only one of them in it, the build of the other stops with "No matching client found for package name".
   - Keep it out of git; the repository is public.
3. **Project settings → Service accounts → Generate new private key**. This downloads a JSON key for the server. Turn it into one line:
   ```bash
   node -e "console.log(require('fs').readFileSync('key.json').toString('base64'))"
   ```
   Put the result in `FCM_SERVICE_ACCOUNT=` in the server's `.env`, then restart the server. Delete the downloaded key file afterwards.
4. Build the APK again (and the bundle for Play). The app registers each phone with the server after sign-in. `GET /notifications` keeps working as before.

For the iPhone app, also:
- **Add app → iOS**, bundle id `com.kingfisherbd24.app`, and put `GoogleService-Info.plist` in `mobile/ios/Runner/`.
- In **Project settings → Cloud Messaging**, upload an APNs key (from the Apple Developer account: **Keys**, then **+**, with Apple Push Notifications service enabled).

## Building in the cloud (GitHub Actions)

`.github/workflows/mobile.yml` runs on every push that changes `mobile/`. It analyzes, tests and builds the APK and the Play bundle, and offers them as a download under the run's **Artifacts**. A tag such as `app-v1.0.1` also attaches `kingfisher.apk` to a GitHub Release.

Add these repository secrets (GitHub → Settings → Secrets and variables → Actions):

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | the `.jks` file in base64: `node -e "console.log(require('fs').readFileSync('E:/kingfisher-dev/keys/kingfisher-upload.jks').toString('base64'))"` |
| `ANDROID_KEYSTORE_PASSWORD` | the password from `KEEP-SAFE-kingfisher-upload.txt` |
| `ANDROID_KEY_ALIAS` | `upload` |
| `GOOGLE_SERVICES_JSON` | the contents of `google-services.json` (optional, for push) |

Without the key, the cloud builds are marked UNSIGNED and are for testing only. Running the workflow by hand (**Actions → Mobile app → Run workflow**) can also check that the iPhone app compiles.

## Google Play checklist

The app is already on Google Play as `kingfisherbd24.com`; these steps send it an update. Work in that app in <https://play.google.com/console>, in this order.

1. **Build number.** Under Test and release, open Production and every testing track and note the highest version code there. The number after `+` in `pubspec.yaml` must be higher; raise it and build again if it isn't.
2. **Upload key.** Check it as "The signing key" says. Do this first: a key reset takes about two days.
3. **Push.** Set up Firebase ("Turning on push") before building: the listing promises a notification at every step, and without Firebase they come only while the app is open.
4. **The bundle.** `kingfisher.aab` from the cloud build's artifact `kingfisher-android` (an artifact named `…UNSIGNED-test-only` was built without the key, and Play refuses it), or `flutter build appbundle --release` on the build PC.
5. **Policy → App content.** Open each declaration and make it match the app as it is now:
   - **Privacy policy:** `https://kingfisherbd24.com/privacy`
   - **App access:** "All or some functionality is restricted". What to tell reviewers depends on the admin panel's Catalog → Customer sign-in:
     - Password off: "Sign up with any Bangladeshi mobile number in the form 01XXXXXXXXX and any address. No code or password is needed."
     - Password on: make a customer account for the reviewers and give its mobile number and password. Leave that account alone while the app is in review.
   - **Ads:** No ads.
   - **Content rating:** answer the questionnaire (no violence, no chat between users, no gambling). Expect "Everyone".
   - **Target audience:** 18 and over; the app is not designed for children.
   - **Data safety:** the answers are in `store/data-safety.md`. The app no longer reads the phone's location (see the note at the top of that file before removing Location).
   - **Account deletion:** in the app (Profile → Delete account) and on the web at `https://kingfisherbd24.com/account-deletion`.
   - **Health apps declaration:** the app delivers medicine people order; it gives no diagnosis or treatment advice.
   - **Government apps, Financial features, News:** none.
6. **Prescription medicine.** Play allows delivering prescription medicine only against a valid prescription. The form takes a prescription photo or a typed list, so staff must ask for the prescription before pricing an order for a prescription-only medicine, and the listing says so. Don't publish that sentence unless it is what the shop does.
7. **Grow → Store listing** (Bangla and English): the texts in `store/listing.md`, the icon `store/icon-512.png`, the feature graphic from the cloud build's artifact, and new screenshots (`store/listing.md` says which; the old ones show a design the app no longer has).
8. **Release.**
   1. Test and release → Testing → **Internal testing** → Create new release, upload `kingfisher.aab`, add the release notes from `store/listing.md`, and roll out. Install it from the tester link on a phone and run "Before each release" below.
   2. Read the **pre-launch report** (Test and release → Testing → Pre-launch report) once Play has run it: fix crashes and anything marked as an error.
   3. **Promote release → Production**, with a staged roll-out (20% is a good start), and send it for review. Reviews usually take a few hours to a few days; raise the roll-out to 100% when the first days show no crashes (Quality → Android vitals).
9. **The website's APK.** Upload `kingfisher.apk` from the same build on `/admin/system` ("The APK on the website"), so both ways of getting the app have the same version.

A new listing (another developer account or another app) starts differently: **Create app**, then the same App content, listing and release steps. A new personal developer account must first run a closed test with at least 12 testers for 14 days.

What the app already does for Play's rules:
- Targets Android 16 (API 36), with 16 KB memory pages supported.
- Never asks for the phone's location: addresses are typed, and there is no map (since 1.0.8).
- Picks photos with the system photo picker, so it has no storage or media permission.
- Asks for notifications when they are useful (after the first order), never at launch.
- Has no advertising ID and no ads.
- Sends everything over HTTPS only.
- Lets people delete their account in the app and on the web.

## iPhone

The project is set up for iOS:
- bundle id `com.kingfisherbd24.app`, iOS 15 or newer
- camera and photo reasons, in English and Bangla
- push entitlement and background notifications

Building and publishing needs a Mac with Xcode and an Apple Developer account ($99 a year):

1. On the Mac: `flutter build ios --release`, or open `ios/Runner.xcworkspace` in Xcode.
2. In Xcode, under **Signing & Capabilities**, pick your team. **Push Notifications** is already there (`Runner.entitlements`).
3. Add an app privacy manifest (**File → New → File → App Privacy**) if App Store Connect asks for one, and fill in App Store Connect's privacy answers from `store/data-safety.md`.
4. **Product → Archive**, upload to App Store Connect, test with TestFlight, then submit. Apple also requires account deletion in the app, which the app already has.

## Before each release: a check on a phone

1. **Sign in.** Install the APK, sign up with a new number (type the location: no location prompt), and log out and back in. In Profile → আমার লোকেশন, change the address, save, and check an order form starts with it.
2. **Place one order per service:**
   - Fresh market, খুচরা, with a product picked from a category and a line typed by hand
   - Fresh market, পাইকারি, with 10 kg or more and the shop's name
   - House shifting with a vehicle and counts
   - Emergency medicine with a prescription photo
   - Parcel
   - LPG with a refill and a regulator: the bill shows the price at once
3. **Answer a price.** In the admin panel, send a price for the bazar order. The phone should pop up "price ready". Tap the popup: the order opens with the price card. Confirm it. With popups turned off on the Notifications screen, the same news shows as a bar at the bottom of the app while it is open.
4. **Switch language.** Bangla ↔ English from the top bar: the screens, the date picker and new notifications follow it.
5. **Notifications.** On the Notifications screen, turn popups off and back on.
6. **Refer & share.** From the menu, copy and share the code. Sign up with it on another phone (the box under the location says whose code it is): the friend shows on the list as waiting. With a free delivery from the admin panel's customer page, a parcel order's bill shows the charge struck through.
7. **Delete account.** With no running orders: Profile → Delete account. The app returns to the welcome screen with "Your account has been deleted."
