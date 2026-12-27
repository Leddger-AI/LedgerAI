import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'extension/dist', 'backend_rs', '**/node_modules', 'server/coverage', '.claude']),
  {
    // Frontend (React, runs in the browser)
    files: ['src/**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // `catch (_)` / unused `_args` are intentional
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none', varsIgnorePattern: '^_' }],
      // React Compiler advisories: worth fixing over time, but they flag
      // working patterns (fetch-on-mount, Date.now in render), so they warn
      // rather than fail CI.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/static-components': 'warn',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    // Backend (Node.js, CommonJS)
    files: ['server/**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none', varsIgnorePattern: '^_' }],
    },
  },
  {
    // Backend tests (Jest)
    files: ['server/tests/**/*.js', 'server/**/__mocks__/**/*.js'],
    languageOptions: {
      globals: { ...globals.node, ...globals.jest },
    },
  },
  {
    // The recorder: a browser extension
    files: ['extension/src/**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: { ...globals.browser, ...globals.webextensions, ...globals.audioWorklet } },
  },
  {
    files: ['extension/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // Build/config files at the repo root
    files: ['*.{js,mjs,cjs}'],
    languageOptions: { globals: globals.node },
  },
  {
    // Browser tests (page.evaluate callbacks run in the browser)
    files: ['e2e/**/*.{js,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
])
