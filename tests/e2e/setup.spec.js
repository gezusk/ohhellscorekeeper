import { test, expect } from '@playwright/test';
import { openWith, openApp, saved, people, player, game, round, noSideways, smallTargets } from './helpers.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const seats = page => page.getByRole('list', { name: 'Seating order' }).getByRole('listitem').evaluateAll(all => all.map(li => li.dataset.name));
const finished = (order, more = {}) => game('g1', order, [round(Object.fromEntries(order.map((id, i) => [id, i ? [0, 0] : [1, 1]])))], { order: 'up', finishedAt: '2026-01-02T10:00:00.000Z', ...more });

test('a first visit is welcoming and empty', async ({ page }) => {
  await openApp(page);
  await expect(page.getByText('stays on this device')).toBeVisible();
  await expect(button(page, 'Continue')).toHaveCount(0);
  await button(page, 'New game').click();
  await expect(page.getByText('Add the people you play with')).toBeVisible();
  expect((await saved(page)).players).toEqual([]);
});

test('adding players picks them and lets the game start', async ({ page }) => {
  await openApp(page, '/new');
  for (const name of ['Ana', 'Ben']) {
    await button(page, 'Add player').click();
    await page.getByLabel('New player’s name').fill(name);
    await page.keyboard.press('Enter');
  }
  expect(await seats(page)).toEqual(['Ana', 'Ben']);
  await button(page, 'Start with 2 players').click();
  await expect(page).toHaveURL(/#\/round\/1$/);
  const s = await saved(page);
  expect([s.players.map(p => p.name), s.current.playerIds.length, s.current.maxCards]).toEqual([['Ana', 'Ben'], 2, 10]);
});

test('a name already on the list is refused with a reason', async ({ page }) => {
  await openWith(page, { players: [player('Ana'), player('Ben', true)] }, '/new');
  for (const [typed, message] of [[' ana ', 'Ana is already on the list'], ['ben', 'Ben is hidden. Bring them back from Players.']]) {
    if (await button(page, 'Add player').isVisible()) await button(page, 'Add player').click();
    await page.getByLabel('New player’s name').fill(typed);
    await page.keyboard.press('Enter');
    await expect(page.getByText(message)).toBeVisible();
  }
});

test('one player is not enough', async ({ page }) => {
  await openWith(page, { players: people('Ana', 'Ben') }, '/new');
  await button(page, 'Ana').click();
  await button(page, 'Pick at least 2 players').click({ force: true });
  await expect(page).toHaveURL(/#\/new$/);
  expect((await saved(page)).current).toBe(null);
});

const setup = page => Promise.all(['Round order', 'Scoring'].map(l => page.getByLabel(l).inputValue()).concat(page.locator('.count output').innerText(), page.locator('.count .small').innerText()));

test('the first game starts from the usual choices, and the round count follows them', async ({ page }) => {
  await openWith(page, { players: people('Ana', 'Ben') }, '/new');
  expect(await setup(page)).toEqual(['maxDownUp', 'standard', '10', '20 rounds']);
  await page.getByLabel('Round order').selectOption('upDown');
  await button(page, 'Fewer cards').click();
  expect(await setup(page)).toEqual(['upDown', 'standard', '9', '17 rounds']);
  await expect(page.getByText('10 plus your bid')).toBeVisible();
  await page.getByLabel('Scoring').selectOption('simple');
  await expect(page.getByText('Miss: nothing')).toBeVisible();
});

test('the cards follow the deck limit, and come back when there is room', async ({ page }) => {
  await openWith(page, { players: people('Ana', 'Ben', 'Cal', 'Dee', 'Eli', 'Finn') }, '/new');
  for (const name of ['Ana', 'Ben', 'Cal', 'Dee']) await button(page, name).click();
  expect((await setup(page))[2]).toBe('10');
  for (const name of ['Eli', 'Finn']) await button(page, name).click();
  expect((await setup(page)).slice(2)).toEqual(['8', '16 rounds. 8 is the most for 6 players']);
  await button(page, 'More cards').click();
  expect((await setup(page))[2]).toBe('8');
  for (const name of ['Eli', 'Finn']) await button(page, name).click();
  expect((await setup(page)).slice(2)).toEqual(['10', '20 rounds']);
  for (let i = 0; i < 12; i++) await button(page, 'Fewer cards').click();
  expect((await setup(page)).slice(2)).toEqual(['1', '2 rounds']);
});

test('the next game starts from the last choices', async ({ page }) => {
  await openWith(page, { players: people('Ana', 'Ben') }, '/new');
  await page.getByLabel('Round order').selectOption('down');
  await page.getByLabel('Scoring').selectOption('hybrid');
  await button(page, 'More cards').click();
  for (const name of ['Ana', 'Ben']) await button(page, name).click();
  await button(page, 'Start with 2 players').click();
  const { order, scoring, maxCards } = (await saved(page)).current;
  expect([order, scoring, maxCards]).toEqual(['down', 'hybrid', 11]);
  await openWith(page, { current: null, drafts: {} }, '/new');
  await page.reload();
  expect(await setup(page)).toEqual(['down', 'hybrid', '11', '11 rounds']);
});

test('the top seat deals first', async ({ page }) => {
  await openWith(page, { players: people('Ana', 'Ben') }, '/new');
  for (const name of ['Ben', 'Ana']) await button(page, name).click();
  await expect(page.locator('.seats li').first()).toContainText('Deals first');
  await expect(page.getByText('Deals first')).toHaveCount(1);
});

test('same as last game picks those players in that order', async ({ page }) => {
  await openWith(page, { players: people('Ana', 'Ben', 'Cal') }, '/new');
  await expect(page.getByRole('button', { name: /as last game/ })).toHaveCount(0);
  await openWith(page, { games: [finished(['cal', 'ana'])] }, '/new');
  await page.reload();
  await button(page, 'Same 2 as last game').click();
  expect(await seats(page)).toEqual(['Cal', 'Ana']);
});

test('arrows change the order, keep focus, and the game keeps the order', async ({ page }) => {
  await openWith(page, { players: people('Ana', 'Ben', 'Cal') }, '/new');
  for (const name of ['Ana', 'Ben', 'Cal']) await button(page, name).click();
  await button(page, 'Move Cal up').click();
  await button(page, 'Move Cal up').focus(); // Safari doesn't focus a button that is tapped
  await page.keyboard.press('Enter');
  expect(await seats(page)).toEqual(['Cal', 'Ana', 'Ben']);
  await expect(button(page, 'Move Cal up')).toBeFocused();
  await button(page, 'Start with 3 players').click();
  expect((await saved(page)).current.playerIds).toEqual(['cal', 'ana', 'ben']);
});

test('dragging a name changes the order', async ({ page }) => {
  await openWith(page, { players: people('Ana', 'Ben', 'Cal') }, '/new');
  for (const name of ['Ana', 'Ben', 'Cal']) await button(page, name).click();
  const item = name => page.locator(`[data-name="${name}"]`);
  await item('Cal').scrollIntoViewIfNeeded();
  const from = await item('Ana').locator('.grip').boundingBox(), to = await item('Cal').boundingBox();
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, to.y + to.height - 4, { steps: 8 });
  await page.mouse.up();
  expect(await seats(page)).toEqual(['Ben', 'Cal', 'Ana']);
});

test('dragging works by touch', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium can send real touches in a test');
  await openWith(page, { players: people('Ana', 'Ben', 'Cal') }, '/new');
  for (const name of ['Ana', 'Ben', 'Cal']) await button(page, name).click();
  await page.locator('[data-name="Cal"]').scrollIntoViewIfNeeded();
  const from = await page.locator('[data-name="Ana"] .grip').boundingBox(), to = await page.locator('[data-name="Cal"]').boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: from.x + 20, y }] });
  await touch('touchStart', from.y + 20);
  for (let i = 1; i <= 8; i++) await touch('touchMove', from.y + 20 + (to.y + to.height - 24 - from.y) * i / 8);
  await touch('touchEnd');
  expect(await seats(page)).toEqual(['Ben', 'Cal', 'Ana']);
});

