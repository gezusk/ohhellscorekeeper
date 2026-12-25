// Every change to players, games and half-entered rounds.
// Each function returns a new state and never alters the one it was given.
// A refused change throws Error(code); the screens turn the code into words.
import { checkRound, cardsIn, isComplete, maxCardsFor } from './scoring.js';

const fail = code => { throw new Error(code); };
const now = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();

export const emptyState = () => ({
  schema: 1,
  players: [],
  games: [],
  current: null,
  drafts: {},
  settings: { last: { order: 'maxDownUp', scoring: 'standard', maxCards: 10 }, finishedSinceBackup: 0 },
});

// ---------- players ----------

export const cleanName = name => name.normalize('NFC').trim().replace(/\s+/g, ' ');
export const nameKey = name => cleanName(name).toLowerCase();

function usableName(state, name, ownId = null) {
  const clean = cleanName(name);
  if (!clean) fail('name-empty');
  if (state.players.some(p => p.id !== ownId && nameKey(p.name) === nameKey(clean))) fail('name-taken');
  return clean;
}

function changePlayer(state, id, change) {
  if (!state.players.some(p => p.id === id)) fail('unknown-player');
  return { ...state, players: state.players.map(p => (p.id === id ? { ...p, ...change } : p)) };
}

// Pass an ID to use the player straight away: a change can be repeated on newer data, and must give the same ID.
export const addPlayer = (state, name, id = newId()) =>
  ({ ...state, players: [...state.players, { id, name: usableName(state, name), hidden: false }] });

export const renamePlayer = (state, id, name) => changePlayer(state, id, { name: usableName(state, name, id) });
export const setHidden = (state, id, hidden) => changePlayer(state, id, { hidden });

export function deletePlayer(state, id) {
  if (!state.players.some(p => p.id === id)) fail('unknown-player');
  if ([...state.games, state.current].some(g => g?.playerIds.includes(id))) fail('has-games');
  return { ...state, players: state.players.filter(p => p.id !== id) };
}

