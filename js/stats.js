// Player stats, worked out from finished games only.
import { STYLES, pointsIn, standings } from './scoring.js';

// A filter is 'all' or one scoring style.
const matches = (game, filter) => filter === 'all' || game.scoring === filter;
const mean = values => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

// Oldest first, so the first of two equal best rounds is the earlier one.
const gamesOf = (state, playerId, filter) => state.games
  .filter(g => g.playerIds.includes(playerId) && matches(g, filter))
  .sort((a, b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt));

const placeIn = (table, playerId) => table.find(s => s.playerId === playerId).place;

export const usedStyles = state => Object.keys(STYLES).filter(style => state.games.some(g => g.scoring === style));

export function playerStats(state, playerId, filter) {
  const games = gamesOf(state, playerId, filter);
  const tables = games.map(standings);
  const won = tables.filter(t => placeIn(t, playerId) === 1);
  const rounds = games.flatMap(g => g.rounds.map(r => ({ gameId: g.id, scoring: g.scoring, points: pointsIn(g, r, playerId), ...r.entries[playerId] })));
  const count = test => rounds.filter(test).length;
  return {
    games: games.length,
    wins: won.length,
    sharedWins: won.filter(t => t.filter(s => s.place === 1).length > 1).length,
    winRate: games.length ? won.length / games.length : null,
    avgFinish: mean(tables.map(t => placeIn(t, playerId))),
    avgGroup: mean(games.map(g => g.playerIds.length)),
    rounds: rounds.length,
    made: count(r => r.tricks === r.bid),
    zeroBids: count(r => r.bid === 0),
    zeroMade: count(r => r.bid === 0 && r.tricks === 0),
    tookFewer: count(r => r.tricks < r.bid),
    tookMore: count(r => r.tricks > r.bid),
    // Points mean different things in each style, so they're never averaged together.
    byStyle: Object.keys(STYLES).filter(style => rounds.some(r => r.scoring === style)).map(scoring => {
      const mine = rounds.filter(r => r.scoring === scoring);
      const best = mine.reduce((top, r) => (top.points >= r.points ? top : r));
      return { scoring, avgRound: mean(mine.map(r => r.points)), bestRound: { points: best.points, gameId: best.gameId } };
    }),
  };
}

export function headToHead(state, playerId, filter) {
  const rows = new Map();
  for (const table of gamesOf(state, playerId, filter).map(standings)) {
    const mine = placeIn(table, playerId);
    for (const { playerId: opponentId, place } of table) {
      if (opponentId === playerId) continue;
      const row = rows.get(opponentId) ?? { opponentId, games: 0, ahead: 0, behind: 0, tied: 0 };
      row.games += 1;
      row[mine < place ? 'ahead' : mine > place ? 'behind' : 'tied'] += 1;
      rows.set(opponentId, row);
    }
  }
  return [...rows.values()].sort((a, b) => b.games - a.games);
}

export const finishes = (state, playerId, filter) =>
  gamesOf(state, playerId, filter).map(g => ({ gameId: g.id, place: placeIn(standings(g), playerId) })).reverse();
