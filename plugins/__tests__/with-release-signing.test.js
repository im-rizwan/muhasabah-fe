/* global it, expect */
const { addReleaseSigning } = require('../with-release-signing');

// The signing part of the android/app/build.gradle that `expo prebuild` writes (SDK 54 template)
const TEMPLATE = `
android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}
`;

it('adds a release key read from Gradle properties, and keeps the debug key when none is set', () => {
  const out = addReleaseSigning(TEMPLATE);
  expect(out).toContain("storeFile file(findProperty('MUHASABAH_UPLOAD_STORE_FILE'))");
  expect(out).toContain(
    "signingConfig(findProperty('MUHASABAH_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug)",
  );
  // The debug build type is untouched
  expect(out).toMatch(/debug \{\s*signingConfig signingConfigs\.debug\s*\}/);
  // No key material in the repo, only property names
  expect(out).not.toMatch(/storePassword '(?!android')/);
});

it('is safe to run twice', () => {
  const once = addReleaseSigning(TEMPLATE);
  expect(addReleaseSigning(once)).toBe(once);
});

it('fails loudly if the template changes shape, rather than shipping an unsigned build', () => {
  expect(() => addReleaseSigning('android { }')).toThrow(/signingConfigs/);
  const noReleaseDebug = TEMPLATE.replace(/(release \{[\s\S]*?)signingConfig signingConfigs\.debug/, '$1');
  expect(() => addReleaseSigning(noReleaseDebug)).toThrow(/release build type/);
});
