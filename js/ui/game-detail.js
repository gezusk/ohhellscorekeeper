import { h, btn, nameOf, niceDate, plural } from './dom.js';
import { ORDERS, STYLES, cardsIn, isComplete, pointsIn, schedule, winners } from '../scoring.js';
import { deleteGame } from '../state.js';
import { resultText } from './history.js';
import { rankList, signed } from './scoreboard.js';
import { chartPanel } from './chart.js';
import { fixWaiting } from './round.js';

function cell(game, round, id) {
  const { bid, tricks } = round.entries[id];
  return h('td', {}, h('b', {}, signed(pointsIn(game, round, id))), h('small', {}, `${bid === tricks ? '' : '✕ '}bid ${bid}, took ${tricks}`));
}

export function gameDetail(app, { id }) {
  const game = app.state.games.find(g => g.id === id);
  if (!game) return { goTo: '/history' };
  const played = game.rounds.length;
  const remove = async () => {
    if (!await app.confirm({ title: 'Delete this game?', text: 'It leaves everyone’s stats too. This can’t be undone, unless it’s in a backup.', yes: 'Delete', no: 'Keep it' })) return;
    if (!app.change(s => deleteGame(s, id))) return;
    app.toastNext('Game deleted');
    app.up('/history');
  };
  const early = isComplete(game) ? '' : `, ended after round ${played} of ${schedule(game.order, game.maxCards).length}`;
  return { body: [
    h('header', { class: 'top' }, btn('Back', () => app.up('/history'), { 'data-k': 'back' }),
      h('h1', {}, resultText(app, game), h('small', {}, `${STYLES[game.scoring].name}, ${niceDate(game.finishedAt, true)}${early}`))),
    h('div', { class: 'fill' },
      rankList(app, game, 'Final scores', ({ playerId }) => ({
        small: `Made ${game.rounds.filter(r => r.entries[playerId].bid === r.entries[playerId].tricks).length} of ${plural(played, 'bid')}`,
      })),
      h('div', { class: 'inset' },
        chartPanel(app, game, winners(game)[0]),
        h('h2', {}, 'Every round'),
        h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': 'Round table' }, h('table', {},
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Cards'), game.playerIds.map(p => h('th', { scope: 'col' }, h('span', {}, nameOf(app.state, p)))))),
          h('tbody', {}, game.rounds.map((round, i) => h('tr', {},
            h('th', { scope: 'row' }, h('button', { type: 'button', 'data-k': 'fix' + i, 'aria-label': `Fix round ${i + 1}, ${plural(cardsIn(game, i), 'card')}`, onclick: () => app.navigate(`/history/${id}/round/${i + 1}`) },
              String(cardsIn(game, i)), fixWaiting(app, id, i) && h('small', {}, 'not saved'))),
            game.playerIds.map(p => cell(game, round, p))))))),
        h('p', { class: 'small' }, `${ORDERS[game.order].name}, most cards ${game.maxCards}. ✕ marks a missed bid. Tap a round’s cards to correct it.`),
        btn('Delete this game', remove, { class: 'btn wide', 'data-k': 'delete' })))] };
}
