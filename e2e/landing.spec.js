// The front page: there before any script, true, light, and never in the way of somebody who is signed in.
import { test, expect } from '@playwright/test';
import { signIn, unreadable, watchProblems, API_URL, OTHER } from './helpers.js';
import { GRAINS, HALF, R, createSand, width } from '../src/landing/sand.js';

// The logo plays first, once per visit; its own tests are at the end.
test.beforeEach(({ context }) => context.addInitScript(() => sessionStorage.setItem('intro', 'seen')));

const HEADLINE = 'One ledger for your team’s time and hiring.';
const TITLES = [HEADLINE, 'A one-hour meeting with six people takes six hours.', 'It suggests the project. You decide.', 'From first form to hired.',
  'One message, made personal.', 'Hear the bell before the hours run out.', 'Private applications. Not even we can read them.', 'Built by us.', 'Start with this week’s meetings.'];
const titles = (page) => page.locator('h1, h2').allTextContents();

/** Notes in the page itself whether the front page was ever visible. */
const watchFrontPage = (page) => page.addInitScript(() => {
  window.sawFrontPage = false;
  const look = () => {
    const h1 = document.querySelector('.landing h1');
    if (h1 && getComputedStyle(h1).visibility === 'visible') window.sawFrontPage = true;
    requestAnimationFrame(look);
  };
  look();
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });
  test('every title and a picture of the notebook are there', async ({ page }) => {
    await page.goto('/');
    expect(await titles(page)).toEqual(TITLES);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByRole('img', { name: /^A black notebook/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Start free' }).first()).toHaveAttribute('href', '/login?new');
  });
});

test('the app takes over the page that is there instead of drawing it again', async ({ page }) => {
  const problems = watchProblems(page);
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.querySelector('h1').firstChild.fromBuild = true; }));
  const awake = page.waitForResponse(`${API_URL}/api/awake`); // sent by the app, so it runs
  await page.goto('/');
  expect((await awake).status()).toBe(204);
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate(() => document.querySelector('h1').firstChild.fromBuild)).toBe(true);
  expect(await titles(page)).toEqual(TITLES);
  expect(problems).toEqual([]);
});

test('somebody who is signed in goes to the dashboard and never sees the front page', async ({ page }) => {
  await signIn(page, OTHER);
  await watchFrontPage(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('main.dashboard-viewport')).toBeVisible();
  expect(await page.evaluate(() => window.sawFrontPage)).toBe(false);
});

test('it shows again when the session has ended, and after signing out', async ({ page }) => {
  await signIn(page, OTHER);
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'));
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), expires_at: 1, refresh_token: 'gone' }));
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: HEADLINE })).toBeVisible({ timeout: 3_000 }); // before the page gives up waiting by itself

  await signIn(page, OTHER);
  await page.goto('/');
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto('/dashboard/settings/security');
  await page.getByRole('button', { name: 'Sign out', exact: true }).last().click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByRole('heading', { name: HEADLINE })).toBeVisible({ timeout: 3_000 });
});

test('its buttons lead to pages that work', async ({ page }) => {
  for (const [link, title] of [['Start free', 'Create an account'], ['Sign in', 'Sign in'], ['Privacy', 'Privacy policy'], ['Terms', /Terms/], ['Apply with a code', /./]]) {
    await page.goto('/');
    await page.getByRole('link', { name: link, exact: true }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.locator('.landing')).toHaveCount(0);
  }
});

test('old addresses still lead somewhere', async ({ page }) => {
  await page.goto('/welcome');
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByRole('heading', { name: HEADLINE })).toBeVisible();
  await page.goto('/security');
  await expect(page.getByRole('heading', { name: /^Private applications/ })).toBeInViewport();
});

/** Scrolls slowly enough for the page to follow, like a person. */
const scrollTo = (page, windows) => page.evaluate((y) => window.scrollTo(0, y * window.innerHeight), windows);

