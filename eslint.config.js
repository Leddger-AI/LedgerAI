import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

const unusedVars = ['error', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }]

export default defineConfig([
  globalIgnores(['**/dist', 'e2e/.dist', 'backend_rs', 'test-results', 'playwright-report']),
  {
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
      'no-unused-vars': unusedVars,
      // Advice for the React Compiler, which this project does not use. Shown as
      // warnings so they can be worked through without blocking a merge.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
    },
  },
  {
    files: ['src/**/*.worker.js'],
    languageOptions: { globals: globals.worker },
  },
  {
    // Build and test tooling (ES modules).
    files: ['*.config.js', 'e2e/**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    // The API and its helpers are CommonJS and run in Node.
    files: ['server/**/*.js', '**/*.cjs'],
    extends: [js.configs.recommended],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
    rules: { 'no-unused-vars': unusedVars },
  },
  {
    files: ['server/tests/**/*.js'],
    languageOptions: { globals: globals.jest },
  },
])
