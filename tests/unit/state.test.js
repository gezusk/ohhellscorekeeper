import { test } from 'node:test';
import { deepStrictEqual as eq, throws, ok } from 'node:assert/strict';
import * as raw from '../../js/state.js';
import { totals, winners, isComplete } from '../../js/scoring.js';

// Every call goes through a deep-frozen input, so any function that changes the state it was given throws.
const freeze = x => { if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(freeze); } return x; };
const S = Object.fromEntries(Object.entries(raw).map(([k, f]) => [k, typeof f === 'function' ? (...a) => freeze(f(...a.map(freeze))) : f]));
const refuses = (code, fn) => throws(fn, e => e.message === code || (ok(false, `expected ${code}, got ${e.message}`)));

const withPlayers = (...names) => names.reduce((s, n) => S.addPlayer(s, n), S.emptyState());
const idOf = (s, name) => s.players.find(p => p.name === name).id;
const start = (names, more = {}) => {
  const s = withPlayers(...names);
  return S.startGame(s, { order: 'maxDownUp', scoring: 'standard', maxCards: 10, playerIds: s.players.map(p => p.id), ...more });
};
// Rounds are written as one [bid, tricks] for each seat.
const bids = (s, i, all) => all.reduce((st, bid, seat) => S.setBid(st, i, st.current.playerIds[seat], bid), s);
const tricks = (s, i, all) => all.reduce((st, n, seat) => S.setTricks(st, i, st.current.playerIds[seat], n), s);
const enter = (s, i, pairs) => tricks(S.setPhase(bids(s, i, pairs.map(p => p[0])), i, 'tricks'), i, pairs.map(p => p[1]));
const play = (s, ...rounds) => rounds.reduce((st, pairs) => { const i = st.current.rounds.length; return S.saveDraft(enter(st, i, pairs), i); }, s);
const ent = (s, i, seat) => s.drafts[i].entries[s.current.playerIds[seat]];
const short = { order: 'up', maxCards: 2 }; // two rounds: 1 card, then 2
const one = [[1, 1], [1, 0]], two = [[1, 2], [0, 0]]; // fit those two rounds, for two players

// ---- players
test('names are trimmed and inner spaces collapsed', () => eq(withPlayers('  Ana   Lee ').players.map(p => [p.name, p.hidden]), [['Ana Lee', false]]));
test('a name in use is refused whatever its capitals and spaces', () => refuses('name-taken', () => S.addPlayer(withPlayers('Ana'), ' ana ')));
test('a blank name is refused', () => refuses('name-empty', () => S.addPlayer(S.emptyState(), '   ')));
test('markup, accents and emoji are kept exactly', () => eq(withPlayers('<b>Zoë</b> 🎲').players[0].name, '<b>Zoë</b> 🎲'));
test('two ways of typing the same accent are the same name', () => refuses('name-taken', () => S.addPlayer(withPlayers('Zo\u00eb'), 'Zoe\u0308')));
test('a hidden player still owns their name', () => {
  const s = withPlayers('Ana');
  refuses('name-taken', () => S.addPlayer(S.setHidden(s, idOf(s, 'Ana'), true), 'Ana'));
});
test('renaming keeps the ID and allows a change of capitals', () => {
  const s = withPlayers('Ana', 'Ben'), id = idOf(s, 'Ana');
  eq(S.renamePlayer(s, id, 'ANA').players.find(p => p.id === id).name, 'ANA');
  refuses('name-taken', () => S.renamePlayer(s, id, 'ben'));
  refuses('unknown-player', () => S.renamePlayer(s, 'nobody', 'Cal'));
});
test('a player in the current game or a finished one cannot be deleted', () => {
  const s = start(['Ana', 'Ben'], short);
  const id = idOf(s, 'Ana');
  refuses('has-games', () => S.deletePlayer(s, id));
  refuses('has-games', () => S.deletePlayer(S.finishGame(play(s, one)), id));
});
test('a player with no games can be deleted', () => {
  const s = withPlayers('Ana', 'Ben');
  eq(S.deletePlayer(s, idOf(s, 'Ana')).players.map(p => p.name), ['Ben']);
});
test('the picker lists most-played first, then by name, without hidden players', () => {
  let s = start(['Dee', 'cal', 'Ben', 'Ana']);
  s = S.discardCurrent(s);
  s = S.startGame(s, { ...short, scoring: 'simple', playerIds: [idOf(s, 'Dee'), idOf(s, 'cal')] });
  s = S.finishGame(play(s, one));
  eq(S.pickerPlayers(s).map(p => p.name), ['cal', 'Dee', 'Ana', 'Ben']);
  eq(S.pickerPlayers(S.setHidden(s, idOf(s, 'cal'), true)).map(p => p.name), ['Dee', 'Ana', 'Ben']);
});
test('same as last game gives the latest seating order, without hidden players', () => {
  let s = withPlayers('Ana', 'Ben', 'Cal');
  eq(S.lastGamePlayerIds(s), []);
  const [a, b, c] = s.players.map(p => p.id);
  s = S.finishGame(play(S.startGame(s, { ...short, scoring: 'simple', playerIds: [c, a, b] }), [...one, [0, 0]]));
  eq(S.lastGamePlayerIds(s), [c, a, b]);
  eq(S.lastGamePlayerIds(S.setHidden(s, a, true)), [c, b]);
});

