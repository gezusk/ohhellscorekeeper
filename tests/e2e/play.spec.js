import { test, expect } from '@playwright/test';
import { openWith, openApp, saved, people, player, game, round, draft, noSideways, smallTargets } from './helpers.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const row = (page, name) => page.getByRole('region', { name, exact: true });
const open = (page, name) => row(page, name).getByRole('button').first().click();
const tap = (page, name, label) => row(page, name).getByRole('button', { name: String(label), exact: true }).click();
const enter = async (page, entries) => { for (const [name, n] of Object.entries(entries)) await tap(page, name, n); };
const shown = (page, name) => row(page, name).locator('.pts');
const bar = page => page.locator('.bar');
const order = page => page.getByRole('region').evaluateAll(all => all.map(x => x.getAttribute('aria-label')));
const board = page => page.getByRole('list', { name: 'Total scores' }).getByRole('listitem').evaluateAll(all => all.map(x => `${x.dataset.name} ${x.querySelector('.tot').textContent}`));
const four = people('Ana', 'Ben', 'Cal', 'Dee'), ids = four.map(p => p.id);
const row4 = (...all) => Object.fromEntries(ids.map((id, i) => [id, all[i]]));
const playing = (rounds = [], more = {}, drafts = {}) => ({ players: four, current: game('now', ids, rounds, more), drafts });

// Three rounds of a 20-round game: Ana 36, Ben 28, Cal 26, Dee 17. Round 4 has 7 cards and Dee deals.
const three = [
  round(row4([3, 3], [2, 2], [3, 2], [1, 3])),
  round(row4([2, 2], [4, 3], [2, 2], [2, 2])),
  round(row4([1, 1], [3, 3], [2, 2], [3, 2])),
];
const roundFour = round(row4([2, 2], [3, 2], [0, 0], [3, 3]));
const bids = row4([2, null], [3, null], [0, null], [3, null]);
// Two one-card rounds, and both players on 11.
const tied = { players: people('Ana', 'Ben'), current: game('now', ['ana', 'ben'], [round({ ana: [1, 1], ben: [1, 0] }), round({ ana: [1, 0], ben: [1, 1] })], { maxCards: 1 }) };

test('bids start left of the dealer, and one tap moves to the next player', async ({ page }) => {
  await openWith(page, playing(three.slice(0, 2)), '/round/3');
  expect(await order(page)).toEqual(['Dee', 'Ana', 'Ben', 'Cal']);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Round 38 cards. Cal deals');
  await expect(row(page, 'Cal').getByText('Dealer', { exact: true })).toBeVisible();
  await expect(page.getByText('Dealer', { exact: true })).toHaveCount(1);
  await expect(row(page, 'Dee').getByRole('button', { name: '8', exact: true })).toBeVisible();
  await expect(row(page, 'Dee').getByRole('button', { name: '9', exact: true })).toHaveCount(0);
  await tap(page, 'Dee', 3);
  await expect(shown(page, 'Dee')).toHaveText('3');
  await expect(row(page, 'Ana').getByRole('button', { name: '3', exact: true })).toBeVisible();
  await expect(bar(page)).toContainText('Ana, Ben and Cal still need a bid');
  await expect(bar(page)).toContainText('3 of 8tricks bid');
});

test('the next player without a bid opens, skipping those who have one', async ({ page }) => {
  await openWith(page, playing(three), '/round/4');
  await open(page, 'Ben');
  await tap(page, 'Ben', 1);
  await open(page, 'Ana');
  await tap(page, 'Ana', 2);
  await expect(row(page, 'Cal').getByRole('button').first()).toHaveAttribute('aria-expanded', 'true');
});

test('the dealer’s forbidden bid is crossed out', async ({ page }) => {
  await openWith(page, playing(three), '/round/4');
  await enter(page, { Ana: 2, Ben: 3, Cal: 0 });
  await expect(row(page, 'Dee').getByRole('button', { name: '2, not allowed' })).toBeDisabled();
  await expect(row(page, 'Dee').getByRole('button', { name: /not allowed/ })).toHaveCount(1);
  await expect(page.getByText('Dee can’t bid 2. The bids can’t add up to 7.')).toBeVisible();
  await enter(page, { Dee: 3 });
  await expect(bar(page)).toContainText('1 more bid than there are tricks');
});

test('when the bids are already over, the dealer can bid anything', async ({ page }) => {
  await openWith(page, playing(three), '/round/4');
  await enter(page, { Ana: 4, Ben: 4, Cal: 0 });
  await expect(page.getByText('The bids are already over 7, so Dee can bid anything.')).toBeVisible();
  await expect(row(page, 'Dee').getByRole('button', { name: /not allowed/ })).toHaveCount(0);
});

