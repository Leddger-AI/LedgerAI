import { test as base, expect } from '@playwright/test';
import fake from './fakeSupabase.cjs';
import ports from './ports.cjs';

const { USER_ID, TOKEN, LAYOUT_USER_ID, LAYOUT_TOKEN } = fake;
const SUPABASE = `http://127.0.0.1:${ports.SUPABASE_PORT}`;
export const API = `http://127.0.0.1:${ports.API_PORT}`;
export { USER_ID, LAYOUT_USER_ID, LAYOUT_TOKEN, expect };

export const auth = { Authorization: `Bearer ${TOKEN}` };

export const resetUser = (request, userId, tables) => request.post(`${SUPABASE}/__reset`, { data: { userId, tables } });

// Signs a page in with a stored session, as after a real login.
export const signIn = (page, id, token) => page.addInitScript(([userId, accessToken]) => {
  localStorage.setItem('sb-127-auth-token', JSON.stringify({
    access_token: accessToken, refresh_token: 'e2e-refresh', token_type: 'bearer',
    expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400,
    user: { id: userId, email: 'e2e@example.invalid', user_metadata: { full_name: 'E2E User' } },
  }));
}, [id, token]);

export const test = base.extend({
  // Replaces the Supabase tables and returns a reader for what is stored now.
  seed: async ({ request }, use) => {
    await use(tables => resetUser(request, USER_ID, tables));
  },
  supabaseState: async ({ request }, use) => {
    await use(async () => (await request.get(`${SUPABASE}/__state`)).json());
  },
  page: async ({ page }, use) => {
    await signIn(page, USER_ID, TOKEN);
    await use(page);
  },
});