// ---- games
test('starting a game is refused when something is wrong', () => {
  const s = withPlayers('Ana', 'Ben'), ids = s.players.map(p => p.id);
  const opts = { order: 'up', scoring: 'simple', maxCards: 26, playerIds: ids };
  refuses('need-two-players', () => S.startGame(s, { ...opts, playerIds: [ids[0]] }));
  refuses('need-two-players', () => S.startGame(s, { ...opts, playerIds: [ids[0], ids[0]] }));
  refuses('unknown-player', () => S.startGame(s, { ...opts, playerIds: [ids[0], 'nobody'] }));
  for (const maxCards of [0, 27, 2.5, '9']) refuses('bad-cards', () => S.startGame(s, { ...opts, maxCards }));
  refuses('game-in-progress', () => S.startGame(S.startGame(s, opts), opts));
});
test('a new game keeps the seating order and remembers its choices', () => {
  const s = withPlayers('Ana', 'Ben'), ids = s.players.map(p => p.id).reverse();
  eq(s.settings, { last: { order: 'maxDownUp', scoring: 'standard', maxCards: 10 }, finishedSinceBackup: 0 });
  const g = S.startGame(s, { order: 'down', scoring: 'hybrid', maxCards: 7, playerIds: ids });
  const { id, startedAt, ...rest } = g.current;
  eq(rest, { order: 'down', scoring: 'hybrid', maxCards: 7, playerIds: ids, finishedAt: null, rounds: [] });
  eq(g.settings.last, { order: 'down', scoring: 'hybrid', maxCards: 7 });
});
test('discarding a game clears its drafts and keeps finished games', () => {
  const s = S.discardCurrent(bids(start(['Ana', 'Ben']), 0, [5]));
  eq([s.current, s.drafts, s.games], [null, {}, []]);
});
test('a game needs a saved round to finish', () => {
  refuses('no-rounds', () => S.finishGame(bids(start(['Ana', 'Ben']), 0, [5])));
  refuses('no-game', () => S.finishGame(withPlayers('Ana')));
});
test('a game can be finished early, which drops the half-entered round', () => {
  const s = bids(play(start(['Ana', 'Ben']), [[4, 4], [5, 6]]), 1, [3]);
  const done = S.finishGame(s);
  eq([done.current, done.drafts, done.games.length, done.games[0].rounds, done.settings.finishedSinceBackup], [null, {}, 1, s.current.rounds, 1]);
  eq(isComplete(done.games[0]), false);
  ok(!Number.isNaN(Date.parse(done.games[0].finishedAt)));
});
test('no round opens after the last one', () => {
  const s = play(start(['Ana', 'Ben'], short), one, two);
  eq(isComplete(s.current), true);
  refuses('game-complete', () => S.openDraft(s, 2));
  refuses('game-complete', () => S.setBid(s, 2, s.current.playerIds[0], 1));
});
test('deleting a finished game removes only that one', () => {
  const s = S.finishGame(play(start(['Ana', 'Ben'], short), one));
  eq(S.deleteGame(s, s.games[0].id).games, []);
  refuses('unknown-game', () => S.deleteGame(s, 'nope'));
});

