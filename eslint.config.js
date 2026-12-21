// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'dist-demo/*', '.expo/*', 'ui-design-prototype/*', 'design-handoff/*', 'designs/*', 'src/api/generated/*', 'src/components/ui/icons.generated.ts'],
  },
]);
