// Private applications: the recruiter's link and key, the candidate's form and
// resume, and what each of them can see. And candidates from a file.
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { API_URL, APPLICANT, IMPORTER, OTHER, RECRUITER, api, signIn, unreadable, watchProblems } from './helpers.js';

const HERE = '/dashboard/applications';
const main = (page) => page.locator('main');
const unique = (name) => `${name} ${Date.now().toString(36)}`;
const pdf = (text) => Buffer.from(`%PDF-1.4\n% ${text}\n%%EOF\n`);
const fits = (page) => expect.poll(() => page.evaluate(() => {
  const inside = document.querySelector('main');
  return Math.max(document.documentElement.scrollWidth - window.innerWidth, inside.scrollWidth - inside.clientWidth);
}), { message: 'no sideways scroll' }).toBeLessThanOrEqual(1);
const steady = (page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));

/** Makes a link on the page, saves its key, and returns { code, keyFile }. */
async function makeLink(page, title, { off = [], on = [], message } = {}) {
  await page.goto(`${HERE}?link=new`);
  await page.getByLabel('What do people apply for?').fill(title);
  if (message) await page.getByLabel('Message to candidates').fill(message);
  for (const name of [...off, ...on]) await main(page).getByRole('switch', { name }).click();
  await page.getByRole('button', { name: 'Create link' }).click();
  await expect(page.getByRole('heading', { name: 'Save your key first' })).toBeVisible();
  const code = new URL(page.url()).searchParams.get('link');
  // No link to share before the key is safe.
  await expect(page.getByRole('button', { name: 'Copy link' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'The file is saved' })).toBeDisabled();
  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download key file' }).click();
  const keyFile = await (await saving).path();
  await page.getByRole('button', { name: 'The file is saved' }).click();
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
  return { code, keyFile };
}
const newPage = async (browser, user) => {
  const page = await (await browser.newContext()).newPage();
  if (user) await signIn(page, user);
  return page;
};
const fillIn = async (page, name, more = {}) => {
  await page.getByLabel(/^Your name/).fill(name);
  for (const [label, text] of Object.entries(more)) await page.getByLabel(label).fill(text);
};
const send = (page) => page.getByRole('button', { name: 'Send application' }).click();

