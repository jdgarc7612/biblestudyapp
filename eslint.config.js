// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'server/*', 'data/bible/loaders.ts', 'scripts/*'],
  },
  {
    // eslint-config-expo 58 turned on the React Compiler's stricter hook rules as errors. They
    // flag patterns this app has used since before the upgrade (reading refs during render,
    // setting state at the start of an effect). The compiler skips optimizing those components
    // rather than breaking them, so these stay visible as warnings to clean up over time instead
    // of blocking every change.
    rules: {
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/static-components': 'warn',
      'react-hooks/globals': 'warn',
      'react-hooks/immutability': 'warn',
    },
  },
]);
