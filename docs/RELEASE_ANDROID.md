# Android release build (sideload over USB)

How to build a release APK of Muhasabah on a Mac, install it on an Android phone over USB, and use it against the live API. No EAS account or paid service is needed.

- App id: `com.muhasabah.app`
- Live API: `https://track-your-life.onrender.com/api/v1` (Render, free plan). A release build talks to it by default.
- Signing: the release APK is signed with the Android debug key that Expo's template ships. That is fine for installing on your own phones. Before a Play Store release you would create your own upload key.

## 1. Set up the Mac (once)

1. Install Homebrew if you don't have it: https://brew.sh

2. Install Node 20 (20.19.4 or newer; CI uses Node 20) and check it:

   ```sh
   brew install node@20
   echo "export PATH=\"$(brew --prefix node@20)/bin:\$PATH\"" >> ~/.zshrc
   source ~/.zshrc
   node -v
   ```

3. Install JDK 17 (React Native 0.81 builds with Java 17) and point `JAVA_HOME` at it:

   ```sh
   brew install --cask zulu@17
   echo 'export JAVA_HOME=/Library/Java/JavaVirtualMachines/zulu-17.jdk/Contents/Home' >> ~/.zshrc
   source ~/.zshrc
   java -version   # should say 17
   ```

4. Install Android Studio (https://developer.android.com/studio), open it once, and in **Settings › Languages & Frameworks › Android SDK**:
   - **SDK Platforms**: Android 16 (API 36).
   - **SDK Tools**: Android SDK Build-Tools 36, Android SDK Platform-Tools, Android SDK Command-line Tools, NDK (Side by side) 27.1.12297006, CMake.

   Gradle downloads any missing piece itself as long as the licences are accepted, which the next step does.

5. Tell the shell where the SDK is, and accept the licences:

   ```sh
   cat >> ~/.zshrc <<'EOF'
   export ANDROID_HOME="$HOME/Library/Android/sdk"
   export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
   EOF
   source ~/.zshrc
   yes | sdkmanager --licenses
   adb version
   ```

## 2. Set up the phone (once)

1. **Settings › About phone**: tap **Build number** seven times to turn on Developer options.
2. **Settings › System › Developer options**: turn on **USB debugging**.
3. Connect the phone with a USB cable that carries data. If the phone asks what the USB connection is for, choose **File transfer**.
4. Check the Mac sees it, and accept the **Allow USB debugging?** prompt on the phone (tick **Always allow from this computer**):

   ```sh
   adb devices
   ```

   You should see one line ending in `device`. `unauthorized` means the prompt on the phone hasn't been accepted yet (see Troubleshooting).

## 3. Build the release APK

1. Get the code and install the exact dependencies:

   ```sh
   git clone https://github.com/im-rizwan/muhasabah-fe.git   # already cloned? cd muhasabah-fe && git pull
   cd muhasabah-fe
   npm ci
   ```

2. Make sure nothing points the release at another server. A release build reads `.env.production.local`, `.env.local`, `.env.production` and `.env`; with none of them setting `EXPO_PUBLIC_API_URL`, it uses the live API. This should print nothing:

   ```sh
   grep -s EXPO_PUBLIC_API_URL .env .env.local .env.production .env.production.local
   ```

   (`.env.development.local`, used by `npx expo start`, is never read by a release build.)

   `.env.production` is committed and holds the public values every release build needs, such as `EXPO_PUBLIC_SUPPORT_EMAIL`, the address on **This account is unavailable** › **Contact support**. Gradle's bundling step runs Expo CLI in production mode, which reads that file, so the APK gets the address with nothing more to do. Check it's there:

   ```sh
   grep EXPO_PUBLIC_SUPPORT_EMAIL .env.production
   ```

   To change the address, edit it in `.env.production` and in `eas.json` (both build profiles) together, then clear Metro's cache (next step) and rebuild; a test fails if the two disagree. Put local-only overrides in `.env.production.local` (git-ignored, read first), not in `.env.production`.

3. Clear Metro's cache. It keeps the values it built in last time, so a changed `.env` file could otherwise be ignored:

   ```sh
   rm -rf "${TMPDIR:-/tmp}"/metro-* "${TMPDIR:-/tmp}"/haste-map-*
   ```

4. Generate the native Android project from `app.json` (the `android/` folder is generated and git-ignored; `--clean` rebuilds it so `app.json` changes always land):

   ```sh
   npx expo prebuild -p android --clean
   ```

5. Build. The first build downloads Gradle and the SDK pieces and takes a while (10 to 20 minutes); later builds are much faster.

   ```sh
   cd android
   ./gradlew assembleRelease
   cd ..
   ```

   For a quicker build that only runs on 64-bit phones (almost every phone from the last six years), add `-PreactNativeArchitectures=arm64-v8a`.

6. The APK is here:

   ```
   android/app/build/outputs/apk/release/app-release.apk
   ```

## 4. Install it on the phone

1. If an earlier test build of Muhasabah is on the phone, remove it once. It used an older app id, so it would stay next to the new one and talk to an address that no longer works:

   ```sh
   adb uninstall com.anonymous.muhasabahmobile
   ```

   "Unknown package" means there was none; that's fine.

2. With the phone connected and listed by `adb devices`:

   ```sh
   adb install -r android/app/build/outputs/apk/release/app-release.apk
   ```

   `-r` replaces an installed copy and keeps its data (your sign-in and anything saved on the device).

3. Open **Muhasabah** on the phone.

4. The first open after the server has been idle for about 15 minutes shows **Waking things up**: the free Render plan puts the API to sleep and it can take up to a minute to start. That is expected, not an error. The app pings the server as soon as it opens or comes back to the foreground so it starts waking early, and anything you log meanwhile is kept on the phone and sent once the server is up.

Shortcut: steps 3.5 and 4.1 in one command (builds the release variant and installs it on the connected phone):

```sh
npx expo run:android --variant release --device
```

## 5. Update the app later

1. Pull and rebuild, then install over the old copy (data is kept):

   ```sh
   git pull
   npm ci
   rm -rf "${TMPDIR:-/tmp}"/metro-* "${TMPDIR:-/tmp}"/haste-map-*
   npx expo prebuild -p android --clean
   (cd android && ./gradlew assembleRelease)
   adb install -r android/app/build/outputs/apk/release/app-release.apk
   ```

2. Optional but tidy: raise `expo.android.versionCode` (and `expo.version`) in `app.json` for each build you keep, so **Settings › Apps › Muhasabah** shows which one is installed. Installing a lower `versionCode` over a higher one needs `adb install -r -d`.

The signing key stays the same across `prebuild --clean` (it is the template's debug key), so updates install over the old copy without losing data.

## 6. Point the app at a local backend instead

For development against the backend running on your Mac (`npm run dev` in `track-your-life`, listening on port 3000):

1. Create `.env.development.local` (git-ignored; see `.env.example`). The simplest way over USB is to forward the phone's port 3000 to the Mac, so `localhost` on the phone reaches the Mac:

   ```sh
   echo 'EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1' > .env.development.local
   adb reverse tcp:3000 tcp:3000
   ```

   Over Wi-Fi instead, use the Mac's address (System Settings › Wi-Fi › Details), e.g. `http://192.168.1.20:3000/api/v1`, (the backend listens on all interfaces by default).

2. Run a development build on the phone (debug builds allow plain `http`):

   ```sh
   npx expo run:android --device
   ```

   After changing `.env.development.local`, restart Metro with a clear cache: `npx expo start -c`.

A release APK only talks to `https` servers (Android blocks plain `http` in release builds), so to point a release build somewhere else, put an `https` URL in `.env.production.local`, clear Metro's cache (3.3) and rebuild. Delete that file again to go back to the live API.

## 7. Troubleshooting

**`adb devices` shows `unauthorized`.** The phone hasn't accepted this Mac yet. Unlock the phone and look for the **Allow USB debugging?** prompt. If it doesn't appear: Developer options › **Revoke USB debugging authorizations**, unplug, plug back in, then:

```sh
adb kill-server && adb start-server && adb devices
```

**`adb devices` shows nothing.** Try another cable (some only charge) and another port, set the USB mode to **File transfer**, and check USB debugging is still on.

**The app shows "Waking things up" for a while.** Normal after about 15 minutes without use: the free Render plan is starting the server, which takes up to a minute. If it lasts much longer, check the server from the Mac:

```sh
curl -i https://track-your-life.onrender.com/health
```

A `200` with `{"status":"ok"}` means it is up (pull to refresh or reopen the app). Anything else: look at the service in the Render dashboard.

**"This account is unavailable" shows no address or Contact support.** The bundle was built without `EXPO_PUBLIC_SUPPORT_EMAIL`: check `.env.production` (3.2), that `NODE_ENV` isn't set to something other than `production` in your shell, and clear Metro's cache (3.3) before rebuilding. Development builds (`npx expo start`) don't read `.env.production`, so they show the title alone.

**The app talks to the wrong server.** A `.env` file set `EXPO_PUBLIC_API_URL`, or Metro reused an old value. Do 3.2 and 3.3 again, then rebuild.

**`INSTALL_FAILED_UPDATE_INCOMPATIBLE`.** The installed copy was signed with a different key (e.g. built on another computer with its own key). Uninstall it first; this removes its data from the phone, though everything already synced stays on your account:

```sh
adb uninstall com.muhasabah.app
```

**`INSTALL_FAILED_VERSION_DOWNGRADE`.** The installed copy has a higher `versionCode`. Use `adb install -r -d …`, or raise `versionCode` in `app.json` and rebuild.

**`SDK location not found`.** `ANDROID_HOME` isn't set in this shell (step 1.5). Set it in `~/.zshrc` rather than `android/local.properties`, which `prebuild --clean` deletes.

**Gradle complains about the Java version.** `java -version` must say 17 and `JAVA_HOME` must point at JDK 17 (step 1.3). Then `cd android && ./gradlew --stop` and build again.

**Gradle runs out of memory.** In `android/gradle.properties`, raise `org.gradle.jvmargs` (e.g. `-Xmx4096m`), or build for one architecture (3.5).

**Seeing what the app logs.** With the phone connected:

```sh
adb logcat '*:S' ReactNative:V ReactNativeJS:V
```
