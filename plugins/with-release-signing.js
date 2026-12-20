// Signs the release APK with your own upload key when you have one, and with
// the template's debug key otherwise (the default, fine for your own phones).
//
// The key never goes in this repo. Gradle reads four properties from
// ~/.gradle/gradle.properties on your Mac (docs/RELEASE_ANDROID.md, "Your own
// signing key"):
//
//   MUHASABAH_UPLOAD_STORE_FILE=/Users/you/keys/muhasabah-upload.jks
//   MUHASABAH_UPLOAD_STORE_PASSWORD=...
//   MUHASABAH_UPLOAD_KEY_ALIAS=muhasabah-upload
//   MUHASABAH_UPLOAD_KEY_PASSWORD=...
//
// android/ is generated (npx expo prebuild --clean), so this lives here as a
// config plugin rather than as an edit to android/app/build.gradle.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// muhasabah: release signing';

const RELEASE_SIGNING_CONFIG = `
        ${MARK}
        release {
            if (findProperty('MUHASABAH_UPLOAD_STORE_FILE')) {
                storeFile file(findProperty('MUHASABAH_UPLOAD_STORE_FILE'))
                storePassword findProperty('MUHASABAH_UPLOAD_STORE_PASSWORD')
                keyAlias findProperty('MUHASABAH_UPLOAD_KEY_ALIAS')
                keyPassword findProperty('MUHASABAH_UPLOAD_KEY_PASSWORD')
            }
        }`;

function addReleaseSigning(gradle) {
  if (gradle.includes(MARK)) return gradle;

  // 1. A release signing config next to the template's debug one
  const debugConfig = /(signingConfigs\s*\{\s*debug\s*\{[^}]*\})/;
  if (!debugConfig.test(gradle)) {
    throw new Error('with-release-signing: no signingConfigs { debug { ... } } block in android/app/build.gradle');
  }
  let out = gradle.replace(debugConfig, `$1${RELEASE_SIGNING_CONFIG}`);

  // 2. The release build type uses it when the key is configured
  const releaseUsesDebug = /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/;
  if (!releaseUsesDebug.test(out)) {
    throw new Error('with-release-signing: the release build type no longer signs with signingConfigs.debug');
  }
  out = out.replace(
    releaseUsesDebug,
    "$1signingConfig(findProperty('MUHASABAH_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug)",
  );
  return out;
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error('with-release-signing: expected a Groovy android/app/build.gradle');
    }
    mod.modResults.contents = addReleaseSigning(mod.modResults.contents);
    return mod;
  });
};

module.exports.addReleaseSigning = addReleaseSigning;
