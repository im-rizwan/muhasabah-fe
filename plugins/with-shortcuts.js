// A long press on the app's icon: Qibla, Carry on reading, Count dhikr, Log a prayer.
//
// Android opens each one's address itself (muhasabah://open/qibla). On iPhone the list is
// in Info.plist and modules/shortcuts tells the app which was pressed. Both end on the
// pages in src/app/open; a test compares this list with src/features/quick/shortcuts.ts.
//
// The list is the same for everyone and in the app from the start, so it says nothing
// about who uses the phone.
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod, withInfoPlist } = require('expo/config-plugins');

// `paths` are the app's own icons (src/components/ui/icons.generated.ts); `symbol` is Apple's
const SHORTCUTS = [
  { id: 'qibla', label: 'Qibla', icon: 'salah', symbol: 'location.north.line' },
  { id: 'reading', label: 'Carry on reading', icon: 'quran', symbol: 'book' },
  { id: 'dhikr', label: 'Count dhikr', icon: 'dhikr', symbol: 'circle.dotted' },
  { id: 'prayer', label: 'Log a prayer', icon: 'check', symbol: 'checkmark' },
];

const INK = '#2C5D5B';
const GROUND = '#F8F6F1';
const HEAD = '<?xml version="1.0" encoding="utf-8"?>\n';

/** An icon's path, from the file the whole app draws its icons from. */
function iconPath(name, root) {
  const source = fs.readFileSync(path.join(root, 'src/components/ui/icons.generated.ts'), 'utf8');
  const found = new RegExp(`^\\s*"${name}": "([^"]+)"`, 'm').exec(source);
  if (!found) throw new Error(`with-shortcuts: no icon called ${name} in icons.generated.ts`);
  return found[1];
}

/** `size` dp, the icon `across` dp wide in the middle of it; `round` puts it on a disc of its own. */
const vector = (d, size, across, round) => `${HEAD}<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="${size}dp" android:height="${size}dp" android:viewportWidth="${size}" android:viewportHeight="${size}">
${round ? `  <path android:fillColor="${GROUND}" android:pathData="M${size / 2} 2a${size / 2 - 2} ${size / 2 - 2} 0 1 0 0.01 0z"/>\n` : ''}  <group android:translateX="${(size - across) / 2}" android:translateY="${(size - across) / 2}" android:scaleX="${across / 24}" android:scaleY="${across / 24}">
    <path android:pathData="${d}" android:strokeColor="${INK}" android:strokeWidth="1.75" android:strokeLineCap="round" android:strokeLineJoin="round"/>
  </group>
</vector>
`;

/** Every resource Android needs, by its path under res/. */
function androidFiles(packageName, root) {
  const files = {};
  const rows = SHORTCUTS.map(({ id, icon }) => {
    const d = iconPath(icon, root);
    // Android 8 and later shape the icon themselves; 7.1 shows it as it is
    files[`drawable/shortcut_${id}.xml`] = vector(d, 48, 24, true);
    files[`drawable/shortcut_${id}_mark.xml`] = vector(d, 108, 36, false);
    files[`drawable-anydpi-v26/shortcut_${id}.xml`] = `${HEAD}<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/shortcut_ground"/>
  <foreground android:drawable="@drawable/shortcut_${id}_mark"/>
</adaptive-icon>
`;
    return `  <shortcut android:shortcutId="${id}" android:enabled="true" android:icon="@drawable/shortcut_${id}" android:shortcutShortLabel="@string/shortcut_${id}">
    <intent android:action="android.intent.action.VIEW" android:targetPackage="${packageName}" android:targetClass="${packageName}.MainActivity" android:data="muhasabah://open/${id}"/>
  </shortcut>
`;
  });
  files['xml/shortcuts.xml'] = `${HEAD}<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">\n${rows.join('')}</shortcuts>\n`;
  files['values/shortcuts.xml'] = `${HEAD}<resources>\n  <color name="shortcut_ground">${GROUND}</color>\n${SHORTCUTS.map((s) => `  <string name="shortcut_${s.id}">${s.label}</string>\n`).join('')}</resources>\n`;
  return files;
}

/** Tells Android where the list is: on the activity the launcher starts. */
function addToManifest(manifest) {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  const name = 'android.app.shortcuts';
  activity['meta-data'] = [
    ...(activity['meta-data'] ?? []).filter((m) => m.$['android:name'] !== name),
    { $: { 'android:name': name, 'android:resource': '@xml/shortcuts' } },
  ];
  return manifest;
}

const iosItems = () => SHORTCUTS.map((s) => ({ UIApplicationShortcutItemType: s.id, UIApplicationShortcutItemTitle: s.label, UIApplicationShortcutItemIconSymbolName: s.symbol }));

module.exports = function withShortcuts(config) {
  let out = withAndroidManifest(config, (mod) => {
    mod.modResults = addToManifest(mod.modResults);
    return mod;
  });
  out = withDangerousMod(out, [
    'android',
    async (mod) => {
      const res = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res');
      for (const [file, text] of Object.entries(androidFiles(mod.android.package, mod.modRequest.projectRoot))) {
        await fs.promises.mkdir(path.dirname(path.join(res, file)), { recursive: true });
        await fs.promises.writeFile(path.join(res, file), text);
      }
      return mod;
    },
  ]);
  return withInfoPlist(out, (mod) => {
    mod.modResults.UIApplicationShortcutItems = iosItems();
    return mod;
  });
};

Object.assign(module.exports, { SHORTCUTS, androidFiles, addToManifest, iosItems });
