import { h, btn, minus, listNames, nameOf, plural } from './dom.js';
import { standings, winners, isComplete, dealer, cardsIn, schedule, pointsIn } from '../scoring.js';
import { draftChanged, undoLastRound } from '../state.js';
import { quitButton, toHistory, roundNames } from './quit.js';

export const signed = n => (n > 0 ? '+' : '') + minus(n);

export function madeIt(game, round) {
  const made = game.playerIds.filter(id => round.entries[id].bid === round.entries[id].tricks).length;
  return made === game.playerIds.length ? 'Everyone made it' : made ? `${made} made it` : 'Nobody made it';
}

export function rankList(app, game, label, detail) {
  return h('ol', { class: 'ranks', 'aria-label': label }, standings(game).map(s => {
    const extra = detail(s);
    const name = nameOf(app.state, s.playerId);
    return h('li', { class: extra.deals ? 'rank starts' : 'rank', 'data-name': name },
      h('span', { class: 'pl' }, String(s.place)),
      h('div', { class: 'nm' }, name, extra.deals && [h('br'), h('span', { class: 'first' }, extra.deals)], extra.small && h('small', {}, extra.small)),
      h('span', { class: 'tot' }, minus(s.total)));
  }));
}

export function scoreboard(app) {
  const { state } = app;
  const game = state.current;
  if (!game) return { goTo: '/' };
  const n = game.rounds.length;
  const all = schedule(game.order, game.maxCards).length;
  const over = isComplete(game);
  const winning = winners(game).map(id => nameOf(state, id));
  const nextStarted = draftChanged(state, n);
  const last = game.rounds.at(-1);

  const undo = () => { if (app.change(undoLastRound)) app.navigate(`/round/${n}`); };
  const finish = async () => {
    const loose = Object.keys(state.drafts).map(Number).filter(i => draftChanged(state, i));
    if (loose.length && !await app.confirm({
      title: 'Finish without those changes?', text: `Your changes to ${roundNames(loose)} aren’t saved. Finishing drops them.`, yes: 'Finish game', no: 'Go back',
    })) return;
    toHistory(app);
  };
  const lastRound = id => {
    const { bid, tricks } = last.entries[id];
    return `Bid ${bid}, took ${tricks}, ${signed(pointsIn(game, last, id))}`;
  };

  return { body: [
    h('header', { class: 'top' }, btn('Home', () => app.up('/'), { 'data-k': 'home' }),
      h('h1', {}, over ? `${listNames(winning)} ${winning.length > 1 ? 'share the win' : 'wins'}` : 'Total scores',
        h('small', {}, n ? `After round ${n} of ${all}` : `No rounds yet, ${all} to play`)),
      btn('Rules', () => app.rules(), { 'data-k': 'rules' }), quitButton(app, game)),
    h('div', { class: 'fill' },
      rankList(app, game, 'Total scores', ({ playerId }) => ({
        deals: !over && playerId === dealer(game, n) && `Deals round ${n + 1}`,
        small: last && lastRound(playerId),
      })),
      n > 0 && h('div', { class: 'rounds' },
        !nextStarted && btn('Undo last round', undo, { class: 'btn wide', 'data-k': 'undo' }),
        h('h2', {}, 'Fix a round'),
        game.rounds.map((round, i) => h('button', { type: 'button', 'data-k': 'fix' + i, onclick: () => app.navigate(`/round/${i + 1}`) },
          h('span', {}, `Round ${i + 1}, ${draftChanged(state, i) ? 'changes not saved' : plural(cardsIn(game, i), 'card')}`), h('span', {}, madeIt(game, round)))).reverse())),
    h('div', { class: 'bar' }, over
      ? btn('Finish game', finish, { class: 'btn go wide', 'data-k': 'finish' })
      : btn(`${nextStarted ? 'Continue' : 'Enter'} round ${n + 1}`, () => app.navigate(`/round/${n + 1}`), { class: 'btn go wide', 'data-k': 'enter' })),
  ] };
}