// ---- entering a round
test('a new round starts at bids with everyone blank', () => {
  const s = S.openDraft(start(['Ana', 'Ben']), 0);
  eq([s.drafts[0].phase, ent(s, 0, 0), ent(s, 0, 1)], ['bids', { bid: null, tricks: null }, { bid: null, tricks: null }]);
});
test('a bid of zero counts as entered', () => {
  const s = bids(start(['Ana', 'Ben']), 0, [0, 3]);
  eq([ent(s, 0, 0).bid, S.setPhase(s, 0, 'tricks').drafts[0].phase], [0, 'tricks']);
});
test('numbers outside the cards dealt are refused', () => {
  const s = play(start(['Ana', 'Ben'], { order: 'down', maxCards: 8 }), [[4, 4], [5, 4]]), a = s.current.playerIds[0]; // now 7 cards
  for (const bad of [-1, 8, 1.5, '3', null, undefined]) {
    refuses('bad-number', () => S.setBid(s, 1, a, bad));
    refuses('bad-number', () => S.setTricks(s, 1, a, bad));
  }
  eq(ent(S.setTricks(S.setBid(s, 1, a, 7), 1, a, 0), 1, 0), { bid: 7, tricks: 0 });
});
test('someone outside the game cannot bid', () => refuses('unknown-player', () => S.setBid(start(['Ana', 'Ben']), 0, 'nobody', 1)));
test('tricks wait until everyone has bid and the hook rule is met', () => {
  const s = start(['Ana', 'Ben']);
  refuses('bids-not-ready', () => S.setPhase(bids(s, 0, [4]), 0, 'tricks'));
  refuses('bids-not-ready', () => S.setPhase(bids(s, 0, [4, 6]), 0, 'tricks'));
  eq(S.setPhase(bids(s, 0, [4, 5]), 0, 'tricks').drafts[0].phase, 'tricks');
});
test('going back to bids keeps the tricks, and a broken hook rule still blocks saving', () => {
  let s = enter(start(['Ana', 'Ben']), 0, [[4, 4], [5, 6]]);
  s = S.setPhase(s, 0, 'bids');
  eq([s.drafts[0].phase, ent(s, 0, 1)], ['bids', { bid: 5, tricks: 6 }]);
  s = S.setBid(s, 0, s.current.playerIds[1], 6);
  eq(ent(s, 0, 1), { bid: 6, tricks: 6 });
  refuses('round-has-problems', () => S.saveDraft(s, 0));
});

