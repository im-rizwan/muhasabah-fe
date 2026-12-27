/* global it, expect */
const app = require('../../app.json');
const { keepSamplerOff } = require('../with-steady-start');

it('switches the memory sampler off on the app itself, and keeps what the manifest already says', () => {
  const manifest = {
    manifest: { application: [{ $: { 'android:name': '.MainApplication', 'android:allowBackup': 'false' } }] },
  };
  expect(keepSamplerOff(manifest).manifest.application[0].$).toEqual({
    'android:name': '.MainApplication',
    'android:allowBackup': 'false',
    'android:gwpAsanMode': 'never',
  });
});

it('fails loudly without an application to put it on', () => {
  expect(() => keepSamplerOff({ manifest: {} })).toThrow();
});

it('is in the build', () => {
  expect(app.expo.plugins).toContain('./plugins/with-steady-start');
});
