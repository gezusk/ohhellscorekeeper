import { test } from 'node:test';
import { deepStrictEqual as eq } from 'node:assert/strict';
import { calcScore, genRounds } from '../fixtures/original-rules.js';
import {
  STYLES, ORDERS, points, schedule, maxCardsFor, cardsIn, dealer, bidOrder, forbiddenBid, checkRound, totals, standings, winners, isComplete,
} from '../../js/scoring.js';

const FOUR = ['ana', 'ben', 'cal', 'dee'];
const round = (ids, ...pairs) => ({ entries: Object.fromEntries(pairs.map(([bid, tricks], i) => [ids[i], { bid, tricks }])) });
const game = (playerIds = FOUR, more = {}) => ({ id: 'g', scoring: 'standard', order: 'maxDownUp', maxCards: 10, playerIds, startedAt: '', finishedAt: null, rounds: [], ...more });

const examples = { // bid, tricks: Standard, Simple, High Stakes, Hybrid
  '2 2': [12, 10, 12, 12], '0 0': [10, 10, 10, 10], '3 1': [1, 0, -2, -1], '1 4': [4, 0, -3, 1],
};
for (const [pair, expected] of Object.entries(examples)) {
  test(`points for bid and tricks ${pair}`, () => {
    const [bid, tricks] = pair.split(' ').map(Number);
    eq(['standard', 'simple', 'highStakes', 'hybrid'].map(style => points(style, bid, tricks)), expected);
  });
}
test('every score matches the app this replaces', () => {
  const old = { standard: 'STANDARD', simple: 'SIMPLE', highStakes: 'HIGH_STAKES', hybrid: 'HYBRID' };
  eq(Object.keys(STYLES), Object.keys(old));
  for (const style of Object.keys(old)) for (let bid = 0; bid <= 26; bid++) for (let tricks = 0; tricks <= 26; tricks++) {
    eq([style, bid, tricks, points(style, bid, tricks)], [style, bid, tricks, calcScore(bid, tricks, old[style]) + 0]);
  }
});

test('the round orders with 4 cards', () => eq(Object.fromEntries(Object.keys(ORDERS).map(o => [o, schedule(o, 4).join(' ')])), {
  maxDownUp: '4 3 2 1 1 2 3 4', upDown: '1 2 3 4 3 2 1', up: '1 2 3 4', down: '4 3 2 1', upMaxDown: '1 2 3 4 4 3 2 1',
}));
test('every round order matches the app this replaces', () => {
  const old = { maxDownUp: 'MAX_DOWN_UP', upDown: 'ONE_UP_DOWN', up: 'ONE_UP', down: 'MAX_DOWN', upMaxDown: 'ONE_UP_MAX_DOWN' };
  for (const [order, mode] of Object.entries(old)) for (let max = 1; max <= 26; max++) eq([order, schedule(order, max)], [order, genRounds(max, mode)]);
});
test('styles and orders have the names people know', () => {
  eq(Object.values(STYLES).map(s => s.name), ['Standard', 'Simple', 'High Stakes', 'Hybrid']);
  eq(Object.values(ORDERS).map(o => o.name), ['Max → 1 → 1 → Max', '1 → Max → 1', '1 → Max', 'Max → 1', '1 → Max → Max → 1']);
  for (const s of Object.values(STYLES)) eq(typeof s.rule, 'string');
});

test('the deck limits the cards', () => eq([2, 4, 6, 10, 52, 60].map(maxCardsFor), [26, 13, 8, 5, 1, 1]));
test('the top seat deals first, and the deal passes down the list', () => {
  eq([0, 3, 4].map(i => dealer(game(), i)), ['ana', 'dee', 'ana']);
  eq([0, 3, 10].map(i => cardsIn(game(), i)), [10, 7, 1]);
});
test('bidding starts left of the dealer and ends with the dealer', () => {
  eq(bidOrder(game(), 3), ['ana', 'ben', 'cal', 'dee']);
  eq(bidOrder(game(), 0), ['ben', 'cal', 'dee', 'ana']);
  eq(bidOrder(game(['ana', 'ben']), 1), ['ana', 'ben']);
});
test('the forbidden bid would make the bids equal the cards', () => {
  eq([forbiddenBid(7, [2, 3, 0]), forbiddenBid(7, [4, 3, 0]), forbiddenBid(3, [2, 2])], [2, 0, null]);
});

const check = (...pairs) => checkRound(game(), 3, round(FOUR, ...pairs)); // 7 cards, Dee deals
test('a correct round has no problems', () => eq(check([2, 2], [3, 2], [0, 0], [1, 3]), []));
test('check: a missing bid, and a player who is absent', () => {
  eq(check([2, 2], [null, 2], [0, 0], [1, 3]), [{ code: 'bid-missing', playerId: 'ben' }]);
  eq(check([2, 2], [3, 2], [1, 3]).map(p => [p.code, p.playerId]), [['bid-missing', 'dee'], ['tricks-missing', 'dee']]);
});
test('check: bids and tricks stay within the cards dealt', () => {
  for (const bad of [-1, 8, 1.5, '2']) {
    eq(check([bad, 2], [3, 2], [0, 0], [1, 3]), [{ code: 'bid-range', playerId: 'ana' }]);
    eq(check([2, bad], [3, 2], [0, 0], [1, 3]), [{ code: 'tricks-range', playerId: 'ana' }]);
  }
});
test('check: the bids cannot add up to the cards, and it falls on the dealer', () => {
  eq(check([2, 2], [3, 2], [0, 0], [2, 3]), [{ code: 'hook', playerId: 'dee' }]);
});
test('check: missing tricks', () => eq(check([2, 2], [3, null], [0, 0], [1, 3]), [{ code: 'tricks-missing', playerId: 'ben' }]));
test('check: the tricks add up to the cards', () => {
  eq(check([2, 2], [3, 2], [0, 0], [1, 2]), [{ code: 'tricks-total', by: -1 }]);
  eq(check([2, 2], [3, 2], [0, 1], [1, 3]), [{ code: 'tricks-total', by: 1 }]);
});

const small = (scoring, ...rounds) => game(['ana', 'ben', 'cal'], { scoring, order: 'up', maxCards: 3, rounds });
const three = (...pairs) => round(['ana', 'ben', 'cal'], ...pairs);
test('totals add every round in the game’s own style', () => {
  const rounds = [three([1, 1], [1, 0], [0, 0]), three([0, 2], [1, 0], [0, 0])];
  eq(totals(small('standard', ...rounds)), { ana: 13, ben: 0, cal: 20 });
  eq(totals(small('highStakes', ...rounds)), { ana: 9, ben: -2, cal: 20 });
  eq(totals(small('standard')), { ana: 0, ben: 0, cal: 0 });
});
test('standings run highest first and ties share a place', () => {
  const g = small('simple', three([0, 0], [1, 1], [1, 0]));
  eq(standings(g), [{ playerId: 'ana', total: 10, place: 1 }, { playerId: 'ben', total: 10, place: 1 }, { playerId: 'cal', total: 0, place: 3 }]);
  eq(winners(g), ['ana', 'ben']);
});
test('a game is complete once every scheduled round is played', () => {
  const r = three([0, 0], [1, 1], [1, 0]);
  eq([small('simple', r, r), small('simple', r, r, r)].map(isComplete), [false, true]);
});
