import { expect } from '@playwright/test';

export const player = (name, hidden = false) => ({ id: name.toLowerCase(), name, hidden });
export const people = (...names) => names.map(n => player(n));
// Each entry is [bid, tricks].
export const round = entries => ({ entries: Object.fromEntries(Object.entries(entries).map(([id, [bid, tricks]]) => [id, { bid, tricks }])) });
export const draft = (phase, entries) => ({ phase, ...round(entries) });
export const game = (id, playerIds, rounds, more = {}) => ({
  id, scoring: 'standard', order: 'maxDownUp', maxCards: 10, playerIds,
  startedAt: '2026-01-01T10:00:00.000Z', finishedAt: null, rounds, ...more,
});

// Puts a state in storage, then opens the app at a page.
export async function openWith(page, state = {}, path = '/') {
  await page.goto('/tests/e2e/store.html');
  await page.waitForFunction(() => window.ready);
  await page.evaluate(s => window.store.update(old => ({ ...old, drafts: {}, ...s, settings: { ...old.settings, ...s.settings } })), state);
  await openApp(page, path);
}
export async function openApp(page, path = '/') {
  await page.goto('/#' + path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}
// What is actually in storage, read by a separate page.
export async function saved(page) {
  const other = await page.context().newPage();
  await other.goto('/tests/e2e/store.html');
  await other.waitForFunction(() => window.ready);
  const state = await other.evaluate(() => window.store.get());
  await other.close();
  return state;
}
export const noSideways = page => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
export const smallTargets = page => page.evaluate(() => [...document.querySelectorAll('button, a, input, select')]
  .filter(el => el.checkVisibility() && el.type !== 'file')
  .map(el => [el.textContent.trim() || el.getAttribute('aria-label') || el.type, el.getBoundingClientRect()])
  .filter(([, r]) => r.width < 48 || r.height < 48).map(([name, r]) => `${name} ${Math.round(r.width)}x${Math.round(r.height)}`));
