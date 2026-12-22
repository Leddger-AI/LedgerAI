import { test as base, expect } from '@playwright/test';
import fake from './fakeSupabase.cjs';
import ports from './ports.cjs';

const { USER_ID, TOKEN } = fake;
const SUPABASE = `http://127.0.0.1:${ports.SUPABASE_PORT}`;
export const API = `http://127.0.0.1:${ports.API_PORT}`;
export { USER_ID, expect };

export const auth = { Authorization: `Bearer ${TOKEN}` };

export const test = base.extend({
  // Replaces the Supabase tables and returns a reader for what is stored now.
  seed: async ({ request }, use) => {
    await use(tables => request.post(`${SUPABASE}/__reset`, { data: { tables } }));
  },
  supabaseState: async ({ request }, use) => {
    await use(async () => (await request.get(`${SUPABASE}/__state`)).json());
  },
  // A page that already holds a signed-in session, as after a real login.
  page: async ({ page }, use) => {
    await page.addInitScript(([id, token]) => {
      localStorage.setItem('sb-127-auth-token', JSON.stringify({
        access_token: token, refresh_token: 'e2e-refresh', token_type: 'bearer',
        expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400,
        user: { id, email: 'e2e@example.invalid', user_metadata: { full_name: 'E2E User' } },
      }));
    }, [USER_ID, TOKEN]);
    await use(page);
  },
});
