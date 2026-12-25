// Scoring rules. Pure functions: no screen, no storage.
// Points are worked out from bids and tricks whenever they're shown, and never stored.

const DECK = 52;
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const sum = numbers => numbers.reduce((a, b) => a + b, 0);

export const STYLES = {
  standard: { name: 'Standard', rule: 'Make your bid: 10 plus your bid. Miss: 1 for each trick you took.' },
  simple: { name: 'Simple', rule: 'Make your bid: 10. Miss: nothing.' },
  highStakes: { name: 'High Stakes', rule: 'Make your bid: 10 plus your tricks. Miss: lose 1 for each trick you were off.' },
  hybrid: { name: 'Hybrid', rule: 'Make your bid: 10 plus your tricks. Miss: your tricks, less 1 for each you were off.' },
};

export const ORDERS = {
  maxDownUp: { name: 'Max → 1 → 1 → Max' },
  upDown: { name: '1 → Max → 1' },
  up: { name: '1 → Max' },
  down: { name: 'Max → 1' },
  upMaxDown: { name: '1 → Max → Max → 1' },
};

export function points(style, bid, tricks) {
  const off = Math.abs(bid - tricks);
  if (!off) return style === 'simple' ? 10 : 10 + bid;
  return { standard: tricks, simple: 0, highStakes: -off, hybrid: tricks - off }[style];
}

// The cards dealt in each round.
export function schedule(order, maxCards) {
  const up = range(1, maxCards), down = [...up].reverse();
  return {
    maxDownUp: [...down, ...up],
    upDown: [...up, ...down.slice(1)],
    up,
    down,
    upMaxDown: [...up, ...down],
  }[order];
}

export const maxCardsFor = playerCount => Math.max(1, Math.floor(DECK / playerCount));
export const cardsIn = (game, i) => schedule(game.order, game.maxCards)[i];
export const isComplete = game => game.rounds.length >= schedule(game.order, game.maxCards).length;

export const dealer = (game, i) => game.playerIds[i % game.playerIds.length];
export function bidOrder(game, i) {
  const next = i % game.playerIds.length + 1;
  return [...game.playerIds.slice(next), ...game.playerIds.slice(0, next)];
}

// The bid the dealer can't make once everyone else has bid. null when any bid is fine.
export function forbiddenBid(cards, otherBids) {
  const left = cards - sum(otherBids);
  return left >= 0 ? left : null;
}

export function checkRound(game, i, { entries }) {
  const cards = cardsIn(game, i);
  const problems = [];
  const check = (field, missing, outside) => {
    const before = problems.length;
    for (const playerId of game.playerIds) {
      const n = entries[playerId]?.[field] ?? null;
      if (n === null) problems.push({ code: missing, playerId });
      else if (!Number.isInteger(n) || n < 0 || n > cards) problems.push({ code: outside, playerId });
    }
    return problems.length > before ? null : sum(game.playerIds.map(id => entries[id][field]));
  };

  if (check('bid', 'bid-missing', 'bid-range') === cards) problems.push({ code: 'hook', playerId: dealer(game, i) });
  const tricks = check('tricks', 'tricks-missing', 'tricks-range');
  if (tricks !== null && tricks !== cards) problems.push({ code: 'tricks-total', by: tricks - cards });
  return problems;
}

export const pointsIn = (game, round, playerId) => {
  const { bid, tricks } = round.entries[playerId];
  return points(game.scoring, bid, tricks);
};

export function totals(game) {
  return Object.fromEntries(game.playerIds.map(id => [id, sum(game.rounds.map(r => pointsIn(game, r, id)))]));
}

export function standings(game) {
  const total = totals(game);
  return game.playerIds
    .map(playerId => ({
      playerId,
      total: total[playerId],
      place: 1 + game.playerIds.filter(other => total[other] > total[playerId]).length,
    }))
    .sort((a, b) => a.place - b.place);
}

export const winners = game => standings(game).filter(s => s.place === 1).map(s => s.playerId);