export function pickerPlayers(state) {
  const played = id => state.games.filter(g => g.playerIds.includes(id)).length;
  return state.players
    .filter(p => !p.hidden)
    .sort((a, b) => played(b.id) - played(a.id) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

export function lastGamePlayerIds(state) {
  if (!state.games.length) return [];
  const last = state.games.reduce((a, b) => (Date.parse(b.finishedAt) >= Date.parse(a.finishedAt) ? b : a));
  return last.playerIds.filter(id => state.players.some(p => p.id === id && !p.hidden));
}

// ---------- games ----------

const needGame = state => state.current ?? fail('no-game');

export function startGame(state, { order, scoring, maxCards, playerIds }) {
  if (state.current) fail('game-in-progress');
  if (new Set(playerIds).size !== playerIds.length || playerIds.length < 2) fail('need-two-players');
  if (!playerIds.every(id => state.players.some(p => p.id === id))) fail('unknown-player');
  if (!Number.isInteger(maxCards) || maxCards < 1 || maxCards > maxCardsFor(playerIds.length)) fail('bad-cards');
  return {
    ...state,
    current: {
      id: newId(), scoring, order, maxCards, playerIds: [...playerIds],
      startedAt: now(), finishedAt: null, rounds: [],
    },
    drafts: {},
    settings: { ...state.settings, last: { order, scoring, maxCards } },
  };
}

export const discardCurrent = state => ({ ...state, current: null, drafts: {} });

// A game can stop early. Only its saved rounds are kept.
export function finishGame(state) {
  const game = needGame(state);
  if (!game.rounds.length) fail('no-rounds');
  return {
    ...state,
    games: [...state.games, { ...game, finishedAt: now() }],
    current: null,
    drafts: {},
    settings: { ...state.settings, finishedSinceBackup: state.settings.finishedSinceBackup + 1 },
  };
}

export const markBackedUp = state => ({ ...state, settings: { ...state.settings, finishedSinceBackup: 0 } });

export function deleteGame(state, gameId) {
  if (!state.games.some(g => g.id === gameId)) fail('unknown-game');
  return { ...state, games: state.games.filter(g => g.id !== gameId) };
}

// ---------- entering a round ----------

const plainRound = ({ entries }) =>
  ({ entries: Object.fromEntries(Object.entries(entries).map(([id, { bid, tricks }]) => [id, { bid, tricks }])) });

export function openDraft(state, i) {
  const game = needGame(state);
  if (state.drafts[i]) return state;
  if (!Number.isInteger(i) || i < 0 || i > game.rounds.length) fail('unknown-round');
  if (i === game.rounds.length && isComplete(game)) fail('game-complete');
  const draft = game.rounds[i]
    ? { phase: 'tricks', ...plainRound(game.rounds[i]) }
    : { phase: 'bids', entries: Object.fromEntries(game.playerIds.map(id => [id, { bid: null, tricks: null }])) };
  return { ...state, drafts: { ...state.drafts, [i]: draft } };
}

function changeDraft(state, i, change) {
  const opened = openDraft(state, i);
  return { ...opened, drafts: { ...opened.drafts, [i]: { ...opened.drafts[i], ...change(opened.drafts[i]) } } };
}

function setNumber(state, i, playerId, field, n) {
  if (!needGame(state).playerIds.includes(playerId)) fail('unknown-player');
  return changeDraft(state, i, ({ entries }) => {
    if (!Number.isInteger(n) || n < 0 || n > cardsIn(state.current, i)) fail('bad-number');
    return { entries: { ...entries, [playerId]: { ...entries[playerId], [field]: n } } };
  });
}
export const setBid = (state, i, playerId, bid) => setNumber(state, i, playerId, 'bid', bid);
export const setTricks = (state, i, playerId, tricks) => setNumber(state, i, playerId, 'tricks', tricks);

const BID_PROBLEMS = ['bid-missing', 'bid-range', 'hook'];
export const bidsReady = (game, i, draft) => !checkRound(game, i, draft).some(p => BID_PROBLEMS.includes(p.code));

// Going back to bids keeps every trick already entered.
export const setPhase = (state, i, phase) => changeDraft(state, i, draft => {
  if (phase === 'tricks' && !bidsReady(state.current, i, draft)) fail('bids-not-ready');
  return { phase };
});

const comparable = round => JSON.stringify(Object.entries(round.entries).sort(([a], [b]) => (a < b ? -1 : 1))
  .map(([id, e]) => [id, e.bid, e.tricks]));

// True when leaving this round's draft behind would lose something.
export function draftChanged(state, i) {
  const draft = state.drafts[i], saved = needGame(state).rounds[i];
  if (!draft) return false;
  return saved ? comparable(draft) !== comparable(saved) : Object.values(draft.entries).some(e => e.bid !== null || e.tricks !== null);
}

function withoutDraft(drafts, i) {
  const { [i]: _, ...rest } = drafts;
  return rest;
}

export const discardDraft = (state, i) => ({ ...state, drafts: withoutDraft(state.drafts, i) });

export function saveDraft(state, i) {
  const game = needGame(state);
  const draft = state.drafts[i] ?? fail('no-draft');
  if (checkRound(game, i, draft).length) fail('round-has-problems');
  return {
    ...state,
    current: { ...game, rounds: Object.assign([...game.rounds], { [i]: plainRound(draft) }) },
    drafts: withoutDraft(state.drafts, i),
  };
}

export function undoLastRound(state) {
  const game = needGame(state);
  const next = game.rounds.length;
  if (!next) fail('no-rounds');
  if (draftChanged(state, next)) fail('next-round-started');
  const reopened = openDraft(state, next - 1);
  return {
    ...reopened,
    current: { ...game, rounds: game.rounds.slice(0, -1) },
    drafts: withoutDraft(reopened.drafts, next),
  };
}

// ---------- finished games ----------

export function replaceRound(state, gameId, roundIndex, round) {
  const game = state.games.find(g => g.id === gameId) ?? fail('unknown-game');
  if (!game.rounds[roundIndex]) fail('unknown-round');
  if (checkRound(game, roundIndex, round).length) fail('round-has-problems');
  const rounds = game.rounds.map((r, i) => (i === roundIndex ? plainRound(round) : r));
  return { ...state, games: state.games.map(g => (g === game ? { ...game, rounds } : g)) };
}
