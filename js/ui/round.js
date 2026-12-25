import { h, btn, listNames, nameOf, plural } from './dom.js';
import { bidOrder, cardsIn, dealer, forbiddenBid, isComplete, points } from '../scoring.js';
import { openDraft, draftChanged, discardDraft, saveDraft, setBid, setTricks, setPhase, replaceRound } from '../state.js';
import { numberPad } from './number-pad.js';
import { quitButton } from './quit.js';
import { signed } from './scoreboard.js';

// The round on screen: one in the current game, or one being corrected in a finished game.
// Both offer the same few actions, so the page doesn't need to know which it is.
function currentEditor(app, i) {
  const game = app.state.current;
  if (!game || i > game.rounds.length || (i === game.rounds.length && isComplete(game))) return null;
  return {
    game, i,
    fixing: i < game.rounds.length,
    changed: draftChanged(app.state, i),
    draft: openDraft(app.state, i).drafts[i],
    change: fn => app.change(fn),
    drop: () => app.change(s => discardDraft(s, i)),
    save: () => !app.state.drafts[i] || app.change(s => saveDraft(s, i)),
    parent: '/game',
    quit: () => quitButton(app, game),
  };
}

// A finished game's round is edited on a copy, using the same functions, then put in place in one go.
function finishedEditor(app, i, id) {
  const game = app.state.games.find(g => g.id === id);
  if (!game?.rounds[i]) return null;
  const key = `${id}/${i}`;
  const copies = (app.ui.fixes ??= {});
  const latest = () => openDraft(copies[key] ?? { ...app.state, current: game, drafts: {} }, i);
  const opened = latest();
  return {
    game, i,
    fixing: true,
    changed: draftChanged(opened, i),
    draft: opened.drafts[i],
    change(fn) { copies[key] = fn(latest()); app.draw(); return true; },
    drop() { delete copies[key]; return true; },
    save() { return app.change(s => replaceRound(s, id, i, latest().drafts[i])) && delete copies[key]; },
    parent: `/history/${id}`,
    quit: () => null,
  };
}
export const fixWaiting = (app, id, i) => {
  const copy = app.ui.fixes?.[`${id}/${i}`];
  return !!copy && draftChanged(copy, i);
};

const sum = numbers => numbers.reduce((a, b) => a + b, 0);

// One slot for each trick bid, filled as they're taken. Tricks beyond the bid sit higher.
function slots(bid, tricks) {
  if (bid === null) return h('span');
  return h('span', { class: 'slots', 'aria-hidden': 'true' }, Array.from({ length: Math.max(bid, tricks ?? 0) }, (_, n) =>
    h('i', { class: n >= bid ? 'extra' : n < (tricks ?? 0) ? 'got' : null })));
}

