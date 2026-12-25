import { test } from 'node:test';
import { deepStrictEqual as eq, ok } from 'node:assert/strict';
import { writeBackup, readBackup, addBackup, replaceWithBackup } from '../../js/backup.js';
import { emptyState } from '../../js/state.js';

const e = (bid, tricks) => ({ bid, tricks });
const player = (id, name, hidden = false) => ({ id, name, hidden });
const game = (id, playerIds, rounds, more = {}) => ({
  id, scoring: 'standard', order: 'up', maxCards: 2, playerIds,
  startedAt: '2026-01-01T10:00:00.000Z', finishedAt: '2026-01-03T11:00:00.000Z', rounds, ...more,
});
const round = entries => ({ entries });

const full = () => ({
  ...emptyState(),
  players: [player('a', 'Ana'), player('b', '<b>Zoë</b> 🎲', true), player('c', 'Cal')],
  games: [
    game('g1', ['a', 'b'], [round({ a: e(1, 1), b: e(1, 0) }), round({ a: e(0, 2), b: e(0, 0) })]),
    game('g2', ['b', 'a'], [round({ a: e(10, 9), b: e(1, 1) })], { scoring: 'hybrid', order: 'maxDownUp', maxCards: 10, startedAt: '2026-02-01T10:00:00.000Z', finishedAt: '2026-02-01T11:00:00.000Z' }),
  ],
  current: game('g3', ['a', 'c'], [round({ a: e(4, 4), c: e(0, 1) })], { finishedAt: null, order: 'down', maxCards: 5 }),
  drafts: {
    0: { phase: 'bids', entries: { a: e(5, 4), c: e(0, 1) } },
    1: { phase: 'bids', entries: { a: e(0, null), c: e(null, null) } },
  },
  settings: { last: { order: 'down', scoring: 'standard', maxCards: 5 }, finishedSinceBackup: 3 },
});
const edited = change => { const file = JSON.parse(writeBackup(full())); change(file.state, file); return readBackup(JSON.stringify(file)); };
const data = s => readBackup(writeBackup(s)).data;

test('writing, reading and replacing gives back the same state', () => {
  const read = readBackup(writeBackup(full()));
  eq([read.ok, read.reason], [true, undefined]);
  eq(replaceWithBackup(read.data), full());
});
test('the summary says what is inside', () => {
  eq(readBackup(writeBackup(full())).summary, { players: 3, games: 2, inProgress: true, from: '2026-01-03T11:00:00.000Z', to: '2026-02-01T11:00:00.000Z' });
  eq(readBackup(writeBackup(emptyState())).summary, { players: 0, games: 0, inProgress: false, from: null, to: null });
});

test('adding a file twice adds nothing the second time', () => {
  const first = addBackup(emptyState(), data(full()));
  eq([first.added, first.skipped, first.state.players.length], [2, 0, 3]);
  const second = addBackup(first.state, data(full()));
  eq([second.added, second.skipped], [0, 2]);
  eq(second.state, first.state);
});
const short = { a: e(1, 1), b: e(1, 0) };
test('players who match by name join up, whatever their ID', () => {
  const mine = { ...emptyState(), players: [player('x', 'Ana')] };
  const theirs = { ...emptyState(), players: [player('a', 'ANA'), player('b', 'Ben')], games: [game('g1', ['b', 'a'], [round(short)])] };
  const { state } = addBackup(mine, data(theirs));
  eq(state.players, [player('x', 'Ana'), player('b', 'Ben')]);
  eq(state.games[0].playerIds, ['b', 'x']);
  eq(state.games[0].rounds, [round({ x: e(1, 1), b: e(1, 0) })]);
});
test('two players in a file never merge into one', () => {
  // "a" has since been renamed Ben here, and the file also has a different Ben.
  const mine = { ...emptyState(), players: [player('a', 'Ben')] };
  const theirs = { ...emptyState(), players: [player('a', 'Ana'), player('b', 'Ben')], games: [game('g1', ['a', 'b'], [round(short)])] };
  const { state } = addBackup(mine, data(theirs));
  eq(state.players, [player('a', 'Ben'), player('b', 'Ben (2)')]);
  eq(state.games[0].playerIds, ['a', 'b']);
});
test('adding leaves the game in progress and the settings alone', () => {
  const mine = full();
  const { state } = addBackup(mine, data({ ...emptyState(), players: [player('z', 'Zed'), player('c', 'Cal')], games: [game('new', ['z', 'c'], [round({ z: e(1, 1), c: e(1, 0) })])] }));
  eq([state.current, state.drafts, state.settings], [mine.current, mine.drafts, mine.settings]);
  eq(state.games.length, 3);
});
test('adding brings the game in progress when there isn’t one here, entries included', () => {
  const mine = { ...emptyState(), players: [player('x', 'Ana')] };
  const { state, inProgress } = addBackup(mine, data(full()));
  eq(inProgress, 'added');
  eq([state.current.id, state.current.playerIds, state.current.rounds], ['g3', ['x', 'c'], [round({ x: e(4, 4), c: e(0, 1) })]]);
  eq(state.drafts, {
    0: { phase: 'bids', entries: { x: e(5, 4), c: e(0, 1) } },
    1: { phase: 'bids', entries: { x: e(0, null), c: e(null, null) } },
  });
  eq(readBackup(writeBackup(state)).ok, true);
});
test('a different game in progress here is kept, and the one in the file is reported as left out', () => {
  const mine = { ...emptyState(), players: [player('c', 'Cal'), player('d', 'Dee')], current: game('here', ['c', 'd'], [], { finishedAt: null }) };
  const { state, inProgress } = addBackup(mine, data(full()));
  eq([state.current, state.drafts, inProgress], [mine.current, {}, 'left']);
});
test('a game in progress in the file that is already here is not brought back', () => {
  eq(addBackup(full(), data(full())).inProgress, null);
  const done = full();
  const finished = { ...done, games: [...done.games, { ...done.current, finishedAt: '2026-03-01T11:00:00.000Z' }], current: null, drafts: {} };
  const again = addBackup(finished, data(full()));
  eq([again.state, again.inProgress], [finished, null]);
  eq(addBackup(emptyState(), data(emptyState())).inProgress, null);
});

