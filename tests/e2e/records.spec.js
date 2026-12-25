import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { openWith, openApp, saved, people, player, game, round, noSideways, smallTargets } from './helpers.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const row = (page, name) => page.getByRole('region', { name, exact: true });
const pick = (page, name, label) => row(page, name).getByRole('button', { name: label, exact: true }).click();
const games = [
  // Ana 22, Cal 11, Ben 0
  game('g1', ['ana', 'ben', 'cal'], [round({ ana: [1, 1], ben: [1, 0], cal: [0, 0] }), round({ ana: [1, 1], ben: [2, 0], cal: [0, 1] })],
    { order: 'up', maxCards: 2, finishedAt: '2026-01-05T11:00:00.000Z' }),
  // Ana 11, Ben 11, stopped after 2 of 4 rounds
  game('g2', ['ana', 'ben'], [round({ ana: [2, 2], ben: [1, 2] }), round({ ana: [2, 1], ben: [2, 2] })],
    { scoring: 'highStakes', order: 'down', maxCards: 4, finishedAt: '2026-01-06T11:00:00.000Z' }),
  // Ben 10, Cal 0
  game('g3', ['ben', 'cal'], [round({ ben: [1, 1], cal: [1, 0] })], { scoring: 'simple', order: 'up', maxCards: 1, finishedAt: '2026-01-07T11:00:00.000Z' }),
];
const all = { players: people('Ana', 'Ben', 'Cal', 'Dee'), games };
const rows = page => page.getByRole('list', { name: 'Finished games' }).getByRole('link');

test('history is newest first and says who won', async ({ page }) => {
  await openWith(page, all, '/history');
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).nth(0)).toContainText('Ben won');
  await expect(rows(page).nth(0)).toContainText('Simple, 2 players');
  await expect(rows(page).nth(0)).not.toContainText('ended early');
  await expect(rows(page).nth(1)).toContainText('High Stakes, 2 players, ended early');
  await expect(rows(page).nth(1)).toContainText('Ana and Ben shared the win');
  await expect(rows(page).nth(2)).toContainText('Ana won');
});

test('history filters by scoring style and by player', async ({ page }) => {
  await openWith(page, all, '/history');
  expect(await page.getByRole('group', { name: 'Which games' }).getByRole('button').allTextContents()).toEqual(['All', 'Standard', 'Simple', 'High Stakes']);
  await button(page, 'High Stakes').click();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('shared');
  await button(page, 'All').click();
  await page.getByLabel('Player').selectOption({ label: 'Cal' });
  await expect(rows(page)).toHaveCount(2);
  await button(page, 'High Stakes').click();
  await expect(page.getByText('No games match')).toBeVisible();
});

test('empty history explains itself', async ({ page }) => {
  await openApp(page, '/history');
  await expect(page.getByText('Finished games show up here')).toBeVisible();
});

