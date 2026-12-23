// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Advice for the React Compiler, new with Expo 57's rules. The app doesn't use it, and these say nothing of a fault without it.
    // The two rules of hooks from before (rules-of-hooks, exhaustive-deps) stay as they were
    rules: Object.fromEntries(['set-state-in-effect', 'refs', 'immutability', 'purity', 'use-memo', 'globals', 'incompatible-library'].map((rule) => [`react-hooks/${rule}`, 'off'])),
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "JSXAttribute[name.name='android_ripple'], JSXIdentifier[name='TouchableNativeFeedback'], JSXAttribute[name.name=/^native(Background|Foreground)Android$/]",
          message:
            'React Native 0.81 cuts a view with a ripple off from its own background on Android: it never repaints, so it keeps its old colours when the theme changes (docs/DESIGN_NOTES.md). Give the control a pressed colour instead.',
        },
      ],
    },
  },
  {
    ignores: ['dist/*', 'dist-demo/*', '.expo/*', 'ui-design-prototype/*', 'design-handoff/*', 'designs/*', 'src/api/generated/*', 'src/components/ui/icons.generated.ts'],
  },
]);