test('an encrypted application with a resume reaches the recruiter, and only their key opens it', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const [title, name, idea, secret] = ['Summer internship', 'Asha Rao', 'Solar tracker', 'Resume of Asha'].map(unique);
  const problems = watchProblems(page);
  await signIn(page, RECRUITER);
  const { code, keyFile } = await makeLink(page, title, { message: 'We read every application.\nReply by May.' });

  // The candidate opens the link without an account, sees what is asked, signs in, and is back.
  const candidate = await newPage(browser);
  await candidate.goto(`/apply/${code}`);
  await expect(candidate.getByRole('heading', { name: `Apply: ${title}` })).toBeVisible();
  await expect(candidate.getByText('Reply by May.')).toBeVisible();
  await expect(candidate.getByText('Your resume (PDF, at most 2 MB)')).toBeVisible();
  expect(await unreadable(candidate)).toEqual([]);
  await candidate.getByRole('button', { name: 'Sign in to apply' }).click();
  await candidate.getByLabel('Email').fill(APPLICANT.email);
  await candidate.getByLabel('Password', { exact: true }).fill(APPLICANT.password);
  await candidate.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(candidate).toHaveURL(new RegExp(`/apply/${code}$`));
  await expect(candidate.getByLabel(/^Email address/)).toHaveValue(APPLICANT.email);

  await fillIn(candidate, name, { 'Your project idea': idea, 'How would you build it?': 'Build, measure, repeat', 'Your experience': '2 years' });
  const resume = candidate.getByLabel('Your resume');
  await resume.setInputFiles({ name: 'photo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('GIF89a not a pdf') });
  await expect(candidate.getByRole('alert')).toContainText('This file is not a PDF');
  await resume.setInputFiles({ name: 'long.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([pdf('x'), Buffer.alloc(2 * 1024 * 1024)]) });
  await expect(candidate.getByRole('alert')).toContainText('must be 2 MB or smaller');
  await send(candidate);
  await expect(candidate.getByRole('alert').first()).toContainText('One answer needs another look');
  expect(await unreadable(candidate)).toEqual([]);
  const file = Buffer.concat([pdf(secret), Buffer.alloc(1024 * 1024, 'resume ')]);
  await resume.setInputFiles({ name: 'asha-rao.pdf', mimeType: 'application/pdf', buffer: file });
  await expect(candidate.getByText('asha-rao.pdf, 1.0 MB')).toBeVisible();

  const sent = candidate.waitForRequest((r) => r.url().endsWith('/submissions') && r.method() === 'POST');
  await send(candidate);
  const body = (await sent).postData();
  for (const plain of [idea, name, 'asha-rao', APPLICANT.email, Buffer.from(secret).toString('base64').slice(4, 20), pdf(secret).toString('base64').slice(0, 24)]) {
    expect(body, 'nothing readable leaves the browser').not.toContain(plain);
  }
  await expect(candidate.getByRole('heading', { name: 'Your application was sent' })).toBeVisible();

  // What the server gives back is not a PDF.
  const { submissions } = await api(page, '/recruiter/submissions', undefined, 'get');
  const mine = submissions.find((s) => s.code === code);
  expect(mine.resume).toEqual({ size: file.length });
  const stored = await api(page, `/recruiter/submissions/${mine.id}/resume`, undefined, 'get');
  expect(Buffer.from(stored.ciphertext, 'base64').includes('%PDF-')).toBe(false);

  await page.goto(`${HERE}?for=${code}`);
  await expect(main(page).getByRole('row')).toHaveCount(2);
  await main(page).getByRole('link', { name }).click();
  const panel = page.getByRole('dialog', { name });
  await expect(panel).toContainText(idea);
  await expect(panel).toContainText('asha-rao.pdf, 1.0 MB');
  await expect(panel.getByRole('link', { name: APPLICANT.email })).toHaveAttribute('href', `mailto:${APPLICANT.email}`);
  const saving = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'Save resume' }).click();
  const saved = await saving;
  expect(saved.suggestedFilename()).toMatch(/^resume-asha-rao-.*\.pdf$/);
  expect((await readFile(await saved.path())).equals(file)).toBe(true);
  await steady(page);
  expect(await unreadable(page)).toEqual([]);

  // On another computer it is locked, until the key file is loaded.
  const elsewhere = await newPage(browser, RECRUITER);
  await elsewhere.goto(`${HERE}?for=${code}`);
  await expect(main(elsewhere).getByRole('link', { name: 'Locked' })).toBeVisible();
  await expect(elsewhere.locator('body')).not.toContainText(name);
  await elsewhere.getByLabel('Key file').setInputFiles({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(elsewhere.getByText('This is not a LedgerAI key file.')).toBeVisible();
  await elsewhere.getByLabel('Key file').setInputFiles(keyFile);
  await expect(main(elsewhere).getByRole('link', { name })).toBeVisible();
  expect(problems).toEqual([]);
});

test('each switch changes what the candidate sees, also on a link that is already shared', async ({ page, browser }) => {
  const SWITCHES = [['Project idea', ['Your project idea', 'How would you build it?']], ['Experience', ['Your experience']], ['Resume', ['Your resume']], ['GitHub profile', ['GitHub profile']], ['LinkedIn profile', ['LinkedIn profile']], ['Portfolio', ['Portfolio']]];
  await signIn(page, RECRUITER);
  const { code } = await makeLink(page, unique('Switches'), { off: ['Project idea', 'Experience', 'Resume'] });
  const candidate = await newPage(browser, APPLICANT);
  await candidate.goto(`/apply/${code}`);
  await expect(candidate.getByLabel(/^Your name/)).toBeVisible();
  const asked = () => candidate.locator('form .form-label').allInnerTexts().then((all) => all.map((t) => t.replace(' *', '')));
  const preview = () => page.locator('.app-preview form .form-label').allInnerTexts().then((all) => all.map((t) => t.replace(' *', '')));
  expect(await asked()).toEqual(['Your name', 'Email address']);
  const seen = ['Your name', 'Email address'];
  for (const [name, questions] of SWITCHES) {
    await main(page).getByRole('switch', { name, exact: true }).click();
    seen.push(...questions);
    expect(await preview()).toEqual(seen);
  }
  await main(page).getByRole('switch', { name: 'Work that is not public' }).click();
  await page.getByLabel('Message to candidates').fill('Now with a message.');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Saved. The link shows it at once.')).toBeVisible();
  await candidate.reload();
  await expect(candidate.getByText('Now with a message.')).toBeVisible();
  expect((await asked()).sort()).toEqual([...seen, 'Work that is not public'].sort());
  // Without GitHub there is nothing to add to it.
  await main(page).getByRole('switch', { name: 'GitHub profile' }).click();
  await expect(main(page).getByRole('switch', { name: 'Work that is not public' })).toHaveCount(0);
  for (const one of [page, candidate]) { await one.setViewportSize({ width: 360, height: 740 }); await fits(one); expect(await unreadable(one)).toEqual([]); }
});

test('a candidate can change and take back an application; a closed link takes none', async ({ page, browser }) => {
  await signIn(page, RECRUITER);
  const title = unique('Changes');
  const { code } = await makeLink(page, title, { off: ['Resume', 'Project idea'], on: ['GitHub profile'] });
  const [first, second] = ['Noor', 'Noor Haddad'].map(unique);
  const candidate = await newPage(browser, OTHER);
  await candidate.goto(`/apply/${code}`);
  await fillIn(candidate, first, { 'Your experience': 'None yet', 'GitHub profile': 'github.com/octocat' });
  await candidate.reload();
  await expect(candidate.getByLabel(/^Your name/), 'typed answers survive a reload').toHaveValue(first);
  await send(candidate);
  await candidate.getByRole('button', { name: 'Change it and send again' }).click();
  await fillIn(candidate, second);
  await send(candidate);
  await expect(candidate.getByRole('heading', { name: 'Your application was sent' })).toBeVisible();

  await page.goto(`${HERE}?for=${code}`);
  await expect(main(page).getByRole('row')).toHaveCount(2);
  await main(page).getByRole('link', { name: second }).click();
  const panel = page.getByRole('dialog', { name: second });
  await expect(panel.getByRole('link', { name: 'https://github.com/octocat' })).toBeVisible();
  // GitHub is only asked when the recruiter wants it.
  await page.route('https://api.github.com/**', (r) => r.fulfill({ json: [{ id: 1, name: 'hello-world', language: 'Go', pushed_at: '2026-12-01T00:00:00Z' }, { id: 2, name: 'copy', fork: true }] }));
  const asked = page.waitForRequest(/api\.github\.com\/users\/octocat\/repos/);
  await panel.getByRole('button', { name: 'Look up octocat' }).click();
  await asked;
  await expect(panel).toContainText('1 project of their own. Mostly Go (1).');
  await panel.getByRole('button', { name: 'Add to Sourcing' }).click();
  await panel.getByRole('link', { name: 'Open there' }).click();
  await expect(page.getByRole('dialog', { name: second })).toContainText(`From a private application: ${title}`);

  await candidate.goto(`/apply/${code}`);
  await expect(candidate.getByText(/You applied .*Sending again replaces that application\./)).toBeVisible();
  await candidate.getByRole('button', { name: 'Take my application back' }).click();
  await candidate.getByRole('dialog').getByRole('button', { name: 'Take it back' }).click();
  await expect(candidate.getByText('Sending again replaces')).toHaveCount(0);
  await page.goto(`${HERE}?link=${code}`);
  await main(page).getByRole('switch', { name: 'Takes applications' }).click();
  await expect(main(page).getByText('The link says that it is closed.')).toBeVisible();
  await fillIn(candidate, first, { 'Your experience': 'None yet' });
  await send(candidate);
  await expect(candidate.getByRole('alert')).toContainText('takes no more answers');
  await expect(candidate.getByLabel(/^Your name/)).toHaveValue(first);
  await candidate.reload();
  await expect(candidate.getByRole('heading', { name: 'This application is closed' })).toBeVisible();

  await page.getByRole('button', { name: 'Delete this link' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete link' }).click();
  await expect(page.getByRole('tab', { name: /^Links/ })).toHaveAttribute('aria-selected', 'true');
  await expect(main(page)).not.toContainText(title);
  expect(await page.evaluate((c) => localStorage.getItem('ledgerai_recruiter_keys').includes(c), code)).toBe(false);
  await candidate.reload();
  await expect(candidate.getByRole('heading', { name: 'This link does not work' })).toBeVisible();
});

test('a code can be typed, an email starts with the link, and old addresses still lead somewhere', async ({ page, browser }) => {
  await signIn(page, RECRUITER);
  const title = unique('Design <lead>');
  const { code } = await makeLink(page, title);
  await page.getByRole('button', { name: 'Write an email' }).click();
  await expect(page).toHaveURL(/\/dashboard\/email\?draft=/);
  await expect(page.getByLabel('Subject')).toHaveValue(`Your application: ${title}`);
  await expect(page.getByRole('textbox', { name: 'Message' })).toContainText(`/apply/${code}`);
  await expect(page.getByRole('textbox', { name: 'Message' })).toContainText(title);

  const candidate = await newPage(browser, APPLICANT);
  await candidate.goto('/candidate-flow');
  await expect(candidate).toHaveURL(/\/apply$/);
  await candidate.getByLabel('Code').fill('hello');
  await candidate.getByRole('button', { name: 'Continue' }).click();
  await expect(candidate.getByRole('alert')).toContainText('Codes look like REC-');
  await candidate.getByLabel('Code').fill('REC-AAAAAAAAAA');
  await candidate.getByRole('button', { name: 'Continue' }).click();
  await expect(candidate.getByRole('heading', { name: 'This link does not work' })).toBeVisible();
  await candidate.getByRole('link', { name: 'Enter a code' }).click();
  await candidate.getByLabel('Code').fill(` ${code.toLowerCase()} `);
  await candidate.getByRole('button', { name: 'Continue' }).click();
  await expect(candidate.getByRole('heading', { name: `Apply: ${title}` })).toBeVisible();

  for (const [from, to] of [['/recruiter', HERE], ['/recruiter-flow', HERE], ['/analytics', '/dashboard/analysis']]) {
    await page.goto(from);
    await expect(page).toHaveURL(new RegExp(`${to}$`));
  }
});

test('applications of the earlier form can still be read, and hostile content stays text', async ({ page, browser }) => {
  await signIn(page, RECRUITER);
  const { code } = await makeLink(page, unique('Earlier'), { off: ['Resume'] });
  const candidate = await newPage(browser, OTHER);
  const deliver = async (answers) => {
    await candidate.goto(`/apply/${code}`);
    const sealed = await candidate.evaluate(async ([url, data]) => {
      const { publicKey } = await (await fetch(url)).json();
      const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
      const rsa = await crypto.subtle.importKey('jwk', publicKey, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
      const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      return {
        iv: b64(iv), wrappedKey: b64(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, rsa, await crypto.subtle.exportKey('raw', aes))),
        ciphertext: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(JSON.stringify(data)))),
      };
    }, [`${API_URL}/api/recruiter/codes/${code}`, answers]);
    await api(candidate, `/recruiter/codes/${code}/submissions`, sealed);
  };
  await deliver({ idea: 'Offline ledger', workingProcedure: 'Slowly', experience: 2, score: null, scoreNote: 'pending-evaluation', githubUsername: 'octocat', linkedinUsername: 'octo', portfolioUrl: '', manualAvatar: 'https://tracker.example/x.png' });
  await page.goto(`${HERE}?for=${code}`);
  await main(page).getByRole('link', { name: 'Name not given' }).click();
  const panel = page.getByRole('dialog');
  await expect(panel).toContainText('Offline ledger');
  await expect(panel.getByRole('link', { name: 'https://www.linkedin.com/in/octo' })).toBeVisible();
  await expect(panel).not.toContainText(/pending|score/i);
  await expect(panel.getByRole('img'), 'no picture from another site').toHaveCount(0);

  await deliver({ name: '<img src=x onerror=alert(1)>', email: ['no'], idea: { toString: 1 }, portfolioUrl: 'javascript:alert(1)' });
  await page.goto(`${HERE}?for=${code}`);
  await main(page).getByRole('link', { name: '<img src=x' }).click();
  await expect(panel).toContainText('javascript:alert(1)');
  await expect(panel.getByRole('link', { name: 'javascript' })).toHaveCount(0);
  await expect(panel.getByRole('img')).toHaveCount(0);
});

test('candidates from a file count in Recruiting analysis', async ({ page }) => {
  const problems = watchProblems(page);
  await signIn(page, IMPORTER);
  await page.goto('/dashboard/analysis');
  const csv = 'First name,Last name,E-mail,Status,Idea,Score\nAda,Lovelace,ada@example.com,Interview,Engine,9\nLin,Chen,LIN@example.com,Hired,,8\nLin,Again,lin@example.com,New,,\nNo,Address,not-an-address,New,,\nNoor,Haddad,noor@example.com,Maybe later,,\n';
  await page.getByLabel('File with candidates').setInputFiles({ name: 'people.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  const dialog = page.getByRole('dialog', { name: 'Add candidates' });
  await expect(dialog).toContainText('Ada Lovelace');
  await expect(dialog).toContainText('2 rows are left out');
  await expect(dialog).toContainText('One status is not known here');
  await steady(page);
  expect(await unreadable(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Add 3 candidates' }).click();
  await expect(page.getByText('3 candidates added.')).toBeVisible();
  await expect(main(page)).toContainText('1 of 3 candidates were hired (33%)');
  await expect(main(page), 'a hire from a file took no known time').toContainText('Hired before they were added');

  await page.goto('/dashboard/sourcing');
  await page.getByLabel('File with candidates').setInputFiles({ name: 'people.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await dialog.getByRole('button', { name: 'Add 3 candidates' }).click();
  await expect(page.getByText('Nobody was added. 3 candidates were already there.')).toBeVisible();
  await main(page).getByRole('link', { name: 'Ada Lovelace' }).click();
  const panel = page.getByRole('dialog', { name: 'Ada Lovelace' });
  await expect(panel.getByLabel('Status')).toHaveValue('interview');
  await expect(panel).toContainText('Idea: Engine');
  await expect(panel).toContainText('Score: 9');
  expect(problems).toEqual([]);
});
