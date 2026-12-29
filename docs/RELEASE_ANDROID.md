# Android release build (sideload over USB)

How to build a release APK of Muhasabah on a Mac, install it on an Android phone over USB, and use it against the live API. Free tools only: no EAS account, no Play Console.

| | |
| --- | --- |
| App id | `com.muhasabah.app` (version `1.0.0`, versionCode `1`, from `app.json`) |
| Live API | `https://muhasabah-api.onrender.com/api/v1` (Render, free plan). A release build uses it unless a `.env` file says otherwise. |
| Toolchain | Node 20, **JDK 17**, Android SDK Platform 36, Build-Tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1, Gradle 8.14.3 (downloaded by the wrapper) |
| Phones | Android 7.0 (API 24) and newer; built for Android 16 (API 36) |
| JS engine | Hermes (the APK holds compiled bytecode, not readable JavaScript) |
| Signing | The template's debug key, unless you set up your own key ([section 7](#7-your-own-signing-key)) |

What the release APK asks for: **location** (only when you tap "Use my current location" for prayer times, or "Use my location" on the Qibla screen; the phone asks you), **internet**, and **vibration** (haptics). Three more come with libraries and never show a prompt: **biometric** and **fingerprint** (from `expo-secure-store`, which can lock a saved value behind a fingerprint; the app doesn't use that), and **install referrer** (from `expo-application`; it can tell which store installed the app). [Reminders](REMINDERS.md) add **notifications** (Android 13 and later ask you, once you turn reminders on), and two that never show a prompt: starting after a restart, to set the reminders again, and a wake lock for the seconds an answer takes to send. [Screen time](PAUSE.md) adds the question whether it may **run in the background** (asked once someone chooses an app), **usage access** and **display over other apps**, which do nothing until the person switches them on in the phone's own settings, and a **foreground service**, which only runs while the pause is on. Nothing else: storage is blocked in `app.json`. Android backup is off (`allowBackup: false`): your sign-in is kept in the phone's keystore and can't move to another phone, and everything you log lives on your account, so nothing is lost by it.

## 1. Set up the Mac (once)

1. Homebrew, if you don't have it: https://brew.sh

2. Node 20 (CI uses Node 20):

   ```sh
   brew install node@20
   echo "export PATH=\"$(brew --prefix node@20)/bin:\$PATH\"" >> ~/.zshrc
   source ~/.zshrc
   node -v        # v20.x
   ```

   Node 20 reached end of life in April 2026, so Homebrew may warn or, later, refuse to install it. If it refuses, use Node 22 instead (it works for this app): `brew install node@22`, and write `node@22` in the `echo` line above.

3. JDK 17. React Native 0.81's Gradle plugin compiles with a Java 17 toolchain, so a newer JDK on its own (21, 23) is not enough:

   ```sh
   brew install --cask zulu@17
   echo 'export JAVA_HOME=/Library/Java/JavaVirtualMachines/zulu-17.jdk/Contents/Home' >> ~/.zshrc
   source ~/.zshrc
   java -version  # openjdk version "17..."
   ```

4. The Android SDK. Pick **one** of these.

   **a. Android Studio** (easiest; you also get an emulator): install it from https://developer.android.com/studio, open it once, then **Settings › Languages & Frameworks › Android SDK**:
   - **SDK Platforms**: Android 16.0 (API 36).
   - **SDK Tools** (tick **Show Package Details**): Android SDK Build-Tools **36.0.0**, NDK (Side by side) **27.1.12297006**, CMake **3.22.1**, Android SDK Platform-Tools, Android SDK Command-line Tools (latest).

   Then:

   ```sh
   cat >> ~/.zshrc <<'EOF'
   export ANDROID_HOME="$HOME/Library/Android/sdk"
   export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
   EOF
   source ~/.zshrc
   ```

   **b. Command-line tools only** (no Android Studio):

   ```sh
   brew install --cask android-commandlinetools
   cat >> ~/.zshrc <<'EOF'
   export ANDROID_HOME="$(brew --prefix)/share/android-commandlinetools"
   export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
   EOF
   source ~/.zshrc
   sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0" "ndk;27.1.12297006" "cmake;3.22.1"
   ```

5. Accept the SDK licences and check the tools answer:

   ```sh
   yes | sdkmanager --licenses
   adb version
   ```

   Gradle downloads any SDK piece it still misses, as long as the licences are accepted.

## 2. Set up the phone (once)

1. **Settings › About phone**: tap **Build number** seven times to turn on Developer options.
2. **Settings › System › Developer options**: turn on **USB debugging**.
3. Connect the phone with a cable that carries data. If the phone asks what the USB connection is for, choose **File transfer**.
4. Accept **Allow USB debugging?** on the phone (tick **Always allow from this computer**), and check:

   ```sh
   adb devices    # one line ending in "device"
   ```

   `unauthorized` means the prompt on the phone isn't accepted yet ([Troubleshooting](#10-troubleshooting)).

5. If an early test build of Muhasabah is on the phone, remove it once. It used another app id (`com.anonymous.muhasabahmobile`), so it would sit next to the real app and talk to an address that no longer works:

   ```sh
   adb uninstall com.anonymous.muhasabahmobile   # a "Failure" line (e.g. DELETE_FAILED_INTERNAL_ERROR) means there was none
   ```

## 3. Build the release APK

1. Get the code and the exact dependencies:

   ```sh
   git clone https://github.com/im-rizwan/muhasabah-fe.git
   cd muhasabah-fe
   npm ci
   ```

   Already cloned it before? Then in place of the first two lines, go into the folder (`cd muhasabah-fe`, if you're not in it yet) and run `git pull`, then `npm ci`.

2. Check nothing points the release at another server. A release build reads `.env.production.local`, `.env.local`, `.env.production` and `.env`; with none of them setting `EXPO_PUBLIC_API_URL` it uses the live API. This should print nothing:

   ```sh
   grep -s EXPO_PUBLIC_API_URL .env .env.local .env.production .env.production.local
   ```

   `.env.production` is committed and holds the public values a release needs, today the support address shown on **This account is unavailable › Contact support**:

   ```sh
   grep EXPO_PUBLIC_SUPPORT_EMAIL .env.production
   ```

   To change it, edit it in `.env.production` and in `eas.json` (both build profiles) together; a test fails if they disagree.

3. Clear Metro's cache, which keeps the values it built in last time:

   ```sh
   rm -rf "${TMPDIR:-/tmp}"/metro-* "${TMPDIR:-/tmp}"/haste-map-*
   ```

4. Generate the native project from `app.json`. `android/` is generated and git-ignored; `--clean` rebuilds it so every `app.json` change lands. Never edit files in `android/` by hand: the next `--clean` throws the edit away. Settings belong in `app.json` or a config plugin in `plugins/`.

   ```sh
   npx expo prebuild --platform android --clean
   ```

5. Build:

   ```sh
   cd android
   ./gradlew assembleRelease
   cd ..
   ```

   The first build downloads Gradle 8.14.3, the Android Gradle plugin and the libraries, and compiles native code for four CPU types, so expect 10 to 20 minutes. Later builds reuse that work.

   For a faster build and a smaller APK that runs on 64-bit phones only (nearly every phone from the last six years):

   ```sh
   (cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a)
   ```

6. The APK:

   ```
   android/app/build/outputs/apk/release/app-release.apk
   ```

   In the bundling step the log says `env: load .env.production` and `env: export EXPO_PUBLIC_SUPPORT_EMAIL`: that is the support address going in.

## 4. Check the APK (optional, two minutes)

```sh
APK=android/app/build/outputs/apk/release/app-release.apk
BT=$(ls -d "$ANDROID_HOME"/build-tools/36.*/ | tail -1)

# id, versions, SDK levels, permissions
"$BT"aapt2 dump badging "$APK" | grep -E "^package|sdkVersion|uses-permission"
#   package: name='com.muhasabah.app' versionCode='1' versionName='1.0.0' ...
#   minSdkVersion:'24'   targetSdkVersion:'36'
#   uses-permission: ACCESS_COARSE_LOCATION, ACCESS_FINE_LOCATION, INTERNET, VIBRATE,
#     USE_BIOMETRIC, USE_FINGERPRINT (expo-secure-store's biometric library),
#     com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE (expo-application),
#     com.muhasabah.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION (AndroidX declares it for itself)
#     POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED, SCHEDULE_EXACT_ALARM, WAKE_LOCK (modules/reminders, docs/REMINDERS.md),
#     PACKAGE_USAGE_STATS, SYSTEM_ALERT_WINDOW, FOREGROUND_SERVICE, FOREGROUND_SERVICE_SPECIAL_USE,
#     REQUEST_IGNORE_BATTERY_OPTIMIZATIONS (modules/pause, docs/PAUSE.md).
#   Nothing for push messages (c2dm RECEIVE), USE_EXACT_ALARM or storage.

# no plain http allowed (prints nothing)
"$BT"aapt2 dump xmltree --file AndroidManifest.xml "$APK" | grep -i cleartext

# Hermes bytecode, pointing at the live API, with the support address
unzip -p "$APK" assets/index.android.bundle | head -c 8 | xxd    # c61f bc03 c103 191f is Hermes
unzip -p "$APK" assets/index.android.bundle | strings | grep -E "onrender.com/api/v1|@gmail.com"

# which key signed it
"$BT"apksigner verify --print-certs "$APK" | head -3
#   CN=Android Debug is the template's debug key (section 7 for your own)
```

## 5. Install it and first launch

1. With the phone listed by `adb devices`:

   ```sh
   adb install -r android/app/build/outputs/apk/release/app-release.apk
   ```

   `-r` replaces an installed copy and keeps its data (your sign-in and anything waiting to sync).

   Or, in place of 3.5 and this step, one command that builds the release variant and installs it on the connected phone:

   ```sh
   npx expo run:android --variant release --device
   ```

2. Open **Muhasabah**. The icon is a closed teal journal on a light background.

3. **The first open after a quiet spell is slow, on purpose.** The free Render plan puts the API to sleep after about 15 minutes without requests and takes up to a minute to start (about 40 seconds when last measured). Meanwhile the app shows **Waking things up · This can take up to a minute.** That is not an error. The app pings the server as soon as it opens or comes back to the foreground so it starts waking early, and anything you log meanwhile is kept on the phone and sent once the server is up. Before showing the app to someone, open it a minute early (or run the `curl` in [Troubleshooting](#10-troubleshooting)) so the server is already awake.

4. Create an account or sign in. The 6-digit code arrives by email from Muhasabah; check spam or promotions if it doesn't.

## 6. Update to a new build

```sh
git pull
npm ci
rm -rf "${TMPDIR:-/tmp}"/metro-* "${TMPDIR:-/tmp}"/haste-map-*
npx expo prebuild --platform android --clean
(cd android && ./gradlew assembleRelease)
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

Your data stays. Raise `expo.android.versionCode` (and `expo.version`) in `app.json` for each build you hand to someone, so **Settings › Apps › Muhasabah** shows which one is installed:

```sh
adb shell dumpsys package com.muhasabah.app | grep -E "versionName|versionCode"
```

Installing a lower `versionCode` over a higher one needs `adb install -r -d`.

## 7. Your own signing key

The debug key that Expo's template ships is the same for everyone, which is fine for your own phones and demos. Before publishing anywhere (Play Store, a download link), make your own **upload key** and keep it **out of git**: the repo is public, and `.gitignore` already refuses `*.jks`, `*.p12` and `*.key` files.

1. Make the key once, in a folder outside the repo, and back it up (a password manager or an encrypted drive). Lose it and you can't update the app for people who installed it:

   ```sh
   mkdir -p ~/keys
   keytool -genkeypair -v -storetype PKCS12 -keystore ~/keys/muhasabah-upload.jks \
     -alias muhasabah-upload -keyalg RSA -keysize 2048 -validity 10000
   ```

   It asks for a password and a name; the name can be yours.

2. Tell Gradle where it is, in your own Gradle settings (never in the repo):

   ```sh
   mkdir -p ~/.gradle
   cat >> ~/.gradle/gradle.properties <<'EOF'
   MUHASABAH_UPLOAD_STORE_FILE=/Users/YOUR_MAC_USER/keys/muhasabah-upload.jks
   MUHASABAH_UPLOAD_STORE_PASSWORD=the password you chose
   MUHASABAH_UPLOAD_KEY_ALIAS=muhasabah-upload
   MUHASABAH_UPLOAD_KEY_PASSWORD=the password you chose
   EOF
   ```

   Use the full path (no `~`). If the password has a backslash (`\`) in it, write it twice (`\\`) in this file, since Gradle reads a single backslash as the start of a special character.

3. Build as in section 3. `plugins/with-release-signing.js` adds a release signing config to the generated `android/app/build.gradle` that uses these four properties when they're set, and the debug key when they aren't. `apksigner verify --print-certs` (section 4) then shows your name instead of `CN=Android Debug`.

4. **Switching keys needs one uninstall.** Android won't update an app signed with another key (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`). First open **Settings › Connection** in the app and check it says **Everything is synced**, so nothing waiting on the phone is lost. Then:

   ```sh
   adb uninstall com.muhasabah.app
   adb install android/app/build/outputs/apk/release/app-release.apk
   ```

   and sign in again. From then on, updates install over each other as before.

## 8. Point the app at a local backend instead

For development against the backend running on your Mac (`npm run dev` in `track-your-life`, port 3000):

1. Create `.env.development.local` (git-ignored; see `.env.example`). Over USB the simplest way is to forward the phone's port 3000 to the Mac:

   ```sh
   echo 'EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1' > .env.development.local
   adb reverse tcp:3000 tcp:3000
   ```

   Over Wi-Fi, use the Mac's address (System Settings › Wi-Fi › Details), e.g. `http://192.168.1.20:3000/api/v1`.

2. Run a development build (debug builds allow plain `http`):

   ```sh
   npx expo run:android --device
   ```

   After changing `.env.development.local`, restart Metro with a clear cache: `npx expo start -c`.

A release APK only talks to `https` servers: Android blocks plain `http` in release builds. To point a release somewhere else, put an `https` URL in `.env.production.local`, clear Metro's cache (3.3) and rebuild. Delete that file to go back to the live API.

## 9. Seeing what the app logs

With the phone connected and the app open:

```sh
adb logcat --pid="$(adb shell pidof -s com.muhasabah.app)"          # everything from the app
adb logcat '*:S' ReactNative:V ReactNativeJS:V AndroidRuntime:E      # JavaScript and crashes only
```

A crash at start shows under `AndroidRuntime` with `FATAL EXCEPTION`. Release builds keep a few `console.warn`/`console.error` lines (nothing secret in them); development-only warnings are compiled out.

## 10. Troubleshooting

**`adb devices` shows `unauthorized`.** Unlock the phone and look for **Allow USB debugging?**. If it doesn't appear: Developer options › **Revoke USB debugging authorizations**, unplug, plug back in, then `adb kill-server && adb start-server && adb devices`.

**`adb devices` shows nothing.** Another cable (some only charge) or port, USB mode **File transfer**, USB debugging still on.

**"Waking things up" for a long time.** Normal for up to a minute after a quiet spell. Check the server from the Mac:

```sh
curl -i https://muhasabah-api.onrender.com/api/v1/health
```

`200` means it's up (pull to refresh or reopen the app). The first request after a sleep can itself take 40 seconds or so. Anything other than `200` after a minute: look at the service in the Render dashboard.

**"This account is unavailable" shows no Contact support.** The bundle was built without `EXPO_PUBLIC_SUPPORT_EMAIL`: check `.env.production` (3.2), that `NODE_ENV` isn't set to something other than `production` in your shell, and clear Metro's cache (3.3) before rebuilding.

**The app talks to the wrong server.** A `.env` file set `EXPO_PUBLIC_API_URL`, or Metro reused an old value. Do 3.2 and 3.3 again and rebuild.

**`INSTALL_FAILED_UPDATE_INCOMPATIBLE`.** The installed copy was signed with another key (your own key vs the debug key, or a build from another computer). See 7.4.

**`INSTALL_FAILED_VERSION_DOWNGRADE`.** The installed copy has a higher `versionCode`: `adb install -r -d …`, or raise `versionCode` in `app.json`.

**`SDK location not found`.** `ANDROID_HOME` isn't set in this shell (1.4). Set it in `~/.zshrc`, not in `android/local.properties`, which `prebuild --clean` deletes.

**`No matching toolchains found for requested specification: {languageVersion=17}`, or another Java complaint.** JDK 17 isn't installed or `JAVA_HOME` points elsewhere (1.3). Then `(cd android && ./gradlew --stop)` and build again.

**NDK or CMake not found.** Install exactly NDK 27.1.12297006 and CMake 3.22.1 (1.4), or let Gradle fetch them after `yes | sdkmanager --licenses`.

**Gradle runs out of memory.** Build for one CPU type (3.5), or raise the memory in `~/.gradle/gradle.properties`, which outlives `prebuild --clean`: `org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1g`.

**"Location is off for Muhasabah".** The phone refused the permission. Tap **Open phone Settings**, or type the city and country instead; prayer times only need the city.

## Release settings, and why

These live in `app.json` and `plugins/`, and `src/smoke/__tests__/release-config.static.test.ts` pins them:

- **Permissions**: location while in use, internet, vibration, plus three that libraries add without a prompt (biometric and fingerprint from `expo-secure-store`, install referrer from `expo-application`). Reminders ([REMINDERS.md](REMINDERS.md)) add four of their own in `modules/reminders`: showing notifications (Android 13 asks the person), setting them again after a restart, a wake lock for the seconds an answer takes to send, and `SCHEDULE_EXACT_ALARM`, which does nothing until the person allows "Alarms & reminders" in the phone's settings. They never ask for `USE_EXACT_ALARM`, the one Google keeps for alarm clocks and calendars and reviews by declaration. Screen time ([PAUSE.md](PAUSE.md)) adds five in `modules/pause`: `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`, for which Google Play wants a reason (the feature can't notice an opening while the phone puts it to sleep), usage access and display over other apps, both off until the person switches them on in the phone's settings, and a foreground service of the kind "special use", which Google wants explained in the Play Console. `expo-notifications` is not installed: reminders don't use it, and its Firebase library would add `ACCESS_NETWORK_STATE` and `c2dm RECEIVE`. Background location is off.
- **Backup**: `allowBackup: false`. Tokens live in the Android keystore (expo-secure-store) and can't be restored on another phone, so a cloud backup would only carry a stale offline queue. Phone-to-phone transfer on Android 12+ may still copy that queue; each entry belongs to the account that wrote it, and another account never sends it.
- **Plain http**: never in release (`targetSdk` 36 blocks it by default and nothing turns it on). Development builds allow it for a local backend.
- **Deep links**: `muhasabah://` opens the app (`muhasabah://today`, `muhasabah://worship?section=quran`). A link to a signed-in screen while signed out goes to Sign in.
- **Predictive back**: off (`predictiveBackGestureEnabled: false`). expo-router 6's native stack doesn't animate Android's predictive back preview yet, and the app's sheets close on Back themselves; Back works as it always has. Turn it on once react-native-screens supports it and the sheets have been checked on a phone.
- **What differs in release**: the API contract check is off (it logs in development and fails tests), the developer gallery `/dev/components` redirects home, expo-router's sitemap is off, a screen that throws shows "Something went wrong on this screen" with Try again instead of a red box, and LogBox doesn't exist.
- **Not turned on**: R8 minify and resource shrinking (`android.enableMinifyInReleaseBuilds`). They'd make the APK smaller but need a check on a real phone first.