export function enterRound(app, { id, n }) {
  const i = Number(n) - 1;
  if (!Number.isInteger(i) || i < 0) return { goTo: '/' };
  const round = id ? finishedEditor(app, i, id) : currentEditor(app, i);
  if (!round) return { goTo: id ? '/history' : app.state.current ? '/game' : '/' };

  const { game, draft, fixing } = round;
  const { entries } = draft;
  const name = playerId => nameOf(app.state, playerId);
  const cards = cardsIn(game, i);
  const order = bidOrder(game, i);
  const deals = dealer(game, i);
  const bidding = draft.phase === 'bids';
  const field = bidding ? 'bid' : 'tricks';
  const waiting = order.filter(p => entries[p][field] === null);
  const total = sum(order.map(p => entries[p][field] ?? 0));
  const allBid = order.every(p => entries[p].bid !== null);
  const hooked = allBid && sum(order.map(p => entries[p].bid)) === cards;
  const others = order.slice(0, -1).map(p => entries[p].bid);
  const othersBid = !others.includes(null);
  const forbidden = othersBid ? forbiddenBid(cards, others) : null;
  const ready = !waiting.length && !hooked && (bidding || total === cards);

  // What this page remembers while it's open: whose numbers are showing.
  const ui = app.ui.screen;
  if (!('open' in ui)) ui.open = waiting[0] ?? null;

  const show = playerId => {
    ui.open = playerId;
    app.draw();
    const opened = ui.open && document.getElementById('row-' + ui.open);
    if (!opened) return;
    // The bottom bar covers part of the page, and grows when its message needs more lines.
    // When the whole row can't fit, the numbers matter most, so they're brought in last.
    for (const part of [opened, opened.querySelector('.nums')]) {
      part.style.scrollMarginBottom = `${document.querySelector('.bar').offsetHeight + 4}px`;
      part.scrollIntoView({ block: 'nearest' });
    }
  };
  const enter = (playerId, value) => {
    if (!round.change(s => (bidding ? setBid : setTricks)(s, i, playerId, value))) return;
    const at = order.indexOf(playerId);
    const next = [...order.slice(at + 1), ...order.slice(0, at)].find(p => entries[p][field] === null);
    // Once everyone has bid, a total that matches the cards sends it back to the dealer.
    const clash = bidding && !next && sum(order.map(p => (p === playerId ? value : entries[p].bid))) === cards;
    show(next ?? (clash ? deals : null));
  };
  const turnTo = phase => {
    if (!round.change(s => setPhase(s, i, phase))) return;
    const after = phase === 'tricks' ? order.find(p => entries[p].tricks === null) : null;
    ui.open = after ?? null;
    app.draw();
    scrollTo(0, 0);
  };

  const names = waiting.map(name);
  const need = names.length > 3 ? `${names.length} players` : listNames(names);
  const status = waiting.length ? `${need} still need${names.length > 1 ? '' : 's'} ${bidding ? 'a bid' : 'tricks'}`
    : hooked ? `Change a bid to ${bidding ? 'go on' : 'save'}`
      : bidding ? (total > cards ? `${total - cards} more bid than there are tricks` : `${plural(cards - total, 'trick')} nobody bid for`)
        : total !== cards ? (total < cards ? `${plural(cards - total, 'trick')} left over` : `${plural(total - cards, 'trick')} too many`)
          : fixing && !round.changed ? 'Nothing changed yet' : 'Every trick is accounted for';

  const forward = () => {
    if (waiting.length) { show(waiting[0]); app.toast(`${name(waiting[0])} still needs ${bidding ? 'a bid' : 'tricks'}`); return; }
    if (!ready) { app.toast(hooked ? `The bids can’t add up to ${cards}` : status); return; }
    if (bidding) { turnTo('tricks'); return; }
    if (!round.save()) return;
    app.toastNext(`Round ${n} ${fixing ? 'updated' : 'saved'}`);
    app.up(round.parent);
  };
  const drop = () => { if (round.drop()) { app.toastNext('Changes dropped'); app.up(round.parent); } };

  const pad = playerId => {
    const { bid, tricks } = entries[playerId];
    const isDealer = bidding && playerId === deals;
    return h('div', { class: 'pad' },
      !bidding && btn(`Made it: ${bid}`, () => enter(playerId, bid), { class: 'btn go made', 'data-k': 'made' + playerId, 'aria-pressed': String(tricks === bid) }),
      numberPad({ max: cards, value: entries[playerId][field], crossed: isDealer ? forbidden : null, choose: v => enter(playerId, v), id: playerId }),
      isDealer && othersBid && h('p', { class: 'note' }, forbidden === null ? `The bids are already over ${cards}, so ${name(playerId)} can bid anything.`
        : `${name(playerId)} can’t bid ${forbidden}. The bids can’t add up to ${cards}.`));
  };
  const line = playerId => {
    const { bid, tricks } = entries[playerId];
    const open = ui.open === playerId;
    const value = entries[playerId][field];
    const missed = !bidding && tricks !== null && tricks !== bid;
    return h('section', { class: open ? 'seatrow open' : 'seatrow', id: 'row-' + playerId, 'aria-label': name(playerId) },
      h('button', { type: 'button', class: 'line', 'data-k': 'row' + playerId, 'aria-expanded': String(open), onclick: () => show(open ? null : playerId) },
        h('span', { class: 'who' }, name(playerId), playerId === deals && [h('br'), h('span', { class: 'first' }, 'Dealer')],
          !bidding && h('small', {}, tricks === null ? `Bid ${bid}` : `Bid ${bid}, took ${tricks}`)),
        slots(bidding ? null : bid, tricks),
        h('span', { class: value === null ? 'pts none' : missed ? 'pts miss' : 'pts' },
          value === null ? h('span', { 'aria-label': 'Nothing entered yet' }, '–') : bidding ? String(bid) : signed(points(game.scoring, bid, tricks)))),
      open && pad(playerId));
  };

  return { body: [
    h('header', { class: 'top' }, btn('Back', () => app.up(round.parent), { 'data-k': 'back' }),
      h('h1', {}, `Round ${n}`, h('small', {}, `${plural(cards, 'card')}. ${name(deals)} ${fixing ? 'dealt' : 'deals'}`)),
      btn('Rules', () => app.rules(), { 'data-k': 'rules' }), round.quit()),
    h('div', { class: 'fill' }, order.map(line),
      fixing && round.changed && h('div', { class: 'inset gap' }, btn('Drop changes', drop, { class: 'btn wide', 'data-k': 'drop' }))),
    h('div', { class: 'bar' },
      hooked && h('div', { class: 'warn' }, `The bids add up to ${cards}, the same as the cards. ${name(deals)} dealt, so ${name(deals)} needs a different bid.`),
      h('div', { class: 'state' }, h('p', {}, status),
        h('div', { class: 'tally', 'aria-live': 'polite' }, `${total} of ${cards}`, h('small', {}, bidding ? 'tricks bid' : 'tricks taken'))),
      h('div', { class: 'row2' },
        !bidding && btn('Change bids', () => turnTo('bids'), { 'data-k': 'rebid' }),
        btn(bidding ? (fixing ? 'Back to tricks' : 'Play the round') : fixing ? 'Save changes' : 'Save round', forward, { class: 'btn go', 'data-k': 'forward', 'aria-disabled': String(!ready) }))),
  ] };
}