test('the letters fly into the logo, one after the other, and are kept there', async ({ page }) => {
  await page.goto('/');
  await page.locator('.landing-desk').scrollIntoViewIfNeeded();
  const desk = page.locator('.landing-desk');
  await expect(desk).toHaveAttribute('data-step', '5', { timeout: 15_000 });
  await expect(page.getByText('Sent, and kept in one place.')).toHaveCSS('opacity', '1');
  const off = await page.evaluate(() => {
    const middle = (el) => { const b = el.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const [x, y] = middle(document.querySelector('.landing-home img'));
    return [...document.querySelectorAll('.landing-plane')].map((plane) => { const [a, b] = middle(plane); return Math.hypot(a - x, b - y); });
  });
  expect(off).toHaveLength(3);
  for (const distance of off) expect(distance).toBeLessThan(6);
});

test('a private message is locked with the real encryption, we cannot read it, and the recruiter can', async ({ page }) => {
  const sent = [];
  await page.goto('/');
  page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
  const box = page.getByLabel('Your message');
  await box.scrollIntoViewIfNeeded();
  const letter = page.locator('.landing-secret p');
  const step = (name) => page.getByRole('button', { name });
  await expect(step('We open it')).toBeEnabled();
  await box.fill('Hello from Ada');
  await expect(letter).toHaveText('Hello from Ada');
  await step('We open it').click();
  await expect(letter).toHaveText(/^[A-Za-z0-9+/]{40,100}=*$/); // as long as the message is
  await expect(async () => expect(atob(await letter.innerText())).not.toContain('Hello')).toPass(); // once all signs have changed
  await expect(page.getByText('We opened it. We still can’t read it.')).toBeVisible();
  await step('The recruiter opens it').click();
  await expect(letter).toHaveText('Hello from Ada');
  expect(sent).toEqual([]);
});

test('the screens of the tablet slide past while scrolling, and what is on them works', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const top = await page.locator('.landing-demo').evaluate((el) => el.offsetTop / window.innerHeight);
  await scrollTo(page, top + 0.2);
  await page.getByRole('slider', { name: /People in the meeting/ }).fill('10');
  await expect(page.locator('.landing-rows tfoot td')).toHaveText('19 h'); // 3 + 6 + 10
  await expect(page.locator('.landing-pane-right').nth(2)).not.toBeInViewport();

  await scrollTo(page, top + 1.6);
  await expect(page.locator('.landing-pane-right').nth(0)).not.toBeInViewport(); // slid away
  await expect(page.locator('.landing-cover [data-on]')).toHaveText('Projects');
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect(page.locator('.landing-projects li').first()).toHaveText('Shop27 h');

  await scrollTo(page, top + 2.9);
  await page.getByRole('button', { name: 'Hired', exact: true }).click();
  await expect(page.locator('.landing-hired')).toBeVisible();

  // With the keyboard: going back to the slider brings its screen back.
  await page.getByRole('slider').focus();
  await expect(page.locator('.landing-pane-right').nth(0)).toBeInViewport();
  await expect(page.getByRole('slider')).toBeInViewport();
});

