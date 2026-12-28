import fs from 'fs';
import path from 'path';
import { colors } from '@/theme/tokens.generated';

/**
 * The Android release settings in app.json that docs/RELEASE_ANDROID.md
 * explains. A change to any of them is a release decision, so it fails here
 * first and gets made on purpose.
 */
const root = path.resolve(__dirname, '../../..');
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const android = app.android;

it('keeps the app id, the deep link scheme and Hermes', () => {
  expect(android.package).toBe('com.muhasabah.app');
  expect(app.ios.bundleIdentifier).toBe('com.muhasabah.app');
  expect(app.scheme).toBe('muhasabah');
  // Hermes is Expo's default; a jsEngine of "jsc" would drop it
  expect(app.jsEngine ?? 'hermes').toBe('hermes');
  expect(android.jsEngine ?? 'hermes').toBe('hermes');
});

it('signs a release with the upload key from ~/.gradle/gradle.properties when one is set (plugins/with-release-signing.js)', () => {
  expect(app.plugins).toContain('./plugins/with-release-signing');
});

it('turns Android backup off: tokens live in the keystore and cannot be restored, the account lives on the server', () => {
  expect(android.allowBackup).toBe(false);
});

it('blocks every permission the app does not use (no storage)', () => {
  expect(android.blockedPermissions).toEqual(
    expect.arrayContaining([
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      // The camera only looks for a QR code (plugins/with-quiet-scanner.js)
      'android.permission.RECORD_AUDIO',
    ]),
  );
  // The pause before other apps opens in front of them (docs/PAUSE.md): each person switches it on in the phone's settings, or never
  expect(android.blockedPermissions).not.toContain('android.permission.SYSTEM_ALERT_WINDOW');
  // Reminders (docs/REMINDERS.md) show notifications, and set them again after a restart
  expect(android.blockedPermissions).not.toContain('android.permission.POST_NOTIFICATIONS');
  expect(android.blockedPermissions).not.toContain('android.permission.RECEIVE_BOOT_COMPLETED');
  // Anything asked for on top of what the plugins add needs a reason
  expect(android.permissions ?? []).toEqual([]);
  // Prayer times use the location while the app is open, never in the background
  const location = app.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-location');
  expect(location[1].isAndroidBackgroundLocationEnabled).toBe(false);
  expect(location[1].isAndroidForegroundServiceEnabled ?? false).toBe(false);
});

it('leaves Apple’s Screen Time out until Apple has allowed it: a free account can’t sign an app with it (docs/PAUSE.md)', () => {
  expect(app.plugins).toContainEqual(['./plugins/with-pause-iphone', { screenTime: false }]);
  expect(JSON.stringify(app.ios)).not.toMatch(/family-controls|application-groups/i);
});

it('leaves expo-notifications out: reminders are the app’s own module, and its Firebase library would add two more permissions and Google’s push service', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  expect({ ...pkg.dependencies, ...pkg.devDependencies }).not.toHaveProperty('expo-notifications');
});

it('asks for no more than reminders need: the exact alarm that the person allows, never the one an app takes for itself, and no way round battery saving', () => {
  const manifest = fs.readFileSync(path.join(root, 'modules/reminders/android/src/main/AndroidManifest.xml'), 'utf8');
  const asked = [...manifest.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map((m) => m[1]);
  expect(asked.sort()).toEqual(['android.permission.POST_NOTIFICATIONS', 'android.permission.RECEIVE_BOOT_COMPLETED', 'android.permission.SCHEDULE_EXACT_ALARM', 'android.permission.WAKE_LOCK']);
});

it('starts from index.ts, which hears an answer given with the app closed before any screen loads', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  expect(pkg.main).toBe('index.ts');
  expect(fs.readFileSync(path.join(root, 'index.ts'), 'utf8')).toMatch(/reminders\/background'[^]*expo-router\/entry/);
});

it('never allows plain http in a release build', () => {
  expect(JSON.stringify(app)).not.toMatch(/usesCleartextTraffic/);
});

it('keeps predictive back off until the navigation stack animates it', () => {
  expect(android.predictiveBackGestureEnabled).toBe(false);
});

it('has the launcher icon, the adaptive icon with a themed layer, and the splash, all present', () => {
  const files = [
    app.icon,
    app.ios.icon.light,
    app.ios.icon.dark,
    app.ios.icon.tinted,
    android.adaptiveIcon.foregroundImage,
    android.adaptiveIcon.monochromeImage,
    android.adaptiveIcon.backgroundImage,
    app.splash.image,
    app.splash.dark.image,
  ];
  for (const file of files) expect(fs.existsSync(path.join(root, file))).toBe(true);
  // design system, Logo: the app icon sits on a light ground in every theme
  expect(android.adaptiveIcon.backgroundColor).toBe(colors.light.canvas);
});
