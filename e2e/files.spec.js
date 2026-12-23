// Spreadsheets and form designs: nothing a person made may be lost.
import { readFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import { test, expect } from '@playwright/test';
import { signIn, API_URL, OTHER } from './helpers.js';

const main = (page) => page.locator('main.dashboard-viewport');
const unique = (text) => `${text} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const headers = { Authorization: `Bearer x.${Buffer.from(JSON.stringify({ email: OTHER.email })).toString('base64url')}.x` };

async function saveSheet(request, name, cells) {
  const res = await request.post(`${API_URL}/api/spreadsheets`, {
    headers, data: { name, sheets: [{ name: 'People', id: 's1', order: 0, status: 1, celldata: cells.map(([r, c, v]) => ({ r, c, v: { v, m: String(v) } })) }] },
  });
  expect(res.ok(), await res.text()).toBe(true);
  return (await res.json()).spreadsheet._id;
}
const names = async (request) => (await (await request.get(`${API_URL}/api/spreadsheets`, { headers })).json()).spreadsheets.map((sheet) => sheet.name);

async function exportAndDelete(page, name) {
  await page.goto('/dashboard/roster-studio');
  await page.getByRole('button', { name: 'Load from Cloud' }).click();
  await page.getByText(name, { exact: true }).locator('xpath=../..').getByTitle('Export & Delete').click();
  await page.getByRole('button', { name: 'Export & Delete' }).last().click();
}

test('Export & Delete downloads the chosen file, then deletes only that file', async ({ page, request }) => {
  const [a, b] = [unique('FileA'), unique('FileB')];
  await saveSheet(request, a, [[0, 0, 'Name'], [1, 0, 'Grace Hopper'], [1, 1, 42]]);
  await saveSheet(request, b, [[0, 0, 'Other']]);
  await signIn(page, OTHER);
  const download = page.waitForEvent('download');
  await exportAndDelete(page, a);
  const file = await download;
  expect(file.suggestedFilename()).toBe(`${a}.xlsx`);
  const book = XLSX.read(readFileSync(await file.path()));
  expect(XLSX.utils.sheet_to_json(book.Sheets.People, { header: 1, blankrows: false })).toEqual([['Name'], ['Grace Hopper', 42]]);
  await expect(page.getByText(`Exported and deleted "${a}".`)).toBeVisible();
  const left = await names(request);
  expect([left.includes(a), left.includes(b)]).toEqual([false, true]);
});

test('Export & Delete keeps the file when it cannot be exported', async ({ page, request }) => {
  const name = unique('Precious');
  const id = await saveSheet(request, name, [[0, 0, 'data']]);
  await signIn(page, OTHER);
  await page.route(`${API_URL}/api/spreadsheets/${id}`, (route) => (
    route.request().method() === 'GET' ? route.fulfill({ status: 500, json: { error: 'Database unavailable' } }) : route.fallback()
  ));
  await exportAndDelete(page, name);
  await expect(page.getByText(/Not deleted: .* so it was kept/)).toBeVisible();
  expect(await names(request)).toContain(name);
});

test('a 5,000-cell sheet can be saved and opened', async ({ page, request }) => {
  const name = unique('Big');
  const id = await saveSheet(request, name, Array.from({ length: 5000 }, (_, i) => [Math.floor(i / 10), i % 10, `value ${i}`]));
  await signIn(page, OTHER);
  await page.goto(`/dashboard/roster-studio?fileId=${id}`);
  await expect(page.getByText(`Loaded "${name}" from cloud.`)).toBeVisible();
});

test('an Excel file can be imported for an email, and a broken one is explained', async ({ page }) => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet([
    { Email: 'ada@example.invalid', 'Start Date': 'Monday' }, { Email: 'not an address', 'Start Date': '' },
  ]), 'People');
  const file = (name, buffer) => ({ name, mimeType: 'application/octet-stream', buffer });
  await signIn(page, OTHER);
  await page.goto('/dashboard/templates/email-body');
  const upload = page.locator('input[type=file][accept*=xls]').first();
  await upload.setInputFiles(file('people.xlsx', XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })));
  await expect(page.getByText(/1 valid/).first()).toBeVisible();
  await upload.setInputFiles(file('broken.xlsx', Buffer.from('PK\u0003\u0004 not a workbook')));
  await expect(page.getByText(/Could not read "broken.xlsx"/)).toBeVisible();

  await page.goto('/dashboard/bulk-campaign');
  await main(page).locator('input[type=file]').first().setInputFiles(file('people.xlsx', XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })));
  await expect(page.getByText('Imported 2 rows from "people.xlsx".')).toBeVisible();
});

test('Preview Studio keeps every edit, and says when one is not saved', async ({ page, request }) => {
  const title = unique('Studio form');
  await signIn(page, OTHER);
  await page.goto('/dashboard/templates/student');
  await page.locator('#tb-form-title').fill(title);
  const created = page.waitForResponse((r) => /\/api\/drafts/.test(r.url()) && r.request().method() === 'POST');
  await page.getByRole('button', { name: /save/i }).first().click();
  expect((await created).ok()).toBe(true);
  const drafts = async () => (await (await request.get(`${API_URL}/api/drafts`, { headers })).json()).drafts;
  const id = (await drafts()).find((d) => d.title === title).draftId;
  const stored = async () => JSON.stringify((await drafts()).find((d) => d.draftId === id).config);

  await page.goto('/dashboard/templates/studio');
  await page.getByLabel('Saved draft').selectOption(id);
  const colour = page.getByPlaceholder('#37352f');
  // The first save is slow; the second edit is made while it is still running.
  let slow = true;
  await page.route(`${API_URL}/api/drafts/${id}`, async (route) => {
    if (route.request().method() === 'PATCH' && slow) { slow = false; await new Promise((r) => setTimeout(r, 1500)); }
    await route.fallback();
  });
  const first = page.waitForRequest((r) => r.url().endsWith(id) && r.method() === 'PATCH');
  await colour.fill('#111111');
  await first;
  await colour.fill('#123456');
  await expect.poll(stored).toContain('#123456');

  await page.route(`${API_URL}/api/drafts/${id}`, (route) => route.fulfill({ status: 500, json: { error: 'Database unavailable' } }));
  await colour.fill('#222222');
  await expect(page.getByText('Changes not saved: Database unavailable')).toBeVisible();
  await page.unroute(`${API_URL}/api/drafts/${id}`);
  await colour.fill('#333333');
  await expect.poll(stored).toContain('#333333');
  await expect(page.getByText('Changes not saved')).toHaveCount(0);
});
