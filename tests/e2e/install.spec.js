import { test, expect } from '@playwright/test';
import { openApp, openWith, people, noSideways, smallTargets } from './helpers.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const offer = page => page.evaluate(() => {
  const e = new Event('beforeinstallprompt', { cancelable: true });
  Object.assign(e, { prompt: async () => { window.asked = true; }, userChoice: Promise.resolve({ outcome: 'accepted' }) });
  dispatchEvent(e);
});

test('the manifest is complete and every icon is the size it says', async ({ page, request }) => {
  await openApp(page);
  const m = await (await request.get('/manifest.json')).json();
  expect([m.name, m.short_name, m.display, m.start_url, m.theme_color, m.background_color]).toEqual(['Oh Hell Score Keeper', 'Oh Hell', 'standalone', './index.html', '#1a1a2e', '#1a1a2e']);
  expect(m.icons.map(i => [i.src, i.sizes, i.purpose])).toEqual([['icon-192.png', '192x192', undefined], ['icon-512.png', '512x512', undefined], ['icon-maskable-512.png', '512x512', 'maskable']]);
  const size = src => page.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); return `${i.naturalWidth}x${i.naturalHeight}`; }, src);
  for (const i of m.icons) expect(await size(i.src)).toBe(i.sizes);
  expect(await size(await page.locator('link[rel=apple-touch-icon]').getAttribute('href'))).toBe('180x180');
  await expect(page.locator('meta[name=apple-mobile-web-app-title]')).toHaveAttribute('content', 'Oh Hell');
});

test('Android: Install appears when the browser offers it, and opens its prompt', async ({ page }) => {
  await openApp(page);
  await expect(button(page, 'Install')).toHaveCount(0);
  await offer(page);
  await button(page, 'Install').click();
  await expect.poll(() => page.evaluate(() => window.asked)).toBe(true);
  await expect(button(page, 'Install')).toHaveCount(0);
});

test('nothing about installing shows once it is installed', async ({ page }) => {
  await page.addInitScript(() => { const real = window.matchMedia; window.matchMedia = q => (q.includes('standalone') ? { matches: true, addEventListener() {} } : real.call(window, q)); });
  await openApp(page);
  await offer(page);
  await expect(button(page, 'Install')).toHaveCount(0);
  await expect(page.getByText('Add to Home Screen')).toHaveCount(0);
});

test.describe('on an iPhone', () => {
  test.use({ userAgent: IPHONE });
  test('it shows the steps, and says to install before adding players', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await openApp(page);
    await expect(page.getByText('Add to Home Screen')).toBeVisible();
    await expect(page.getByText('Install before you add players')).toBeVisible();
    expect([await noSideways(page), await smallTargets(page)]).toEqual([true, []]);
    await openWith(page, { players: people('Ana', 'Ben') });
    await expect(page.getByText('save a backup here first')).toBeVisible();
  });
  test('the steps are gone in the installed app', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await openApp(page);
    await expect(page.getByText('Add to Home Screen')).toHaveCount(0);
  });
});

const UNOFFICIAL = 'An unofficial score keeper, not associated with the makers of Oh Hell.';
test('Home lists Backup last, then installing and the unofficial note at the bottom of the screen', async ({ page }) => {
  await openWith(page, { players: people('Ana', 'Ben') });
  await offer(page);
  expect(await page.getByRole('navigation', { name: 'Main' }).locator('b').allTextContents()).toEqual(['History', 'Players', 'Rules', 'Backup']);
  const box = async part => { const b = await part.boundingBox(); return [b.y, b.y + b.height]; };
  const [list, install, note] = [await box(page.getByRole('navigation', { name: 'Main' })), await box(page.getByRole('region', { name: 'Install' })), await box(page.getByText(UNOFFICIAL))];
  expect(list[1] < install[0] && install[1] < note[0]).toBe(true);
  expect(915 - note[1]).toBeLessThan(40);
  expect(install[0] - list[1]).toBeGreaterThan(100);
});

test('the unofficial note is at the bottom with nothing to install, and never covers the list', async ({ page }) => {
  await openWith(page, { players: people('Ana', 'Ben') });
  const note = page.getByText(UNOFFICIAL);
  const bottom = async part => part.evaluate(x => x.getBoundingClientRect().bottom);
  expect(915 - await bottom(note)).toBeLessThan(40);
  await page.setViewportSize({ width: 360, height: 480 });
  expect(await note.evaluate(x => x.getBoundingClientRect().top)).toBeGreaterThan(await bottom(page.getByRole('navigation', { name: 'Main' })));
  expect(await noSideways(page)).toBe(true);
});

test('no corner of the icons a phone cuts to shape is see-through, and the drawing stays inside Android’s circle', async ({ page }) => {
  await openApp(page);
  const look = src => page.evaluate(async src => {
    const i = new Image(); i.src = src; await i.decode();
    const n = i.width, c = Object.assign(document.createElement('canvas'), { width: n, height: n }).getContext('2d');
    c.drawImage(i, 0, 0);
    const d = c.getImageData(0, 0, n, n).data, back = [...d.slice(0, 3)];
    let clear = false, outside = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const k = 4 * (y * n + x);
      if (d[k + 3] < 255) clear = true;
      if (Math.hypot(x - n / 2, y - n / 2) > 0.4 * n && back.some((v, j) => Math.abs(v - d[k + j]) > 24)) outside++;
    }
    return { clear, outside };
  }, src);
  expect(await look('icon-maskable-512.png')).toEqual({ clear: false, outside: 0 });
  expect((await look('apple-touch-icon.png')).clear).toBe(false);
});

test('the picture on Home fits beside the name on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openApp(page);
  const box = await page.locator('.brand img').boundingBox(), name = await page.getByRole('heading', { name: 'Oh Hell' }).boundingBox();
  expect(box.width).toBeGreaterThan(110);
  expect(box.x + box.width).toBeLessThanOrEqual(name.x);
  expect(await noSideways(page)).toBe(true);
});
