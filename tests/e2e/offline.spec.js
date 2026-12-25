import { test as base, expect } from '@playwright/test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stamp } from '../../tools/stamp.mjs';

const project = fileURLToPath(new URL('../../', import.meta.url));
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };

// A separate copy of the app under a project address, the way GitHub Pages serves it. It can be changed and switched off.
const test = base.extend({
  site: async ({}, use) => {
    const folder = await mkdtemp(join(tmpdir(), 'ohhell-'));
    for (const f of ['index.html', 'styles.css', 'sw.js', 'manifest.json', 'logo.svg', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'js', 'fonts']) await cp(join(project, f), join(folder, f), { recursive: true });
    let on = true;
    const server = createServer(async (req, res) => {
      if (!on) { req.socket.destroy(); return; }
      const path = new URL(req.url, 'http://x').pathname.replace('/ohhell/', '') || 'index.html';
      try {
        const body = await readFile(join(folder, path));
        res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'text/plain', 'Cache-Control': 'max-age=600' }).end(body);
      } catch { res.writeHead(404).end(); }
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    await use({
      url: `http://localhost:${server.address().port}/ohhell/`,
      off() { on = false; },
      async change(file, from, to) {
        const text = await readFile(join(folder, file), 'utf8');
        if (!text.includes(from)) throw new Error(`${from} is not in ${file}`);
        await writeFile(join(folder, file), text.replace(from, to));
        stamp(folder);
      },
    });
    server.closeAllConnections();
    await new Promise(r => server.close(r));
    await rm(folder, { recursive: true, force: true });
  },
});
test.use({ serviceWorkers: 'allow' });

const button = (page, name) => page.getByRole('button', { name, exact: true });
const tap = (page, name, label) => page.getByRole('region', { name, exact: true }).getByRole('button', { name: label, exact: true }).click();
const visit = async (page, site) => {
  await page.goto(site.url);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
};
const startGame = async page => {
  await button(page, 'New game').click();
  for (const name of ['Ana', 'Ben']) {
    await button(page, 'Add player').click();
    await page.getByLabel('New player’s name').fill(name);
    await page.keyboard.press('Enter');
  }
  await button(page, 'Start with 2 players').click();
};

test('after one visit it opens and saves a round with no connection', async ({ page, site }) => {
  await visit(page, site);
  site.off();
  await page.reload();
  await startGame(page);
  await tap(page, 'Ben', '3');
  await tap(page, 'Ana', '6');
  await button(page, 'Play the round').click();
  await tap(page, 'Ben', 'Made it: 3');
  await tap(page, 'Ana', '7');
  await button(page, 'Save round').click();
  // Leaving at the very instant of the tap can beat the write, so wait until the round is really stored.
  await page.waitForFunction(() => new Promise(done => {
    const open = indexedDB.open('ohhell-scorebook');
    open.onsuccess = () => {
      const get = open.result.transaction('saved').objectStore('saved').get('state');
      get.onsuccess = () => { open.result.close(); done(get.result?.state.current?.rounds.length === 1); };
    };
  }));
  await page.goto(site.url + '?from=icon');
  await expect(page.getByText('Ben leads with 13')).toBeVisible();
  expect(await page.evaluate(async () => { await document.fonts.load('700 20px Gabarito'); return document.fonts.check('700 20px Gabarito'); })).toBe(true);
});

test('a new version waits for a tap, on Home only, and keeps the game', async ({ page, site }) => {
  await visit(page, site);
  await startGame(page);
  await tap(page, 'Ben', '3');
  await site.change('js/ui/home.js', "'Score keeper'", "'The new version'");
  await page.reload();
  await page.evaluate(() => { window.samePageStill = true; });
  await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting)).toBe(true);
  await expect(page.getByText('new version')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Ben' }).locator('.pts')).toHaveText('3');
  await button(page, 'Back').click();
  await button(page, 'Home').click();
  await expect(page.getByText('A new version is ready')).toBeVisible();
  await expect(page.getByText('Score keeper', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.samePageStill)).toBe(true);
  await button(page, 'Update now').click();
  await expect(page.getByText('The new version')).toBeVisible();
  await expect(page.getByText('A new version is ready')).toHaveCount(0);
  await button(page, 'Continue').click();
  await button(page, 'Continue round 1').click();
  await expect(page.getByRole('region', { name: 'Ben' }).locator('.pts')).toHaveText('3');
});

test('an open app notices a new version when it comes back to the front', async ({ page, site }) => {
  await visit(page, site);
  await site.change('js/ui/home.js', "'Score keeper'", "'The new version'");
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('A new version is ready')).toBeVisible();
});

test('it leaves other apps’ saved files alone', async ({ page, site }) => {
  await page.goto(site.url + 'icon-192.png');
  await page.evaluate(() => caches.open('someone-elses-app'));
  await visit(page, site);
  expect(await page.evaluate(() => caches.keys())).toContain('someone-elses-app');
});