test('a changed bid that breaks the dealer rule says so and stops the round', async ({ page }) => {
  await openWith(page, playing(three), '/round/4');
  await enter(page, { Ana: 2, Ben: 3, Cal: 0, Dee: 3 });
  await open(page, 'Ana');
  await tap(page, 'Ana', 1);
  await expect(page.getByText('The bids add up to 7, the same as the cards. Dee dealt, so Dee needs a different bid.')).toBeVisible();
  await expect(row(page, 'Dee').getByRole('button', { name: '3, not allowed' })).toBeVisible();
  await expect(button(page, 'Play the round')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Play the round').click({ force: true });
  await expect(button(page, 'Play the round')).toBeVisible();
  await tap(page, 'Dee', 0);
  await button(page, 'Play the round').click();
  await expect(button(page, 'Save round')).toBeVisible();
});

test('playing before everyone has bid opens whoever is missing', async ({ page }) => {
  await openWith(page, playing(three), '/round/4');
  await tap(page, 'Ana', 2);
  await open(page, 'Dee');
  await button(page, 'Play the round').click({ force: true });
  await expect(page.locator('#toasts')).toContainText('Ben still needs a bid');
  await expect(row(page, 'Ben').getByRole('button').first()).toHaveAttribute('aria-expanded', 'true');
});

test('a round where everyone makes it is eight taps and two buttons', async ({ page }) => {
  await openWith(page, { ...playing([]), current: game('now', ids, [], { order: 'up', maxCards: 1 }) }, '/round/1');
  await enter(page, { Ben: 0, Cal: 0, Dee: 0 });
  await tap(page, 'Ana', 0);
  await button(page, 'Play the round').click();
  for (const name of ['Ben', 'Cal', 'Dee']) await tap(page, name, 'Made it: 0');
  await tap(page, 'Ana', 1);
  await button(page, 'Save round').click();
  expect(await board(page)).toEqual(['Ben 10', 'Cal 10', 'Dee 10', 'Ana 1']);
});

test('tricks show points as they go in, and have to add up', async ({ page }) => {
  await openWith(page, playing(three, {}, { 3: draft('tricks', bids) }), '/round/4');
  await tap(page, 'Ana', 'Made it: 2');
  await expect(shown(page, 'Ana')).toHaveText('+12');
  await expect(row(page, 'Ana')).toContainText('Bid 2, took 2');
  await tap(page, 'Ben', 1);
  await expect(shown(page, 'Ben')).toHaveText('+1');
  await enter(page, { Cal: 'Made it: 0', Dee: 'Made it: 3' });
  await expect(bar(page)).toContainText('1 trick left over');
  await expect(bar(page)).toContainText('6 of 7tricks taken');
  await expect(button(page, 'Save round')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Save round').click({ force: true });
  await open(page, 'Ben');
  await tap(page, 'Ben', 3);
  await expect(bar(page)).toContainText('1 trick too many');
  await button(page, 'Save round').click({ force: true });
  expect((await saved(page)).current.rounds).toHaveLength(3);
});

test('going back to change bids keeps the tricks', async ({ page }) => {
  await openWith(page, playing(three, {}, { 3: draft('tricks', row4([2, 2], [3, 2], [0, null], [3, null])) }), '/round/4');
  await button(page, 'Change bids').click();
  await expect(shown(page, 'Ben')).toHaveText('3');
  await open(page, 'Ben');
  await tap(page, 'Ben', 4);
  await button(page, 'Play the round').click();
  await expect(row(page, 'Ana')).toContainText('Bid 2, took 2');
  await expect(row(page, 'Ben')).toContainText('Bid 4, took 2');
  await expect(row(page, 'Cal').getByRole('button').first()).toHaveAttribute('aria-expanded', 'true');
});

for (const [what, phase, entries, check] of [
  ['bids', 'bids', row4([2, null], [3, null], [null, null], [null, null]), { Ana: '2', Ben: '3', Cal: '–' }],
  ['tricks', 'tricks', row4([2, 2], [3, 1], [0, null], [3, null]), { Ana: '+12', Ben: '+1', Cal: '–' }],
]) {
  test(`half-entered ${what} survive Back, Home, the phone’s Back button and closing the app`, async ({ page }) => {
    await openWith(page, playing(three, {}, { 3: draft(phase, entries) }), '/game');
    const look = async () => {
      for (const [name, text] of Object.entries(check)) await expect(shown(page, name)).toHaveText(text);
      await expect(button(page, phase === 'bids' ? 'Play the round' : 'Save round')).toBeVisible();
    };
    await button(page, 'Continue round 4').click();
    await look();
    await button(page, 'Back').click();
    await button(page, 'Home').click();
    await button(page, 'Continue').click();
    await button(page, 'Continue round 4').click();
    await look();
    await page.goBack();
    await expect(page).toHaveURL(/#\/game$/);
    await button(page, 'Continue round 4').click();
    await look();
    await page.reload();
    await look();
  });
}

test('saving goes to total scores, with the round and the next dealer', async ({ page }) => {
  await openWith(page, playing(three, {}, { 3: draft('tricks', row4([2, 2], [3, 2], [0, 0], [3, 3])) }), '/round/4');
  await button(page, 'Save round').click();
  await expect(page).toHaveURL(/#\/game$/);
  await expect(page.locator('#toasts')).toHaveText('Round 4 saved');
  expect(await board(page)).toEqual(['Ana 48', 'Cal 36', 'Ben 30', 'Dee 30']);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Total scoresAfter round 4 of 20');
  await expect(page.getByRole('listitem').filter({ hasText: 'Deals round 5' })).toHaveAttribute('data-name', 'Ana');
  await expect(page.locator('[data-name=Ben]')).toContainText('Bid 3, took 2, +2');
  await expect(page.locator('[data-name=Cal]')).toContainText('Bid 0, took 0, +10');
  await button(page, 'Enter round 5').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Round 5');
});

test('a new game’s total scores say how long it is', async ({ page }) => {
  await openWith(page, playing(), '/game');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Total scoresNo rounds yet, 20 to play');
  await expect(page.getByRole('listitem').filter({ hasText: 'Deals round 1' })).toHaveAttribute('data-name', 'Ana');
  await expect(button(page, 'Undo last round')).toHaveCount(0);
});

test('undo last round reopens it as it was, until the next round has bids', async ({ page }) => {
  await openWith(page, playing([...three, roundFour]), '/game');
  await button(page, 'Undo last round').click();
  await expect(page).toHaveURL(/#\/round\/4$/);
  await expect(shown(page, 'Ana')).toHaveText('+12');
  await button(page, 'Save round').click();
  await button(page, 'Enter round 5').click();
  await tap(page, 'Ben', 2);
  await button(page, 'Back').click();
  await expect(button(page, 'Continue round 5')).toBeVisible();
  await expect(button(page, 'Undo last round')).toHaveCount(0);
});

test('fixing a saved round changes the totals and leaves the new round alone', async ({ page }) => {
  await openWith(page, playing(three, {}, { 3: draft('bids', row4([2, null], [null, null], [null, null], [null, null])) }), '/game');
  const first = page.getByRole('button', { name: /^Round 1/ });
  await expect(first).toHaveText('Round 1, 10 cards2 made it');
  await first.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Round 110 cards. Ana dealt');
  await expect(bar(page)).toContainText('Nothing changed yet');
  await open(page, 'Cal');
  await tap(page, 'Cal', 'Made it: 3');
  await expect(bar(page)).toContainText('1 trick too many');
  await open(page, 'Dee');
  await tap(page, 'Dee', 2);
  await button(page, 'Back').click();
  await expect(first).toContainText('Round 1, changes not saved');
  expect(await board(page)).toEqual(['Ana 36', 'Ben 28', 'Cal 26', 'Dee 17']);
  await page.reload();
  await first.click();
  await expect(shown(page, 'Cal')).toHaveText('+13');
  await button(page, 'Save changes').click();
  await expect(page.locator('#toasts')).toHaveText('Round 1 updated');
  expect(await board(page)).toEqual(['Cal 37', 'Ana 36', 'Ben 28', 'Dee 16']);
  await button(page, 'Continue round 4').click();
  await expect(shown(page, 'Ana')).toHaveText('2');
});

test('a saved round’s bids can be fixed too', async ({ page }) => {
  await openWith(page, playing(three), '/round/1');
  await button(page, 'Change bids').click();
  await open(page, 'Cal');
  await tap(page, 'Cal', 2);
  await button(page, 'Back to tricks').click();
  await button(page, 'Save changes').click();
  expect(await board(page)).toEqual(['Ana 36', 'Cal 36', 'Ben 28', 'Dee 17']);
});

test('changes to a saved round can be dropped', async ({ page }) => {
  await openWith(page, playing(three), '/round/1');
  await expect(button(page, 'Drop changes')).toHaveCount(0);
  await open(page, 'Ben');
  await tap(page, 'Ben', 0);
  await button(page, 'Drop changes').click();
  await expect(page).toHaveURL(/#\/game$/);
  expect(await board(page)).toEqual(['Ana 36', 'Ben 28', 'Cal 26', 'Dee 17']);
  expect((await saved(page)).drafts).toEqual({});
});

test('Quit is on the game’s screens until every round is played', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openWith(page, playing(three), '/game');
  for (const path of ['/game', '/round/4', '/round/1']) {
    await openApp(page, path);
    const boxes = await page.locator('.top').evaluate(top => [...top.children].map(x => x.getBoundingClientRect()).map(r => [r.left, r.right, r.top + r.height / 2]));
    expect(boxes, path).toHaveLength(4);
    const [back, title, rules, quit] = boxes;
    expect(back[1] <= title[0] && title[1] <= rules[0] && rules[1] <= quit[0] && Math.max(...boxes.map(b => b[2])) - Math.min(...boxes.map(b => b[2])) < 4, path).toBe(true);
    await expect(button(page, 'Quit this game')).toHaveText('Quit');
  }
  await openWith(page, tied, '/game');
  for (const path of ['/game', '/round/1']) {
    await openApp(page, path);
    await expect(button(page, 'Quit this game')).toHaveCount(0);
  }
});

const half = playing([...three, roundFour], {}, { 4: draft('bids', row4([null, null], [2, null], [null, null], [null, null])) });

test('quitting says what is kept and dropped, and Keep playing changes nothing', async ({ page }) => {
  await openWith(page, { ...half, drafts: { ...half.drafts, 0: draft('tricks', row4([3, 3], [2, 2], [3, 3], [1, 2])) } }, '/game');
  const before = await saved(page);
  await button(page, 'Quit this game').click();
  await expect(page.getByRole('dialog', { name: 'Quit this game?' }).locator('p')).toHaveText(
    'You’ve played 4 of 20 rounds. Save it, and Ana wins with 48. What’s entered for round 5 is dropped. Your unsaved changes to round 1 are dropped.');
  await button(page, 'Keep playing').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await saved(page)).toEqual(before);
});

test('quitting can save the game to History early', async ({ page }) => {
  await openWith(page, half, '/round/5');
  await button(page, 'Quit this game').click();
  await button(page, 'Save to History').click();
  await expect(page).toHaveURL(/#\/history\/now$/);
  await expect(page.locator('#toasts')).toHaveText('Game saved to History');
  const s = await saved(page);
  expect([s.current, s.drafts, s.games.length, s.games[0].rounds.length]).toEqual([null, {}, 1, 4]);
});

test('quitting can discard the game', async ({ page }) => {
  await openWith(page, half, '/round/5');
  await button(page, 'Quit this game').click();
  await button(page, 'Discard it, and delete 4 rounds').click();
  await expect(button(page, 'New game')).toBeVisible();
  await expect(button(page, 'Continue')).toHaveCount(0);
  await expect(page.locator('#toasts')).toHaveText('Game discarded');
  const s = await saved(page);
  expect([s.current, s.drafts, s.games]).toEqual([null, {}, []]);
});

test('quitting before any round is saved doesn’t offer to save', async ({ page }) => {
  await openWith(page, playing(), '/round/1');
  await tap(page, 'Ben', 2);
  await button(page, 'Quit this game').click();
  await expect(page.getByRole('dialog')).toContainText('No rounds are saved yet');
  await expect(button(page, 'Save to History')).toHaveCount(0);
  await button(page, 'Discard it').click();
  await expect(button(page, 'New game')).toBeVisible();
});

test('after the last round, everyone tied for the lead is named, and Finish game files it', async ({ page }) => {
  await openWith(page, tied, '/game');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ana and Ben share the winAfter round 2 of 2');
  await expect(page.getByText(/Deals round/)).toHaveCount(0);
  await openApp(page, '/round/3');
  await expect(page).toHaveURL(/#\/game$/);
  await button(page, 'Finish game').click();
  await expect(page).toHaveURL(/#\/history\/now$/);
  const s = await saved(page);
  expect([s.current, s.games[0].rounds.length, s.settings.finishedSinceBackup]).toEqual([null, 2, 1]);
});

test('finishing with a fix that isn’t saved asks first', async ({ page }) => {
  await openWith(page, { ...tied, drafts: { 0: draft('tricks', { ana: [1, 0], ben: [1, 1] }) } }, '/game');
  await button(page, 'Finish game').click();
  await expect(page.getByRole('dialog')).toContainText('Your changes to round 1 aren’t saved. Finishing drops them.');
  await button(page, 'Go back').click();
  expect((await saved(page)).current.id).toBe('now');
  await button(page, 'Finish game').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Finish game' }).click();
  await expect(page).toHaveURL(/#\/history\/now$/);
});

for (const [scoring, name, totals] of [
  ['standard', 'Standard', ['Ana 34', 'Ben 16']], ['simple', 'Simple', ['Ana 30', 'Ben 10']],
  ['highStakes', 'High Stakes', ['Ana 30', 'Ben 8']], ['hybrid', 'Hybrid', ['Ana 33', 'Ben 13']],
]) {
  test(`a whole game with ${name} scoring`, async ({ page }) => {
    await openWith(page, { players: people('Ana', 'Ben'), settings: { last: { order: 'down', scoring, maxCards: 4 } } }, '/new');
    for (const who of ['Ana', 'Ben']) await button(page, who).click();
    await button(page, 'Start with 2 players').click();
    const played = [[{ Ben: 1, Ana: 2 }, { Ben: 1, Ana: 3 }], [{ Ana: 0, Ben: 2 }, { Ana: 0, Ben: 3 }], [{ Ben: 1, Ana: 0 }, { Ben: 2, Ana: 0 }], [{ Ana: 1, Ben: 1 }, { Ana: 1, Ben: 0 }]];
    for (const [i, [bid, took]] of played.entries()) {
      if (i) await button(page, `Enter round ${i + 1}`).click();
      await enter(page, bid);
      await button(page, 'Play the round').click();
      await enter(page, took);
      await button(page, 'Save round').click();
    }
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ana wins');
    expect(await board(page)).toEqual(totals);
    await button(page, 'Finish game').click();
    expect((await saved(page)).games).toHaveLength(1);
  });
}

const crowd = ['W'.repeat(40), '<b>x</b>', 'Cal', 'Dee', 'Eli', 'Finn', 'Gus', 'Hana', 'Ivy', 'Jo'].map((name, i) => ({ ...player(name), id: 'p' + i }));
for (const [what, players, maxCards] of [['two players with 26 cards', crowd.slice(0, 2), 26], ['ten players', crowd, 5]]) {
  test(`${what} fit a narrow phone, with the main button and the open numbers in view`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const all = players.map(p => p.id);
    const opened = Object.fromEntries(all.map(id => [id, [1, null]]));
    for (const phase of ['bids', 'tricks']) {
      await openWith(page, { players, current: game('now', all, [], { order: 'down', maxCards }), drafts: phase === 'bids' ? {} : { 0: draft('tricks', opened) } }, '/round/1');
      await page.reload();
      for (const id of [...all.slice(1), all[0]]) {
        const { name } = players.find(p => p.id === id);
        await expect(row(page, name).locator('.pad')).toBeVisible();
        expect([name, await noSideways(page), await smallTargets(page)]).toEqual([name, true, []]);
        const [nums, bar, top] = await page.evaluate(() => ['.nums', '.bar', '.top'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom]; }));
        expect(nums[0] >= top[1] - 1 && nums[1] <= bar[0] + 1, `${phase}, ${name}: numbers between ${top[1]} and ${bar[0]}: ${nums}`).toBe(true);
        expect(bar[1]).toBeLessThanOrEqual(741);
        await tap(page, name, phase === 'bids' ? 1 : 0);
      }
    }
    await openApp(page, '/game');
    expect([await noSideways(page), await smallTargets(page)]).toEqual([true, []]);
  });
}

test('game pages with no game go home', async ({ page }) => {
  for (const path of ['/game', '/round/1']) {
    await openApp(page, path);
    await expect(button(page, 'New game')).toBeVisible();
  }
  await openWith(page, playing(), '/round/7');
  await page.reload();
  await expect(button(page, 'Enter round 1')).toBeVisible();
});

test('two windows on the same round keep each other’s bids', async ({ page, context }) => {
  await openWith(page, playing(three), '/round/4');
  await tap(page, 'Ana', 2);
  const other = await context.newPage();
  await openApp(other, '/round/4');
  await tap(other, 'Ben', 3);
  await expect(shown(page, 'Ben')).toHaveText('3');
  await open(page, 'Cal');
  await tap(page, 'Cal', 1);
  await expect(shown(other, 'Cal')).toHaveText('1');
  await expect(shown(other, 'Ana')).toHaveText('2');
});