test('a game shows how it was set up, standings, a chart and every round', async ({ page }) => {
  await openWith(page, all, '/history/g1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Ana wonStandard, .*2026$/);
  expect(await page.getByRole('list', { name: 'Final scores' }).getByRole('listitem').evaluateAll(x => x.map(li => `${li.querySelector('.pl').textContent} ${li.dataset.name} ${li.querySelector('.tot').textContent}`)))
    .toEqual(['1 Ana 22', '2 Cal 11', '3 Ben 0']);
  await expect(page.locator('[data-name=Cal]')).toContainText('Made 1 of 2 bids');
  await expect(page.locator('svg.chart')).toBeVisible();
  const table = page.getByRole('table').getByRole('row');
  expect(await table.nth(0).locator('th').allTextContents()).toEqual(['Cards', 'Ana', 'Ben', 'Cal']);
  expect(await table.nth(2).locator('th, td').allTextContents()).toEqual(['2', '+11bid 1, took 1', '0✕ bid 2, took 0', '+1✕ bid 0, took 1']);
  await expect(page.getByText('1 → Max, most cards 2. ✕ marks a missed bid.')).toBeVisible();
});

test('a game stopped early says so on its page', async ({ page }) => {
  await openWith(page, all, '/history/g2');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('ended after round 2 of 4');
  await expect(page.getByRole('table')).toContainText('−1✕ bid 1, took 2');
});

test('a game where nobody scored still draws its chart', async ({ page }) => {
  await openWith(page, { ...all, games: [game('nil', ['ana', 'ben', 'cal'], [round({ ana: [0, 1], ben: [1, 0], cal: [1, 0] })], { scoring: 'simple', order: 'up', maxCards: 1, finishedAt: '2026-01-07T11:00:00.000Z' })] }, '/history/nil');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ana, Ben and Cal shared the win');
  const lines = await page.locator('svg .line').evaluateAll(all => all.map(l => l.getAttribute('d')));
  expect(lines).toHaveLength(3);
  expect(lines.join() + await page.locator('svg.chart').innerHTML()).not.toMatch(/NaN|Infinity/);
});

test('tapping the chart reads out a round', async ({ page }) => {
  await openWith(page, all, '/history/g1');
  await expect(page.locator('.readout')).toHaveText('Ana finished on 22');
  const box = await page.locator('svg.chart').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.readout')).toHaveText('After round 1, Ana had 11');
});

test('tapping a name highlights that player’s line', async ({ page }) => {
  await openWith(page, all, '/history/g1');
  const lit = page.locator('svg .line.lit');
  await expect(lit).toHaveAttribute('data-player', 'ana');
  await page.getByRole('group', { name: 'Highlight a player' }).getByRole('button', { name: 'Ben' }).click();
  await expect(lit).toHaveCount(1);
  await expect(lit).toHaveAttribute('data-player', 'ben');
  await expect(page.locator('.readout')).toContainText('Ben finished on 0');
});

test('totals below zero stay inside the chart', async ({ page }) => {
  await openWith(page, { ...all, games: [game('low', ['ana', 'ben'], [round({ ana: [0, 9], ben: [1, 1] }), round({ ana: [0, 9], ben: [0, 0] })], { scoring: 'highStakes', finishedAt: '2026-01-07T11:00:00.000Z' })] }, '/history/low');
  const inside = await page.locator('svg.chart').evaluate(svg => {
    const box = svg.viewBox.baseVal;
    return [...svg.querySelectorAll('.line')].every(l => { const b = l.getBBox(); return b.x >= 0 && b.y >= 0 && b.x + b.width <= box.width && b.y + b.height <= box.height; });
  });
  expect(inside).toBe(true);
});

test('correcting a finished game changes its winner and the stats, and keeps to the rules', async ({ page }) => {
  await openWith(page, all, '/history/g1');
  await button(page, 'Fix round 2, 2 cards').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ben dealt');
  await expect(button(page, 'Quit this game')).toHaveCount(0);
  await row(page, 'Ana').getByRole('button').first().click();
  await pick(page, 'Ana', '0');
  await expect(page.locator('.bar')).toContainText('1 trick left over');
  await expect(button(page, 'Save changes')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Back').click();
  await expect(button(page, 'Fix round 2, 2 cards')).toContainText('not saved');
  await button(page, 'Fix round 2, 2 cards').click();
  await row(page, 'Ben').getByRole('button').first().click();
  await pick(page, 'Ben', '1');
  await button(page, 'Change bids').click();
  await row(page, 'Ben').getByRole('button').first().click();
  await expect(row(page, 'Ben').getByRole('button', { name: '1, not allowed' })).toBeDisabled();
  await row(page, 'Cal').getByRole('button').first().click();
  await pick(page, 'Cal', '1');
  await button(page, 'Back to tricks').click();
  await button(page, 'Save changes').click();
  await expect(page).toHaveURL(/#\/history\/g1$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cal won');
  await openApp(page, '/players/cal');
  await expect(page.getByText('1 of 2', { exact: true }).first()).toBeVisible();
  const s = await saved(page);
  expect([s.games.length, s.games[0].rounds[1].entries.cal]).toEqual([3, { bid: 1, tricks: 1 }]);
});

test('changes to a finished game’s round can be dropped', async ({ page }) => {
  await openWith(page, all, '/history/g1/round/1');
  await row(page, 'Ben').getByRole('button').first().click();
  await pick(page, 'Ben', '1');
  await button(page, 'Drop changes').click();
  await expect(page).toHaveURL(/#\/history\/g1$/);
  expect((await saved(page)).games).toEqual(games);
});

test('deleting a game asks first', async ({ page }) => {
  await openWith(page, all, '/history/g2');
  await button(page, 'Delete this game').click();
  await button(page, 'Keep it').click();
  await expect(page).toHaveURL(/g2$/);
  await button(page, 'Delete this game').click();
  await button(page, 'Delete').click();
  await expect(page).toHaveURL(/#\/history$/);
  expect((await saved(page)).games.map(g => g.id)).toEqual(['g1', 'g3']);
});

const stat = (page, name) => page.locator('dl > div').filter({ has: page.getByText(name, { exact: true }) });

test('a player page shows their numbers', async ({ page }) => {
  await openWith(page, all, '/players/ana');
  expect(await page.getByRole('list', { name: 'Finishes, newest first' }).getByRole('listitem').allTextContents()).toEqual(['1won', '1won']);
  await expect(stat(page, 'Wins')).toContainText('2 of 2100% of games, 1 of them shared');
  await expect(stat(page, 'Bids made')).toContainText('3 of 475% of rounds');
  await expect(stat(page, 'Zero bids made')).toContainText('No data yet');
  await expect(stat(page, 'Took too few').locator('dd')).toHaveText('1');
  await expect(stat(page, 'Took too many').locator('dd')).toHaveText('0');
  await expect(stat(page, 'Average finish')).toContainText('1.0 of 2.5');
  await expect(stat(page, 'Average round').locator('dd')).toHaveText('Standard11.0High Stakes5.5');
  await expect(stat(page, 'Best round').locator('dd')).toHaveText('Standard11High Stakes12');
  await expect(page.getByText('Ahead 1, behind 0, tied 1')).toBeVisible();
  await button(page, 'Standard').click();
  await expect(stat(page, 'Average round').locator('dd')).toHaveText('11.0');
  await expect(stat(page, 'Wins')).toContainText('1 of 1');
  await button(page, 'Simple').click();
  await expect(page.getByText('Ana hasn’t finished a Simple game yet')).toBeVisible();
  await button(page, 'All').click();
  await stat(page, 'Best round').getByRole('button', { name: '12, see that game' }).click();
  await expect(page).toHaveURL(/#\/history\/g2$/);
});

test('zero bids are counted once there are some', async ({ page }) => {
  await openWith(page, all, '/players/cal');
  await expect(stat(page, 'Zero bids made')).toContainText('1 of 250% of the times Cal bid zero');
});

test('a player with no games has a page that says so', async ({ page }) => {
  await openWith(page, all, '/players/dee');
  await expect(page.getByText('Dee hasn’t finished a game yet')).toBeVisible();
});

test('the backup reminder stays off the game screens', async ({ page }) => {
  await openWith(page, { ...all, current: game('now', ['ana', 'ben'], []), settings: { finishedSinceBackup: 9 } });
  await expect(page.getByText('since your last backup')).toBeVisible();
  for (const path of ['/game', '/round/1']) {
    await openApp(page, path);
    await expect(page.getByText('since your last backup')).toHaveCount(0);
  }
});

test('a Flip 7 backup is refused', async ({ page }) => {
  await openWith(page, all, '/backup');
  await page.getByLabel('Choose a backup file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'flip7-scorebook', state: { schema: 1, players: [], games: [] } })) });
  await expect(page.getByText('That file isn’t an Oh Hell backup. Nothing was changed.')).toBeVisible();
});

test('a backup downloads, and loading it shows what is inside before adding', async ({ page }) => {
  await openWith(page, { ...all, settings: { finishedSinceBackup: 5 } });
  await expect(page.getByText('5 games finished since your last backup')).toBeVisible();
  await button(page, 'Back up now').click();
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Save a backup').click()]);
  await expect(page.getByText('Backup saved')).toBeVisible(); // before anything slow: the message goes after a few seconds
  expect(file.suggestedFilename()).toMatch(/^ohhell-\d{4}-\d\d-\d\d\.backup\.json$/);
  const text = await readFile(await file.path(), 'utf8');
  await openApp(page, '/');
  await expect(page.getByText('since your last backup')).toHaveCount(0);

  await openWith(page, { players: people('Ana'), games: [] }, '/backup');
  await page.reload();
  const load = body => page.getByLabel('Choose a backup file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(body) });
  await load('hello');
  await expect(page.getByText('isn’t an Oh Hell backup')).toBeVisible();
  await load(text.slice(0, -50));
  await expect(page.getByText('damaged')).toBeVisible();
  expect((await saved(page)).games).toEqual([]);
  await load(text);
  await expect(page.getByText('4 players and 3 finished games')).toBeVisible();
  await button(page, 'Add to what’s here').click();
  await expect(page.getByText('3 games added')).toBeVisible();
  const s = await saved(page);
  expect([s.players.length, s.games.length]).toEqual([4, 3]);
});

test('replacing everything asks first', async ({ page }) => {
  await openWith(page, all, '/backup');
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Save a backup').click()]);
  await expect(page.getByText('Backup saved')).toBeVisible();
  const path = await file.path();
  await openWith(page, { players: people('Zed'), games: [] }, '/backup');
  await page.reload();
  await page.getByLabel('Choose a backup file').setInputFiles(path);
  await button(page, 'Replace everything').click();
  await button(page, 'Cancel').click();
  expect((await saved(page)).players.map(p => p.name)).toEqual(['Zed']);
  await button(page, 'Replace everything').click();
  await button(page, 'Replace').click();
  await expect(page.getByText('Everything was replaced')).toBeVisible();
  expect((await saved(page)).games.length).toBe(3);
});

test('records fit a narrow phone with nine long names', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const nine = Array.from({ length: 9 }, (_, i) => player(`Bartholomew${i} Featherstone`)).map((p, i) => ({ ...p, id: 'p' + i }));
  const many = game('big', nine.map(p => p.id), Array.from({ length: 10 }, (_, r) => round(Object.fromEntries(nine.map((p, i) => [p.id, [(r + i) % 4, (r * i) % 3]])))), { maxCards: 5, finishedAt: '2026-01-07T11:00:00.000Z' });
  await openWith(page, { players: nine, games: [many] }, '/history');
  for (const path of ['/history', '/history/big', '/players', '/players/p0', '/backup']) {
    await openApp(page, path);
    expect([path, await noSideways(page), await smallTargets(page)]).toEqual([path, true, []]);
  }
});

test('a backup can be chosen whatever type the phone thinks it is', async ({ page }) => {
  await openWith(page, all, '/backup');
  await expect(page.getByLabel('Choose a backup file')).not.toHaveAttribute('accept');
});

test('deleting the only game of the player picked in History shows everyone’s games again', async ({ page }) => {
  await openWith(page, { ...all, games: games.filter(g => g.id !== 'g2') }, '/history');
  await page.getByLabel('Player').selectOption({ label: 'Ana' });
  await expect(rows(page)).toHaveCount(1);
  await rows(page).click();
  await button(page, 'Delete this game').click();
  await button(page, 'Delete').click();
  await expect(page.getByLabel('Player')).toHaveValue('');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('Ben won');
});

test('moving to another phone brings the game in progress too', async ({ page }) => {
  const current = game('now', ['ana', 'ben'], [round({ ana: [4, 4], ben: [5, 6] })]);
  await openWith(page, { ...all, current }, '/backup');
  await expect(page.getByText('4 players, 3 finished games and a game in progress on this device.')).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Save a backup').click()]);
  await expect(page.getByText('Backup saved')).toBeVisible();
  const path = await file.path();
  await openWith(page, { players: [], games: [], current: null }, '/backup');
  await page.reload();
  await page.getByLabel('Choose a backup file').setInputFiles(path);
  await expect(page.getByText('4 players, 3 finished games and a game in progress')).toBeVisible();
  await button(page, 'Add to what’s here').click();
  await expect(page.locator('#toasts')).toHaveText('3 games added, and the game in progress');
  await openApp(page, '/');
  await expect(page.getByRole('region', { name: 'Game in progress' })).toContainText('Ana leads with 14');

  await openWith(page, { players: people('Cal', 'Dee'), games: [], current: game('here', ['cal', 'dee'], []) }, '/backup');
  await page.reload();
  await page.getByLabel('Choose a backup file').setInputFiles(path);
  await expect(page.getByText('You have a game in progress here, so the one in the file will be left out.')).toBeVisible();
  await button(page, 'Add to what’s here').click();
  await expect(page.locator('#toasts')).toHaveText('3 games added');
  expect((await saved(page)).current.id).toBe('here');
});