const underWay = { players: people('Ana', 'Ben'), current: game('now', ['ana', 'ben'], [round({ ana: [4, 4], ben: [5, 6] })]) };

test('starting over a game in progress asks what to do with it', async ({ page }) => {
  await openWith(page, underWay, '/new');
  await expect(page.getByText('still going, on round 2')).toBeVisible();
  for (const name of ['Ana', 'Ben']) await button(page, name).click();
  await button(page, 'Start with 2 players').click();
  await expect(page.getByText('You’ve played 1 of 20 rounds. Save it, and Ana wins with 14.')).toBeVisible();
  await button(page, 'Keep that game').click();
  expect((await saved(page)).current.id).toBe('now');
  await button(page, 'Start with 2 players').click();
  await button(page, 'Discard it and start').click();
  await expect(page).toHaveURL(/#\/round\/1$/);
  const s = await saved(page);
  expect([s.current.rounds, s.games]).toEqual([[], []]);
});
test('the other game can be saved on the way into a new one', async ({ page }) => {
  await openWith(page, underWay, '/new');
  for (const name of ['Ana', 'Ben']) await button(page, name).click();
  await button(page, 'Start with 2 players').click();
  await button(page, 'Save it to History and start').click();
  await expect(page).toHaveURL(/#\/round\/1$/);
  const s = await saved(page);
  expect([s.current.rounds, s.games.map(g => [g.id, g.rounds.length])]).toEqual([[], [['now', 1]]]);
});
test('New game offers the way back to a game in progress', async ({ page }) => {
  await openWith(page, underWay, '/new');
  await button(page, 'Go back to it').click();
  await expect(page).toHaveURL(/#\/game$/);
});

test('home offers the game in progress', async ({ page }) => {
  await openWith(page, underWay);
  await expect(page.getByRole('region', { name: 'Game in progress' })).toContainText('Round 2 of 20Ana leads with 14');
  await button(page, 'Continue').click();
  await expect(page).toHaveURL(/#\/game$/);
});

test('every screen has a way up, and the phone’s Back button agrees', async ({ page }) => {
  const state = { ...underWay, games: [finished(['ana', 'ben'])] };
  await openWith(page, state);
  const ways = [['/new', 'Back', ''], ['/players', 'Back', ''], ['/history', 'Back', ''], ['/backup', 'Back', ''], ['/game', 'Home', ''],
    ['/round/1', 'Back', '/game'], ['/round/2', 'Back', '/game'], ['/players/ana', 'Back', '/players'], ['/history/g1', 'Back', '/history'], ['/history/g1/round/1', 'Back', '/history/g1']];
  for (const [path, label, parent] of ways) {
    await openApp(page, path);
    await page.locator('.top').getByRole('button', { name: label, exact: true }).click();
    await expect(page, path).toHaveURL(new RegExp(`#/?${parent}$`));
  }
  await openApp(page);
  await button(page, 'Continue').click();
  await button(page, 'Home').click();
  await page.getByRole('link', { name: /^Players/ }).click();
  await page.getByRole('link', { name: /^Ana/ }).click();
  await page.goBack();
  await expect(page).toHaveURL(/#\/players$/);
  await page.goBack();
  await expect(button(page, 'Continue')).toBeVisible();
});

test('boxes with a question are only as tall as they need to be', async ({ page }) => {
  await openWith(page, { players: people('Ana') }, '/players/ana');
  await button(page, 'Edit').click();
  await button(page, 'Delete Ana').click();
  expect(await page.locator('dialog').evaluate(d => d.getBoundingClientRect().bottom - d.lastElementChild.getBoundingClientRect().bottom)).toBeLessThan(30);
});

test('the screen is kept awake, again after coming back to the app', async ({ page }) => {
  await page.addInitScript(() => {
    window.asked = [];
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async kind => { window.asked.push(kind); return {}; } } });
  });
  await openApp(page);
  await expect.poll(() => page.evaluate(() => window.asked)).toEqual(['screen']);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => page.evaluate(() => window.asked)).toEqual(['screen', 'screen']);
});

test('players can be renamed, hidden, brought back and deleted', async ({ page }) => {
  await openWith(page, { players: people('Ana', 'Ben', 'Cal'), games: [finished(['ana', 'ben'])] }, '/players');
  await page.getByRole('link', { name: /^Ana/ }).click();
  await button(page, 'Edit').click();
  await page.getByLabel('Name').fill('BEN');
  await button(page, 'Save name').click();
  await expect(page.getByText('Ben is already on the list')).toBeVisible();
  await page.getByLabel('Name').fill('Annie');
  await button(page, 'Save name').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Annie' })).toBeVisible();
  await expect(page.getByText('can’t be deleted')).toBeVisible();
  await button(page, 'Hide from New game').click();
  await openApp(page, '/new');
  await expect(button(page, 'Annie')).toHaveCount(0);
  await openApp(page, '/players');
  await page.getByRole('link', { name: /^Annie/ }).click();
  await button(page, 'Edit').click();
  await button(page, 'Bring back to New game').click();
  await openApp(page, '/players/cal');
  await button(page, 'Edit').click();
  await button(page, 'Delete Cal').click();
  await button(page, 'Delete').click();
  await expect(page).toHaveURL(/#\/players$/);
  expect((await saved(page)).players.map(p => [p.name, p.hidden])).toEqual([['Annie', false], ['Ben', false]]);
});

test('awkward names show exactly and fit a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const names = ['W'.repeat(40), '<b>x</b>', 'Zoë 🎲'];
  const players = names.map((name, i) => ({ id: 'p' + i, name, hidden: false }));
  await openWith(page, { players, games: [finished(['p0', 'p1', 'p2'])] }, '/new');
  for (const name of names) await button(page, name).click();
  expect(await seats(page)).toEqual(names);
  expect(await noSideways(page)).toBe(true);
  for (const path of ['/', '/players', '/players/p0']) {
    await openApp(page, path);
    expect([path, await noSideways(page), await smallTargets(page)]).toEqual([path, true, []]);
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(names[0]);
});

test('a failed save warns until one works', async ({ page }) => {
  await page.addInitScript(() => {
    const real = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a) { if (window.broken) throw new DOMException('full', 'QuotaExceededError'); return real.apply(this, a); };
  });
  await openWith(page, { players: people('Ana', 'Ben') }, '/players/ana');
  await page.evaluate(() => { window.broken = true; });
  await button(page, 'Edit').click();
  await button(page, 'Hide from New game').click();
  const warning = page.getByRole('alert').getByText('Not saved');
  await expect(warning).toBeVisible();
  await button(page, 'Try again').click();
  await expect(page.getByText('Still can’t save')).toBeVisible();
  await expect(warning).toBeVisible();
  await page.evaluate(() => { window.broken = false; });
  await button(page, 'Try again').click();
  await expect(warning).toHaveCount(0);
  expect((await saved(page)).players[0].hidden).toBe(true);
});

test('an unknown address goes home', async ({ page }) => {
  await openApp(page, '/nowhere');
  await expect(button(page, 'New game')).toBeVisible();
});

test('a garbled address goes home', async ({ page }) => {
  await page.goto('/#/%E0%A4%A');
  await expect(button(page, 'New game')).toBeVisible();
});

test('leaving with a question open drops the question', async ({ page }) => {
  await openWith(page, { players: people('Ana'), games: [] }, '/players');
  await page.getByRole('link', { name: /^Ana/ }).click();
  await button(page, 'Edit').click();
  await button(page, 'Delete Ana').click();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Players' })).toBeVisible();
  await expect(page.locator('dialog')).toHaveCount(0);
  expect((await saved(page)).players.length).toBe(1);
});

// Some browsers paint their own light box over ours, which hides the white words.
test('dropdowns are painted dark behind their white words', async ({ page }) => {
  await openWith(page, { players: people('Ana', 'Ben'), games: [finished(['ana', 'ben'])] }, '/new');
  const brightest = async select => {
    const png = (await select.screenshot()).toString('base64');
    return page.evaluate(async src => {
      const i = new Image(); i.src = src; await i.decode();
      const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d');
      c.drawImage(i, 0, 0);
      return Math.max(...[0.15, 0.85].flatMap(y => [0.5, 0.7].map(x => Math.max(...c.getImageData(Math.round(i.width * x), Math.round(i.height * y), 1, 1).data.slice(0, 3)))));
    }, 'data:image/png;base64,' + png);
  };
  for (const label of ['Round order', 'Scoring']) expect(await brightest(page.getByLabel(label)), label).toBeLessThan(90);
  await openApp(page, '/history');
  expect(await brightest(page.getByLabel('Player'))).toBeLessThan(90);
});
