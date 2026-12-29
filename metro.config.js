const { getDefaultConfig } = require('expo/metro-config');

/**
 * Metro builds in every `EXPO_PUBLIC_*` value and keeps the result, but its
 * cache doesn't know them. So an app built for another server after one for the
 * live server still talked to the live one. With the values in the cache's
 * name, another value never meets what was built with this one.
 */
const config = getDefaultConfig(__dirname);
const values = Object.entries(process.env)
  .filter(([name]) => name.startsWith('EXPO_PUBLIC_'))
  .sort(([a], [b]) => (a < b ? -1 : 1));
config.cacheVersion = `${config.cacheVersion ?? ''} ${JSON.stringify(values)}`;

module.exports = config;