test('on a phone the tablet shows one part of the screen at a time', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/');
  const pages = page.locator('.landing-demo .landing-pane');
  const titles = ['Weekly planning', 'Thursday', 'Waiting for a project', 'Projects', 'Product designer', 'New'];
  await expect(pages).toHaveCount(titles.length);
  const room = await page.locator('.landing-demo').evaluate((el) => ({ top: el.offsetTop, way: el.offsetHeight - window.innerHeight }));
  for (const [i, title] of titles.entries()) {
    await page.evaluate((y) => window.scrollTo(0, y), room.top + (room.way * (i * 0.95 + 0.25)) / 5.3);
    // The page in the middle of the screen is this one, as wide as the tablet on it.
    await expect.poll(() => page.evaluate(() => document.elementsFromPoint(180, 420).find((el) => el.matches('.landing-pane'))?.textContent.trim() || '')).toMatch(new RegExp(`^${title}`));
    expect((await pages.nth(i).boundingBox()).width).toBeGreaterThan(330);
  }
  // With the keyboard: the slider is on the first page.
  await page.getByRole('slider').focus();
  await expect(pages.first()).toBeInViewport();
  await page.getByRole('slider').fill('10');
  await expect(page.locator('.landing-alone')).toHaveText('1 h × 10 = 10 h');
  await page.getByRole('button', { name: 'Accept' }).focus();
  await expect(pages.nth(0)).not.toBeInViewport();
  await page.getByRole('button', { name: 'Hired', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.landing-hired')).toBeInViewport();
});

// The space decides, not the device: phones, folding phones, tablets and computers, upright and on their side.
const SCREENS = {
  'two parts': [[1024, 672], [1180, 746], [1280, 657], [1366, 954], [1920, 1010], [2560, 1300]],
  'one part': [[320, 568], [344, 780], [390, 700], [430, 860], [768, 954], [820, 1100], [1024, 1290], [667, 331], [844, 340], [932, 380], [960, 540], [717, 660]],
};
// One test for each: a machine without a graphics card needs seconds to draw the book again after each change.
for (const [layout, screens] of Object.entries(SCREENS)) {
  for (const [width, height] of screens) {
    test(`the tablet fits ${width} × ${height}, a screen with room for ${layout}`, async ({ page }) => {
      await page.goto('/');
      const wrong = [];
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(100); // keepPlace.js goes back to where the visitor was
      await expect(page.locator('.landing-demo')).toHaveAttribute('data-mode', layout === 'one part' ? 'flip' : 'turn');
      const pages = layout === 'one part' ? 6 : 3;
      for (let i = 0; i < pages; i += 1) {
        const found = await page.evaluate(async ([k, count]) => {
          const [dwell, turn] = count === 6 ? [0.55, 0.4] : [0.7, 0.55];
          const note = document.querySelector('.landing-demo');
          const way = note.offsetHeight - document.querySelector('.landing-demo-stage').offsetHeight;
          const top = note.getBoundingClientRect().top + window.scrollY;
          window.scrollTo({ top: top + (way * (k * (dwell + turn) + dwell / 2)) / (count * dwell + (count - 1) * turn), behavior: 'instant' });
          for (let f = 0; f < 3; f += 1) await new Promise((done) => { requestAnimationFrame(done); });
          const out = [];
          if (document.documentElement.scrollWidth > window.innerWidth) out.push('sideways');
          for (const paper of [...document.querySelectorAll('.landing-pane')].slice(...(count === 6 ? [k, k + 1] : [k * 2, k * 2 + 2]))) {
            const box = paper.getBoundingClientRect();
            const words = paper.closest('article').querySelector('h2').getBoundingClientRect();
            const name = paper.textContent.slice(0, 12);
            const middle = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
            if (!middle?.closest('.landing-tablet')?.contains(paper)) out.push(`${name}: hidden`);
            if (paper.scrollHeight > paper.clientHeight + 1 || paper.scrollWidth > paper.clientWidth + 1) out.push(`${name}: too much for the page, ${paper.scrollHeight} of ${paper.clientHeight}`);
            if (box.bottom > window.innerHeight || box.right > window.innerWidth || box.left < -1 || box.top < 0) out.push(`${name}: leaves the screen`);
            if (words.top < 0 || (words.bottom > box.top + 1 && words.right > box.left + 1)) out.push(`${name}: the title has no room`);
            if (box.width * box.height < window.innerWidth * window.innerHeight * (count === 6 ? 0.3 : 0.15)) out.push(`${name}: small, ${Math.round(box.width)} × ${Math.round(box.height)}`);
          }
          return out;
        }, [i, pages]);
        wrong.push(...found.map((what) => `${width} × ${height}: ${what}`));
      }
      // The first screen shows the headline and both buttons.
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      const free = await page.locator('.landing-free').boundingBox();
      if (free.y + free.height > height) wrong.push(`${width} × ${height}: the first screen is cut off, ${Math.round(free.y + free.height)}`);
      expect(wrong).toEqual([]);
    });
  }
}

test('turning the device keeps the place on the page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/');
  await page.locator('#security').evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'center' }));
  await page.waitForTimeout(200);
  for (const [width, height] of [[844, 340], [390, 700]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)?.closest('section')?.id)).toBe('security');
    await page.waitForTimeout(200);
  }
});

test('the hourglass counts the hours, rings at 80% and starts again', async ({ page }) => {
  await page.goto('/');
  await page.locator('.landing-sand').scrollIntoViewIfNeeded();
  const used = page.locator('.landing-used');
  const add = page.getByRole('button', { name: 'Add a meeting' });
  await add.click();
  for (let i = 0; i < 10 && !/^(5\d|60) /.test(await used.innerText()); i += 1) await add.click();
  await expect(page.getByText(/^(More than 80% is used|The budget is used up)/)).toBeVisible();
  while (await add.isVisible()) await add.click();
  await expect(used).toHaveText('60 of 60 hours used');
  await page.getByRole('button', { name: 'Start a new month' }).click();
  await expect(used).toHaveText('0 of 60 hours used');
});

