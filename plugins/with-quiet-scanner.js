// Keeps the QR code reader to itself.
//
// On Android expo-camera reads QR codes with Google's ML Kit. The reading is
// done on the phone, but the library also counts how it is used and sends that
// to Google (developers.google.com/ml-kit/android-data-disclosure). Every such
// message leaves through one part of Google's transport library, which is found
// by the line taken out here. Without it the library has nowhere to send to: it
// writes a line in the system's log, stores nothing, and reads codes as before.
//
// The camera is also marked as something the app can do without: only adding a
// device uses it, and a code to type does the same.
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

const DISCOVERY = 'com.google.android.datatransport.runtime.backends.TransportBackendDiscovery';
const SENDER = 'backend:com.google.android.datatransport.cct.CctBackendFactory';
const FEATURES = ['android.hardware.camera', 'android.hardware.camera.autofocus'];

function quieten(androidManifest) {
  const manifest = AndroidConfig.Manifest.ensureToolsAvailable(androidManifest);
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  app.service = (app.service ?? []).filter((s) => s.$['android:name'] !== DISCOVERY);
  app.service.push({ $: { 'android:name': DISCOVERY }, 'meta-data': [{ $: { 'android:name': SENDER, 'tools:node': 'remove' } }] });
  const root = manifest.manifest;
  root['uses-feature'] = (root['uses-feature'] ?? []).filter((f) => !FEATURES.includes(f.$['android:name']));
  for (const name of FEATURES) root['uses-feature'].push({ $: { 'android:name': name, 'android:required': 'false' } });
  return manifest;
}

module.exports = function withQuietScanner(config) {
  return withAndroidManifest(config, (mod) => {
    mod.modResults = quieten(mod.modResults);
    return mod;
  });
};

module.exports.quieten = quieten;