test('a Flip 7 backup is not one of ours', () => {
  const flip7 = JSON.stringify({ app: 'flip7-scorebook', savedAt: '2026-01-01T10:00:00.000Z', state: { schema: 1, players: [], games: [], current: null, drafts: {}, settings: {} } });
  eq(readBackup(flip7), { ok: false, reason: 'not-a-backup' });
});
test('something else entirely is not a backup', () => {
  for (const text of ['hello', '', '{}', '[]', 'null', '7', '{"app":"other","state":{}}']) eq(readBackup(text), { ok: false, reason: 'not-a-backup' });
});
test('a backup cut short is damaged', () => eq(readBackup(writeBackup(full()).slice(0, -40)), { ok: false, reason: 'damaged' }));
test('a file from a newer version says so', () => eq(edited(s => { s.schema = 2; s.players = 'changed'; }), { ok: false, reason: 'newer-version' }));

const damage = {
  'an unknown player in a game': s => { s.games[0].playerIds = ['a', 'ghost']; },
  'an unknown player in a round': s => { s.games[0].rounds[0].entries.ghost = e(0, 0); },
  'a missing entry': s => { delete s.games[0].rounds[0].entries.a; },
  'a bid that is not whole': s => { s.games[0].rounds[1].entries.a.bid = 0.5; },
  'tricks that are text': s => { s.games[0].rounds[0].entries.a.tricks = '1'; },
  'a blank bid in a saved round': s => { s.games[0].rounds[0].entries.a.bid = null; },
  'a finished game that breaks the hook rule': s => { s.games[0].rounds[0].entries.b.bid = 0; },
  'tricks that do not add up': s => { s.games[0].rounds[0].entries.b.tricks = 1; },
  'a finished game with no rounds': s => { s.games[0].rounds = []; },
  'more rounds than the game has': s => { s.games[0].rounds.push(s.games[0].rounds[1]); },
  'an unknown scoring style': s => { s.games[0].scoring = 'deluxe'; },
  'an unknown round order': s => { s.games[0].order = 'sideways'; },
  'more cards than the deck allows': s => { s.games[1].maxCards = 27; },
  'no cards': s => { s.games[0].maxCards = 0; },
  'an unfinished game among the finished': s => { s.games[0].finishedAt = null; },
  'a date that is not a date': s => { s.games[0].startedAt = 'yesterday'; },
  'two games with one ID': s => { s.games[1].id = 'g1'; },
  'two players with one ID': s => { s.players[1].id = 'a'; },
  'two players with one name': s => { s.players[1].name = 'ana'; },
  'a nameless player': s => { s.players[0].name = ' '; },
  'a player listed twice in a game': s => { s.games[0].playerIds = ['a', 'a']; },
  'an ID that is not plain text': s => { s.players[2].id = '__proto__'; s.current = null; s.drafts = {}; },
  'a draft for a round that cannot exist': s => { s.drafts[5] = s.drafts[1]; },
  'a draft after the last round': s => { s.current.maxCards = 1; s.current.rounds = [{ entries: { a: e(1, 1), c: e(1, 0) } }]; s.drafts = { 1: { phase: 'bids', entries: { a: e(null, null), c: e(null, null) } } }; },
  'a draft bid higher than the cards': s => { s.drafts[1].entries.a.bid = 5; },
  'a draft in no known phase': s => { s.drafts[1].phase = 'scoring'; },
  'drafts without a game': s => { s.current = null; },
  'missing settings': s => { delete s.settings; },
  'unknown last choices': s => { s.settings.last.order = 'sideways'; },
  'missing players': s => { delete s.players; },
};
for (const [name, change] of Object.entries(damage)) {
  test(`damaged: ${name}`, () => eq(edited(change), { ok: false, reason: 'damaged' }));
}
test('a game ended early is fine', () => ok(edited(s => { s.games[0].rounds.pop(); }).ok));
