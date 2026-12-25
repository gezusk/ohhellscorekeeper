import { test } from 'node:test';
import { deepStrictEqual as eq } from 'node:assert/strict';
import { playerStats, headToHead, finishes, usedStyles } from '../../js/stats.js';
import { emptyState } from '../../js/state.js';

const r = entries => ({ entries: Object.fromEntries(Object.entries(entries).map(([id, [bid, tricks]]) => [id, { bid, tricks }])) });
const g = (id, more) => ({ id, scoring: 'standard', order: 'up', maxCards: 2, startedAt: '2026-01-01T10:00:00.000Z', finishedAt: '2026-01-01T11:00:00.000Z', ...more });

const game1 = g('g1', { playerIds: ['ana', 'ben', 'cal'], rounds: [
  r({ ana: [1, 1], ben: [1, 0], cal: [0, 0] }),
  r({ ana: [0, 1], ben: [0, 0], cal: [1, 1] }),
] });
const game2 = g('g2', { scoring: 'highStakes', finishedAt: '2026-01-02T11:00:00.000Z', playerIds: ['ben', 'ana'], rounds: [
  r({ ana: [0, 1], ben: [0, 0] }),
  r({ ana: [1, 1], ben: [2, 1] }),
] });
const players = ['Ana', 'Ben', 'Cal', 'Dee'].map(name => ({ id: name.toLowerCase(), name, hidden: false }));
const inProgress = g('now', { scoring: 'simple', finishedAt: null, playerIds: ['ana', 'ben'], rounds: [r({ ana: [0, 0], ben: [0, 1] })] });
// Stored newest first, so "earlier" can't come from storage order.
const state = { ...emptyState(), players, games: [game2, game1], current: inProgress };

test('Ana across every game', () => eq(playerStats(state, 'ana', 'all'), {
  games: 2, wins: 1, sharedWins: 0, winRate: 0.5, avgFinish: 1.5, avgGroup: 2.5,
  rounds: 4, made: 2, zeroBids: 2, zeroMade: 0, tookFewer: 0, tookMore: 2,
  byStyle: [
    { scoring: 'standard', avgRound: 6, bestRound: { points: 11, gameId: 'g1' } },
    { scoring: 'highStakes', avgRound: 5, bestRound: { points: 11, gameId: 'g2' } },
  ],
}));
test('Ben across every game', () => eq(playerStats(state, 'ben', 'all'), {
  games: 2, wins: 0, sharedWins: 0, winRate: 0, avgFinish: 2.5, avgGroup: 2.5,
  rounds: 4, made: 2, zeroBids: 2, zeroMade: 2, tookFewer: 2, tookMore: 0,
  byStyle: [
    { scoring: 'standard', avgRound: 5, bestRound: { points: 10, gameId: 'g1' } },
    { scoring: 'highStakes', avgRound: 4.5, bestRound: { points: 10, gameId: 'g2' } },
  ],
}));

const nothing = {
  games: 0, wins: 0, sharedWins: 0, winRate: null, avgFinish: null, avgGroup: null,
  rounds: 0, made: 0, zeroBids: 0, zeroMade: 0, tookFewer: 0, tookMore: 0, byStyle: [],
};
test('no games gives no rates rather than zeros', () => {
  eq(playerStats(state, 'cal', 'highStakes'), nothing);
  eq(playerStats(state, 'dee', 'all'), nothing);
});
test('a filter keeps to one scoring style', () => {
  const s = playerStats(state, 'ana', 'standard');
  eq([s.games, s.rounds, s.byStyle.map(b => b.scoring)], [1, 2, ['standard']]);
});
test('a shared win counts for both players, and the earlier of two equal best rounds is kept', () => {
  const tied = id => g(id, { scoring: 'simple', maxCards: 1, playerIds: ['ana', 'ben'], rounds: [r({ ana: [0, 0], ben: [1, 1] })] });
  const s = { ...state, games: [{ ...tied('later'), finishedAt: '2026-03-01T10:00:00.000Z' }, tied('earlier')] };
  for (const id of ['ana', 'ben']) {
    const { wins, sharedWins, byStyle } = playerStats(s, id, 'all');
    eq([wins, sharedWins, byStyle[0].bestRound], [2, 2, { points: 10, gameId: 'earlier' }]);
  }
});
test('a game ended early counts like any other', () => {
  const early = { ...game1, order: 'maxDownUp', maxCards: 10 };
  eq(playerStats({ ...state, games: [early] }, 'ana', 'all').games, 1);
});

test('the styles in use, in their usual order, from finished games only', () => {
  eq(usedStyles(state), ['standard', 'highStakes']);
  eq(usedStyles(emptyState()), []);
});
test('head to head compares places, most games together first', () => {
  eq(headToHead(state, 'ana', 'all'), [
    { opponentId: 'ben', games: 2, ahead: 2, behind: 0, tied: 0 },
    { opponentId: 'cal', games: 1, ahead: 0, behind: 1, tied: 0 },
  ]);
  eq(headToHead(state, 'cal', 'highStakes'), []);
});
test('finishes run newest first', () => eq(finishes(state, 'ben', 'all'), [{ gameId: 'g2', place: 2 }, { gameId: 'g1', place: 3 }]));
