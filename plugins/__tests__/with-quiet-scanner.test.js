/* global it, expect */
const app = require('../../app.json');
const { quieten } = require('../with-quiet-scanner');

const bare = () => ({ manifest: { $: {}, application: [{ $: { 'android:name': '.MainApplication' } }] } });

it('takes out the one part that sends Google how the reader is used, and says that the camera isn’t needed', () => {
  // Twice, as when the project is made again over an earlier one
  const { manifest } = quieten(quieten(bare()));
  expect(manifest.$['xmlns:tools']).toBe('http://schemas.android.com/tools');
  expect(manifest.application[0].service).toEqual([
    {
      $: { 'android:name': 'com.google.android.datatransport.runtime.backends.TransportBackendDiscovery' },
      'meta-data': [{ $: { 'android:name': 'backend:com.google.android.datatransport.cct.CctBackendFactory', 'tools:node': 'remove' } }],
    },
  ]);
  expect(manifest['uses-feature'].map((f) => [f.$['android:name'], f.$['android:required']])).toEqual([
    ['android.hardware.camera', 'false'],
    ['android.hardware.camera.autofocus', 'false'],
  ]);
});

it('is in the build, after the camera, which asks for no microphone', () => {
  const { plugins, android, ios } = app.expo;
  const names = plugins.map((p) => (Array.isArray(p) ? p[0] : p));
  expect(names.indexOf('./plugins/with-quiet-scanner')).toBeGreaterThan(names.indexOf('expo-camera'));
  const [, camera] = plugins.find((p) => p[0] === 'expo-camera');
  expect(camera).toMatchObject({ microphonePermission: false, recordAudioAndroid: false });
  expect(android.blockedPermissions).toContain('android.permission.RECORD_AUDIO');
  expect(ios.infoPlist.NSCameraUsageDescription).toBe(camera.cameraPermission);
  expect(ios.infoPlist).not.toHaveProperty('NSMicrophoneUsageDescription');
});
