import { defineConfig } from '@playwright/test';
import ports from './e2e/ports.cjs';

const { SUPABASE_PORT, API_PORT, WEB_PORT } = ports;

export default defineConfig({
  testDir: 'e2e',
  workers: 3,
  timeout: 20_000,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    actionTimeout: 5_000,
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    contextOptions: { reducedMotion: 'reduce' }, // skips the intro video
    screenshot: 'only-on-failure',
    // No internet, so results do not depend on it. Not done with page.route(),
    // because that also answers CORS preflights and would hide a CORS mistake.
    launchOptions: { args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'] },
  },
  webServer: [
    {
      command: 'node e2e/stack.cjs',
      url: `http://127.0.0.1:${API_PORT}/api/email/worker-health`,
      timeout: 120_000,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
    },
    {
      command: `npx vite build --outDir e2e/.dist --logLevel error && npx vite preview --outDir e2e/.dist --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      timeout: 120_000,
      env: {
        VITE_SUPABASE_URL: `http://127.0.0.1:${SUPABASE_PORT}`,
        VITE_SUPABASE_ANON_KEY: 'e2e-anon',
        VITE_API_URL: `http://127.0.0.1:${API_PORT}`,
      },
    },
  ],
});
