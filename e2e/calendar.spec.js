// Google Calendar and sign-in connections, as a person uses them. Google is a
// stand-in; the permission page, tokens and sync tokens behave like the real one.
import { test, expect } from '@playwright/test';
import { signIn, OTHER, watchProblems } from './helpers.js';
import { GOOGLE_PORT } from './ports.mjs';

const main = (page) => page.locator('main.dashboard-viewport');

test('a connected calendar brings meetings in, counts their hours, and can be disconnected', async ({ page, request }) => {
  test.setTimeout(60_000);
  const problems = watchProblems(page);
  const google = (data) => request.post(`http://127.0.0.1:${GOOGLE_PORT}/__set`, { data });
  // Earlier today, and in this month whatever the time of day.
  const start = new Date(new Date().setHours(0, 0, 0, 0));
  const event = (id, summary, hours) => ({
    id, summary, status: 'confirmed', start: { dateTime: start.toISOString() }, end: { dateTime: new Date(+start + hours * 3_600_000).toISOString() },
    attendees: ['other@e2e.test', 'ada@example.invalid', 'grace@example.invalid'].map((email) => ({ email, responseStatus: 'accepted' })),
  });
  await google({ reset: 'calendar', events: [event('a', 'Homepage kickoff', 2), event('b', 'Night handover', 1)] });

  await signIn(page, OTHER);
  await page.goto('/dashboard/calendar');
  await main(page).getByRole('button', { name: 'Connect Google Calendar' }).click();
  await expect(page.getByText('Google Calendar connected. 2 meetings imported.')).toBeVisible();
  await expect(page.getByText('calendar@example.invalid')).toBeVisible();
  expect(page.url(), 'the grant is not left in the address').not.toContain('calendar_');

  await page.goto('/dashboard/calendar');
  await expect(main(page).getByText('Homepage kickoff').first()).toBeVisible();
  await expect(main(page)).toContainText('9 h of meetings'); // (2 + 1) hours x 3 people

  await google({ events: [{ id: 'b', status: 'cancelled', start: {}, end: {} }] });
  await main(page).getByRole('button', { name: 'Update now' }).click();
  await expect(page.getByText('Calendar updated: 1 removed.')).toBeVisible();
  await expect(main(page).getByText('Night handover')).toHaveCount(0);

  // Cancelling the last one empties the page without a reload.
  await google({ events: [{ id: 'a', status: 'cancelled', start: {}, end: {} }] });
  await main(page).getByRole('button', { name: 'Update now' }).click();
  await expect(main(page).getByText('Homepage kickoff')).toHaveCount(0);

  await page.goto('/dashboard/settings/integrations');
  await main(page).getByRole('button', { name: 'Disconnect', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByText('Google Calendar disconnected.')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Connect Google Calendar' })).toBeVisible();
  await expect(main(page).getByText('Not connected').first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('another sign-in is added to this account, and the only one cannot be removed', async ({ page }) => {
  await signIn(page, OTHER);
  const identity = (provider) => ({ id: provider, identity_id: `id-${provider}`, user_id: 'u', provider, identity_data: { email: 'other@e2e.test' } });
  let identities = [identity('google')];
  await page.route('**/auth/v1/user', (route) => route.fulfill({ json: { id: 'u', email: OTHER.email, aud: 'authenticated', user_metadata: {}, app_metadata: {}, identities } }));
  await page.route('**/auth/v1/user/identities/**', (route) => {
    if (route.request().method() !== 'DELETE') return route.fulfill({ status: 404, json: { code: 404, error_code: 'manual_linking_disabled', msg: 'Manual linking is disabled' } });
    identities = identities.filter((one) => !route.request().url().endsWith(one.identity_id));
    return route.fulfill({ json: {} });
  });
  const button = (name) => main(page).getByRole('button', { name });

  await page.goto('/dashboard/settings/security');
  await expect(button('Remove Google')).toBeDisabled();
  await expect(main(page)).toContainText('Your only way to sign in, so it stays');
  await button('Add GitHub').click();
  await expect(page.getByText('Adding GitHub is turned off on this site.')).toBeVisible();

  identities = [identity('google'), identity('github')];
  await page.reload();
  await button('Remove GitHub').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(button('Add GitHub')).toBeVisible();
  await expect(button('Remove Google')).toBeDisabled();
  expect(identities.map((one) => one.provider)).toEqual(['google']);
});
