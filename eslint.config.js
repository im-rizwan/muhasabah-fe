// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'ui-design-prototype/*', 'designs/*', 'src/api/generated/*', 'src/components/ui/icons.generated.ts'],
  },
]);
