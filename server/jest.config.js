module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  testPathIgnorePatterns: ['node_modules'],
  // Dummy env so tests don't depend on a developer's local .env (CI-safe)
  setupFiles: ['<rootDir>/tests/setupEnv.js'],
  collectCoverage: false,
  verbose: true,
  forceExit: true,
  testTimeout: 30000,
  // Jest cannot run `import()` in a package as it is. The MongoDB driver has one, in
  // this file; untranslated, every connection in a test waits forever.
  transformIgnorePatterns: [
    'node_modules/(?!uuid/|mongodb/lib/runtime_adapters)',
  ],
  transform: {
    '^.+\\.js$': ['babel-jest', { presets: ['@babel/preset-env'] }],
  },
  moduleNameMapper: {
    '^uuid$': '<rootDir>/tests/__mocks__/uuid.js',
  },
};
