import { test, expect } from '@playwright/test';
import { openWith, openApp, people, game, round, draft, noSideways, smallTargets } from './helpers.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const sheet = page => page.getByRole('dialog', { name: 'Rules' });
const headings = page => sheet(page).getByRole('heading', { level: 3 }).evaluateAll(all => all.map(x => x.firstChild.textContent));
const entry = (page, title) => sheet(page).getByRole('article').filter({ has: page.getByRole('heading', { name: title }) });
const playing = { players: people('Ana', 'Ben'), current: game('now', ['ana', 'ben'], [], { scoring: 'highStakes', order: 'upDown' }) };

test('rules open over a round, and entries are still there after', async ({ page }) => {
  await openWith(page, { ...playing, drafts: { 0: draft('bids', { ana: [null, null], ben: [1, null] }) } }, '/round/1');
  await button(page, 'Rules').click();
  await expect(sheet(page).getByRole('heading', { name: 'Bidding' })).toBeVisible();
  await button(page, 'Close').click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Ben' }).locator('.pts')).toHaveText('1');
});

test('the scoring and round order in use are marked', async ({ page }) => {
  await openWith(page, playing, '/game');
  await button(page, 'Rules').click();
  await expect(sheet(page).getByText('In this game', { exact: true })).toHaveCount(2);
  await expect(entry(page, /^High Stakes/)).toContainText('In this game');
  await expect(entry(page, /^1 → Max → 1\b/).first()).toContainText('In this game');
});

test('with no game going, nothing is marked', async ({ page }) => {
  await openApp(page, '/');
  await button(page, 'Rules').click();
  await expect(sheet(page).getByRole('heading', { name: 'High Stakes' })).toBeVisible();
  await expect(sheet(page).getByText('In this game', { exact: true })).toHaveCount(0);
});

test('searching the rules', async ({ page }) => {
  await openApp(page, '/');
  await button(page, 'Rules').click();
  const search = page.getByLabel('Search the rules');
  await search.fill('tie');
  expect((await headings(page))[0]).toBe('Ties');
  await expect(sheet(page).getByText('This is how the app does it').first()).toBeVisible();
  await search.fill('zzz');
  await expect(sheet(page).getByText('No rule matches that')).toBeVisible();
  await search.fill('');
  expect((await headings(page)).length).toBeGreaterThan(15);
});

test('every game screen has Rules, on one line with the rest, on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const rounds = [round({ ana: [1, 0], ben: [1, 1] })];
  const last = round({ ana: [1, 0], ben: [1, 1] });
  await openWith(page, { ...playing, current: { ...playing.current, rounds }, games: [game('g1', ['ana', 'ben'], [last], { order: 'up', maxCards: 1, finishedAt: '2026-01-05T11:00:00.000Z' })] }, '/game');
  for (const path of ['/game', '/round/2', '/round/1']) {
    await openApp(page, path);
    const middles = await page.locator('.top').evaluate(top => [...top.children].map(x => x.getBoundingClientRect()).map(r => r.top + r.height / 2));
    expect([path, middles.length, Math.max(...middles) - Math.min(...middles) < 4]).toEqual([path, 4, true]);
    expect(await page.locator('.top').evaluate(top => top.offsetHeight), path).toBeLessThan(80);
    expect([path, await noSideways(page), await smallTargets(page)]).toEqual([path, true, []]);
    await button(page, 'Rules').click();
    expect(await sheet(page).evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true);
    expect(await smallTargets(page)).toEqual([]);
    await button(page, 'Close').click();
  }
  await openApp(page, '/history/g1/round/1');
  await expect(button(page, 'Rules')).toBeVisible();
});
