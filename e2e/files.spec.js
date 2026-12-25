// Spreadsheets and form designs: nothing a person made may be lost.
import { readFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import { test, expect } from '@playwright/test';
import { signIn, watchProblems, API_URL, OTHER } from './helpers.js';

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

test('Download and Delete in Files work on the chosen file only', async ({ page, request }) => {
  const [a, b] = [unique('FileA'), unique('FileB')];
  await saveSheet(request, a, [[0, 0, 'Name'], [1, 0, 'Grace Hopper'], [1, 1, 42]]);
  await saveSheet(request, b, [[0, 0, 'Other']]);
  await signIn(page, OTHER);
  await page.goto('/dashboard/files');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: `Download ${a}` }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`${a}.xlsx`);
  const book = XLSX.read(readFileSync(await file.path()));
  expect(XLSX.utils.sheet_to_json(book.Sheets.People, { header: 1, blankrows: false })).toEqual([['Name'], ['Grace Hopper', 42]]);
  await page.getByRole('button', { name: `Delete ${a}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Delete/ }).click();
  await expect.poll(() => names(request)).not.toContain(a);
  expect(await names(request)).toContain(b);
});

test('Roster Studio: type, save, leave and come back without losing anything', async ({ page, request }) => {
  const problems = watchProblems(page);
  const name = unique('Typed');
  await signIn(page, OTHER);
  await page.goto('/dashboard/roster-studio');
  await expect(page.locator('.fortune-name-box')).toHaveText('A1');
  await page.locator('.fortune-cell-area').click({ position: { x: 20, y: 10 } });
  await page.keyboard.type('Email');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Not saved yet')).toBeVisible();

  // Another page and back: the sheet is still there.
  await page.getByRole('link', { name: 'Files', exact: true }).first().click();
  await page.getByRole('link', { name: 'Roster Studio', exact: true }).first().click();
  await expect(page.getByText('Not saved yet')).toBeVisible();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('not saved');
  await page.getByRole('button', { name: 'Go back' }).click();

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByLabel('File name').fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/fileId=/);
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Saved');
  const stored = async () => {
    const { spreadsheets } = await (await request.get(`${API_URL}/api/spreadsheets`, { headers })).json();
    const { spreadsheet } = await (await request.get(`${API_URL}/api/spreadsheets/${spreadsheets.find((s) => s.name === name)._id}`, { headers })).json();
    return JSON.stringify(spreadsheet.sheets);
  };
  expect(await stored()).toContain('Email');
  // A second change goes to the same file, and a name in use is refused.
  // Saving also takes the cell that is still being typed in.
  await page.locator('.fortune-cell-area').click({ position: { x: 20, y: 30 } });
  await page.keyboard.type('ada@example.com');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Saved');
  await expect.poll(stored).toContain('ada@example.com');
  // Opened again, the grid itself holds what was typed.
  await page.reload();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Saved');
  await expect(page.locator('.fortune-fx-input')).toHaveText('Email');
  expect(problems).toEqual([]);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect(page).toHaveURL(/roster-studio$/);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByLabel('File name').fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('already have a file');
});

test('a file saved by the older Roster Studio, with its cells in a table only, opens with its contents', async ({ page, request }) => {
  const cell = (v) => ({ v, m: v });
  const res = await request.post(`${API_URL}/api/spreadsheets`, {
    headers, data: { name: unique('Old'), sheets: [{ name: 'Sheet1', id: 's1', order: 0, status: 1, celldata: [], data: [[cell('Still here'), null], [null, cell('ada@example.com')]] }] },
  });
  await signIn(page, OTHER);
  await page.goto(`/dashboard/roster-studio?fileId=${(await res.json()).spreadsheet._id}`);
  await expect(page.locator('.fortune-fx-input')).toHaveText('Still here');
});

test('a 5,000-cell sheet can be saved and opened', async ({ page, request }) => {
  const name = unique('Big');
  const id = await saveSheet(request, name, Array.from({ length: 5000 }, (_, i) => [Math.floor(i / 10), i % 10, `value ${i}`]));
  await signIn(page, OTHER);
  await page.goto(`/dashboard/roster-studio?fileId=${id}`);
  await expect(page.getByRole('main').getByText(name)).toBeVisible();
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Saved');
});

for (const [locale, short] of [['en-US', '01/15/2027'], ['de-DE', '15.01.2027']]) test(`dates, percentages and numbers of an Excel file look the same in the sheet, in an email and in the download (${locale})`, async ({ browser }) => {
  const page = await browser.newPage({ locale });
  const problems = watchProblems(page);
  const name = unique('Dates');
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Name', 'Email', 'Interview', 'Start', 'Share', 'Hours', 'Code'],
    ['Ada', 'ada@example.com', { t: 'n', v: 46402.5, z: 'dd.mm.yyyy hh:mm' }, { t: 'n', v: 46402, z: 'm/d/yy' }, { t: 'n', v: 0.25, z: '0%' }, 12.5, '00123'],
  ]);
  XLSX.utils.book_append_sheet(book, sheet, 'People');
  const file = { name: `${name}.xlsx`, mimeType: 'application/octet-stream', buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) };
  await signIn(page, OTHER);
  await page.goto('/dashboard/roster-studio');
  await page.getByLabel('Excel or CSV file').setInputFiles(file);
  await expect(page.getByText('Not saved yet')).toBeVisible();

  // In Excel again they are real dates and numbers, and the empty rest of the grid is not in the file.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const back = XLSX.read(readFileSync(await (await download).path())).Sheets.People;
  expect(back['!ref']).toBe('A1:G2');
  expect(XLSX.utils.sheet_to_json(back, { header: 1 })[1]).toEqual(['Ada', 'ada@example.com', 46402.5, 46402, 0.25, 12.5, '00123']);
  const words = ['15.01.2027 12:00', short, '25%', '12.5', '00123']; // the short date is written the way the computer is set
  expect(XLSX.utils.sheet_to_json(back, { header: 1, raw: false })[1].slice(2)).toEqual(words);

  // What fills the places in an email, from the sheet and then straight from the file.
  await page.getByRole('button', { name: 'Email these people' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/file=[a-f0-9]{24}/);
  const step = (label) => page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name: label });
  await step('Message').click();
  await page.getByLabel('Subject').fill('{{interview}}, {{start}}, {{share}}, {{hours}}, {{code}}');
  await step('People').click();
  const filled = page.locator('.em-example strong');
  await expect(filled).toHaveText(words);
  await page.getByRole('button', { name: 'Choose another list' }).click();
  await expect(filled).toHaveCount(0);
  await page.getByLabel('File with people').setInputFiles(file);
  await expect(filled).toHaveText(words);
  expect(problems).toEqual([]);
  await page.close();
});