test('the hourglass turns whole, and behind the words', async ({ page }) => {
  for (const [width, height] of [[1280, 800], [390, 780]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.locator('.landing-glass').scrollIntoViewIfNeeded();
    const button = page.locator('.landing-sand .landing-button');
    await button.evaluate(async (el) => { while (!/new month/.test(el.textContent)) { el.click(); await new Promise((done) => { setTimeout(done, 30); }); } el.click(); });
    // While it turns, nothing dark ever reaches the edge of the drawing.
    const edge = await page.locator('.landing-glass canvas').evaluate(async (canvas) => {
      const pen = canvas.getContext('2d'); let most = 0; let wide = 0;
      const until = performance.now() + 5000;
      while (performance.now() < until) {
        await new Promise((done) => { requestAnimationFrame(done); });
        const [w, h] = [canvas.width, canvas.height];
        for (const strip of [[0, 0, w, 2], [0, h - 2, w, 2], [0, 0, 2, h], [w - 2, 0, 2, h]]) most = Math.max(most, ...pen.getImageData(...strip).data.filter((_, i) => i % 4 === 3));
        const row = pen.getImageData(0, h / 2, w, 1).data.filter((_, i) => i % 4 === 3);
        wide = Math.max(wide, (row.findLastIndex((a) => a > 200) - row.findIndex((a) => a > 200)) / w);
      }
      return { most, wide };
    });
    expect(edge.most).toBe(0);
    expect(edge.wide).toBeGreaterThan(0.55); // it did turn: upright it is half as wide
    await expect(page.locator('.landing-budget')).toHaveCSS('z-index', '1');
  }
});

test('every grain of sand stays in the glass and as many fall as hours are used', () => {
  const sand = createSand();
  const run = (steps, turn) => { for (let i = 0; i < steps; i += 1) sand.move(turn); };
  const below = () => sand.grains.filter((g) => g.y > 0).length;
  const inside = () => sand.grains.every((g) => Math.abs(g.y) <= HALF - R + 0.01 && Math.abs(g.x) <= width(g.y) + 1);
  run(300);
  expect(below()).toBe(0);
  sand.pour(28); run(800);
  expect(below()).toBe(28);
  expect(inside()).toBe(true);
  sand.pour(32); run(900);
  expect(below()).toBe(GRAINS);
  for (let turn = 0; turn < Math.PI; turn += 0.02) sand.move(turn);
  sand.turned(); run(300);
  expect(below()).toBe(0);
  expect(inside()).toBe(true);
});

test('everything that moves by itself can be stopped', async ({ page }) => {
  await page.goto('/');
  await page.locator('.landing-letters').scrollIntoViewIfNeeded();
  const desk = page.locator('.landing-desk');
  await expect(desk).toHaveAttribute('data-step', '1');
  await page.getByRole('button', { name: 'Pause the moving pictures' }).click();
  const step = await desk.getAttribute('data-step');
  await page.waitForTimeout(3_500); // longer than any of its steps
  await expect(desk).toHaveAttribute('data-step', step);
  await page.getByRole('button', { name: 'Play the moving pictures' }).click();
  await expect(desk).not.toHaveAttribute('data-step', step);
});

test.describe('with less motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('every scene is finished and still, and no 3D is loaded', async ({ page }) => {
    const code = [];
    page.on('request', (r) => { if (/book3d/.test(r.url())) code.push(r.url()); });
    await page.goto('/');
    await expect(page.getByRole('img', { name: /^A black notebook/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause the moving pictures' })).toBeHidden();
    await page.locator('.landing-letters').scrollIntoViewIfNeeded();
    await expect(page.locator('.landing-letter').first()).toContainText('Hello Noor');
    await expect(page.locator('.landing-rows tfoot td')).toHaveText('15 h');
    await expect(page.locator('.landing-hired')).toBeVisible();
    await page.waitForTimeout(1_500);
    await expect(page.locator('.landing-desk')).toHaveAttribute('data-step', 'rest');
    expect(code).toEqual([]);
  });
});

test('the 3D notebook comes after the words, and a picture takes its place without 3D', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.landing-open')).toHaveAttribute('data-alive', 'true');
  await expect(page.getByRole('img', { name: /^A black notebook/ })).toBeHidden();
  await page.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function get(kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); }; });
  await page.goto('/privacy'); // a new page, so that the script above runs
  await page.goto('/');
  await expect(page.getByRole('img', { name: /^A black notebook/ })).toBeVisible();
});

