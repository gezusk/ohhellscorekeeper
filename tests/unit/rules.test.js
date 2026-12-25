import { test } from 'node:test';
import { deepStrictEqual as eq, ok } from 'node:assert/strict';
import { SECTIONS, topics, searchRules } from '../../js/rules.js';
import { STYLES, ORDERS, points, schedule } from '../../js/scoring.js';

const byId = id => topics.find(t => t.id === id);
const text = t => [...t.body, t.example ?? ''].join(' ');

test('every part of play, every scoring style and every round order has an entry', () => {
  const play = ['goal', 'deck', 'deal', 'trump', 'bidding', 'dealer-bid', 'tricks', 'next-round', 'game-end', 'ties', 'ending-early'];
  for (const id of [...play, ...Object.keys(STYLES), ...Object.keys(ORDERS)]) ok(byId(id), id);
});
test('every entry is complete, has its own id, and a section to appear in', () => {
  eq(new Set(topics.map(t => t.id)).size, topics.length);
  for (const t of topics) ok(t.title && t.body.length && SECTIONS.some(s => s.id === t.section), t.id);
});
test('the scoring examples are what the app really gives', () => {
  for (const style of Object.keys(STYLES)) {
    const [made, over, under] = [[2, 2], [2, 3], [2, 0]].map(([bid, tricks]) => String(points(style, bid, tricks)).replace('-', '−'));
    eq(byId(style).example, `Bid 2 and take 2: ${made}. Bid 2 and take 3: ${over}. Bid 2 and take none: ${under}.`);
  }
});
test('the round orders are shown as the app deals them', () => {
  for (const order of Object.keys(ORDERS)) ok(text(byId(order)).includes(schedule(order, 4).join(', ')), order);
  ok(byId('maxDownUp').body.join(' ').includes('1-card round is played twice'));
});
test('the deal doesn’t claim every round differs from the last, because two round orders repeat one', () => {
  const repeats = Object.keys(ORDERS).filter(o => schedule(o, 4).some((c, i, all) => c === all[i - 1]));
  eq(repeats, ['maxDownUp', 'upMaxDown']);
  ok(text(byId('deal')).includes('usually changes by one'));
});
test('the app’s own choices are marked', () => {
  for (const id of ['ties', 'ending-early', 'no-trump']) ok(byId(id).own, id);
  for (const id of ['bidding', 'dealer-bid', 'trump']) ok(!byId(id).own, id);
});
test('search puts the right entry first', () => {
  eq(['trump', 'tie', 'hook', 'last bidder', 'follow suit', 'simple', 'high stakes', 'shuffle', 'quit', 'zero'].map(q => searchRules(q)[0]?.id),
    ['trump', 'ties', 'dealer-bid', 'dealer-bid', 'tricks', 'simple', 'highStakes', 'deal', 'ending-early', 'bidding']);
  eq(searchRules('zzz'), []);
  eq(searchRules('   '), []);
});