// ---- saving, fixing and undoing rounds
test('opening a draft again leaves it as it was', () => {
  const s = bids(start(['Ana', 'Ben']), 0, [1]);
  eq(S.openDraft(s, 0), s);
  refuses('unknown-round', () => S.openDraft(s, 1));
  refuses('unknown-round', () => S.openDraft(s, -1));
});
test('a round with problems is not saved', () => {
  refuses('round-has-problems', () => S.saveDraft(bids(start(['Ana', 'Ben']), 0, [4, 5]), 0));
  refuses('round-has-problems', () => S.saveDraft(enter(start(['Ana', 'Ben']), 0, [[4, 4], [5, 5]]), 0));
  refuses('no-draft', () => S.saveDraft(start(['Ana', 'Ben']), 0));
});
test('a saved round holds only bids and tricks', () => {
  const s = play(start(['Ana', 'Ben']), [[4, 4], [5, 6]]), [a, b] = s.current.playerIds;
  eq([s.drafts, s.current.rounds], [{}, [{ entries: { [a]: { bid: 4, tricks: 4 }, [b]: { bid: 5, tricks: 6 } } }]]);
});
test('fixing an earlier round leaves the round being entered alone', () => {
  let s = play(start(['Ana', 'Ben']), [[4, 4], [5, 6]], [[3, 3], [5, 6]]);
  const [a, b] = s.current.playerIds;
  s = bids(s, 2, [6]);
  const third = s.drafts[2];
  s = S.setTricks(S.setTricks(s, 0, a, 5), 0, b, 5);
  eq([s.drafts[2], totals(s.current)], [third, { [a]: 27, [b]: 12 }]);
  s = S.saveDraft(s, 0);
  eq([s.drafts, totals(s.current), s.current.rounds.length], [{ 2: third }, { [a]: 18, [b]: 21 }, 2]);
});
test('a fix can be dropped', () => {
  let s = play(start(['Ana', 'Ben']), [[4, 4], [5, 6]]);
  s = S.discardDraft(S.setTricks(s, 0, s.current.playerIds[0], 9), 0);
  eq([s.drafts, totals(s.current)[s.current.playerIds[0]]], [{}, 14]);
});
test('undoing the last round reopens it at tricks with everything still there', () => {
  const before = enter(start(['Ana', 'Ben']), 0, [[4, 4], [5, 6]]);
  const undone = S.undoLastRound(S.saveDraft(before, 0));
  eq([undone.current.rounds, undone.drafts], [[], before.drafts]);
  eq(undone.drafts[0].phase, 'tricks');
});
test('undo works after the last round of the game', () => {
  const s = S.undoLastRound(play(start(['Ana', 'Ben'], short), one, two));
  eq([s.current.rounds.length, Object.keys(s.drafts)], [1, ['1']]);
});
test('undo is refused once the next round has an entry, and allowed while it is only open', () => {
  const s = play(start(['Ana', 'Ben']), [[4, 4], [5, 6]]);
  refuses('next-round-started', () => S.undoLastRound(bids(s, 1, [0])));
  eq(Object.keys(S.undoLastRound(S.openDraft(s, 1)).drafts), ['0']);
  refuses('no-rounds', () => S.undoLastRound(start(['Ana', 'Ben'])));
});
test('undo keeps a fix that was already under way for that round', () => {
  const s = play(start(['Ana', 'Ben']), [[4, 4], [5, 6]]);
  eq(ent(S.undoLastRound(S.setTricks(s, 0, s.current.playerIds[0], 9)), 0, 0).tricks, 9);
});
test('a fix counts as changed only while its numbers differ from the saved round', () => {
  const s = play(start(['Ana', 'Ben']), [[4, 4], [5, 6]]), a = s.current.playerIds[0];
  eq([S.draftChanged(s, 0), S.draftChanged(S.openDraft(s, 0), 0), S.draftChanged(S.setPhase(s, 0, 'bids'), 0)], [false, false, false]);
  const changed = S.setTricks(s, 0, a, 9);
  eq([S.draftChanged(changed, 0), S.draftChanged(S.setTricks(changed, 0, a, 4), 0)], [true, false]);
});
test('a new round counts as changed once anyone has an entry', () => {
  const s = start(['Ana', 'Ben']);
  eq([S.draftChanged(s, 0), S.draftChanged(S.openDraft(s, 0), 0), S.draftChanged(bids(s, 0, [0]), 0)], [false, false, true]);
});
test('a backup resets the reminder count', () => {
  const s = S.finishGame(play(start(['Ana', 'Ben'], short), one));
  eq(S.markBackedUp(s).settings, { ...s.settings, finishedSinceBackup: 0 });
});

// ---- finished games
test('correcting a finished game changes the winner and keeps it finished', () => {
  const s = S.finishGame(play(start(['Ana', 'Ben'], short), one)), g = s.games[0], [a, b] = g.playerIds;
  const round = { phase: 'tricks', entries: { [a]: { bid: 1, tricks: 0 }, [b]: { bid: 1, tricks: 1 } } };
  const t = S.replaceRound(s, g.id, 0, round);
  eq([winners(g), winners(t.games[0]), t.games[0].finishedAt], [[a], [b], g.finishedAt]);
  eq(t.games[0].rounds, [{ entries: round.entries }]);
  refuses('unknown-round', () => S.replaceRound(s, g.id, 1, round));
  refuses('unknown-game', () => S.replaceRound(s, 'nope', 0, round));
  refuses('round-has-problems', () => S.replaceRound(s, g.id, 0, { ...round, entries: {} }));
});