test('the people who built it are there, and all pictures are light', async ({ page }) => {
  let bytes = 0;
  page.on('response', async (r) => { if (r.request().resourceType() === 'image') bytes += Number(r.headers()['content-length'] || (await r.body()).length); });
  await page.goto('/');
  const faces = page.locator('.landing-faces img');
  await faces.first().scrollIntoViewIfNeeded();
  await expect(faces).toHaveCount(7);
  for (const face of await faces.all()) await expect.poll(() => face.evaluate((img) => img.naturalWidth)).toBe(200);
  expect(bytes).toBeGreaterThan(10_000);
  expect(bytes).toBeLessThan(200_000);
});

test('a link to it has a preview, and a form does not borrow it', async ({ page }) => {
  const read = async (path) => (await page.request.get(path)).text();
  const front = await read('/');
  for (const part of ['name="description"', 'property="og:title"', 'property="og:description"', 'property="og:url"', 'rel="canonical"']) expect(front).toContain(part);
  const picture = front.match(/property="og:image" content="https:\/\/[^/]+(\/[^"]+)"/)[1];
  expect((await page.request.get(picture)).headers()['content-type']).toBe('image/jpeg');
  const form = await read('/form/Some.Form/abc');
  expect(form).toContain('<div id="root"></div>');
  expect(form).not.toContain('og:');
});

test('everybody can read and use it', async ({ page }) => {
  for (const width of [1280, 820, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    expect(await unreadable(page), `${width} px`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width} px`).toBeLessThanOrEqual(0);
  }
});

test.describe('the logo that comes together first', () => {
  // A context of its own, without the mark that the other tests set.
  const visit = async (browser, options) => {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    return { page, problems: watchProblems(page), intro: page.locator('#intro') };
  };

  test('plays once per visit, over a page that is already there, and goes by itself', async ({ browser }) => {
    const { page, problems, intro } = await visit(browser);
    await page.goto('/');
    await expect(intro).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.querySelector('#intro video')?.currentTime)).toBeGreaterThan(0.3);
    await expect(page.locator('h1')).toHaveText(HEADLINE);
    await expect(intro).toHaveCount(0);
    await page.getByRole('link', { name: 'Start free' }).first().click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/');
    await expect(intro).toHaveCount(0);
    expect(problems).toEqual([]);
    await page.context().close();
  });

  test('closes with Skip, a click anywhere and any key', async ({ browser }) => {
    for (const close of [(page) => page.getByRole('button', { name: 'Skip' }).click(), (page) => page.mouse.click(40, 300), (page) => page.keyboard.press('Escape')]) {
      const { page, intro } = await visit(browser);
      await page.route('**/book3d*', (route) => route.abort()); // not looked at here, and it keeps a slow machine busy
      await page.goto('/');
      await expect(intro).toBeVisible();
      await intro.locator('video').evaluate((video) => video.pause()); // or it may end by itself before the click
      await close(page);
      await expect(intro).toHaveCount(0, { timeout: 1000 });
      await expect(page).toHaveURL('/');
      await page.context().close();
    }
  });

  test('is not shown with less motion, and gives up when the video does not come', async ({ browser }) => {
    const still = await visit(browser, { reducedMotion: 'reduce' });
    const asked = [];
    still.page.on('request', (r) => r.url().includes('/intro/') && asked.push(r.url()));
    await still.page.goto('/');
    await expect(still.intro).toHaveCount(0);
    expect(asked).toEqual([]);
    await still.page.context().close();

    const slow = await visit(browser);
    await slow.page.route('**/intro/**', () => {}); // never answers
    await slow.page.goto('/', { waitUntil: 'commit' });
    await expect(slow.intro).toHaveCount(0, { timeout: 4000 });
    await expect(slow.page.locator('h1')).toBeVisible();
    await slow.page.context().close();
  });
});
