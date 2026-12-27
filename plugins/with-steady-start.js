// Keeps Android's own memory sampler (GWP-ASan) off for this app.
//
// From Android 14 on, the system switches it on by itself for a small share of
// starts, unless the app says otherwise. It notes who frees a piece of memory by
// walking the stack, and Hermes, the JavaScript engine, runs on a stack of its
// own: the walk goes past that stack's end and the app closes within its first
// seconds. The fault is in the sampler meeting Hermes, not in the app's memory.
//
// It is a tool for finding memory faults, not a lock: nothing the app keeps is
// less safe without it. Take this out once Hermes and the sampler get along.
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

function keepSamplerOff(manifest) {
  AndroidConfig.Manifest.getMainApplicationOrThrow(manifest).$['android:gwpAsanMode'] = 'never';
  return manifest;
}

module.exports = function withSteadyStart(config) {
  return withAndroidManifest(config, (mod) => {
    mod.modResults = keepSamplerOff(mod.modResults);
    return mod;
  });
};

module.exports.keepSamplerOff = keepSamplerOff;
