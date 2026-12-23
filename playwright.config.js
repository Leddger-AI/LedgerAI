import { defineConfig, devices } from '@playwright/test';
import { WEB_PORT } from './e2e/ports.mjs';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 3,
  retries: 0,
  timeout: 45_000,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    actionTimeout: 8_000,
    navigationTimeout: 15_000,
    trace: process.env.CI ? 'retain-on-failure' : 'off',
  },
  webServer: {
    command: 'node e2e/stack.mjs',
    url: `http://127.0.0.1:${WEB_PORT}`,
    timeout: 120_000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
});
