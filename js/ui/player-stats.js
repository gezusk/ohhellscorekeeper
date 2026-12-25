import { h, btn, minus, nameOf } from './dom.js';
import { STYLES } from '../scoring.js';
import { playerStats, headToHead, finishes } from '../stats.js';
import { filterFor, filterRow } from './history.js';

const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th');
const percent = (part, whole) => `${Math.round(100 * part / whole)}%`;
const RECENT = 21;

export function statsPanel(app, player) {
  const { state } = app;
  const ui = (app.ui.stats ??= { filter: 'all' });
  const filter = filterFor(state, ui.filter);
  const s = playerStats(state, player.id, filter);
  const line = (term, value, note) => h('div', {}, h('dt', {}, term), h('dd', {}, value), note && h('small', {}, note));
  const chooser = filterRow(state, filter, value => { ui.filter = value; app.draw(); });
  if (!s.games) {
    return [chooser, h('p', { class: 'hint gap' }, `${player.name} hasn’t finished a ${filter === 'all' ? '' : `${STYLES[filter].name} `}game yet. Stats show up here after the first one.`)];
  }
  // One figure when there's one scoring style, and a labelled figure for each when there are more.
  const each = show => (s.byStyle.length === 1 ? show(s.byStyle[0])
    : s.byStyle.map(b => h('span', { class: 'by' }, h('small', {}, STYLES[b.scoring].name), show(b))));
  const recent = finishes(state, player.id, filter).slice(0, RECENT);
  return [chooser,
    h('div', { class: 'head' }, h('h2', {}, 'Finishes'), h('span', {}, 'Newest first')),
    h('ol', { class: 'finishes', 'aria-label': 'Finishes, newest first' }, recent.map(({ place }) =>
      h('li', { class: place === 1 ? 'won' : null, 'aria-label': ordinal(place) }, String(place), place === 1 && h('small', {}, 'won')))),
    h('dl', { class: 'gap' },
      line('Wins', `${s.wins} of ${s.games}`, `${percent(s.wins, s.games)} of games${s.sharedWins ? `, ${s.sharedWins} of them shared` : ''}`),
      line('Bids made', `${s.made} of ${s.rounds}`, `${percent(s.made, s.rounds)} of rounds`),
      s.zeroBids ? line('Zero bids made', `${s.zeroMade} of ${s.zeroBids}`, `${percent(s.zeroMade, s.zeroBids)} of the times ${player.name} bid zero`)
        : line('Zero bids made', h('span', { class: 'none' }, 'No data yet')),
      line('Took too few', String(s.tookFewer), 'Rounds missed by taking fewer than the bid'),
      line('Took too many', String(s.tookMore), 'Rounds missed by taking more than the bid'),
      line('Average finish', `${s.avgFinish.toFixed(1)} of ${s.avgGroup.toFixed(1)}`, 'Place, out of the average number of players'),
      line('Average round', each(b => minus(b.avgRound.toFixed(1)))),
      line('Best round', each(({ bestRound: { points, gameId } }) => btn(minus(points), () => app.navigate(`/history/${gameId}`), { class: 'text', 'aria-label': `${minus(points)}, see that game` })), 'Tap a score to see that game')),
    h('h2', {}, 'Against others'),
    headToHead(state, player.id, filter).map(v => h('div', { class: 'versus' },
      h('p', {}, h('b', {}, nameOf(state, v.opponentId)), h('span', {}, `Ahead ${v.ahead}, behind ${v.behind}${v.tied ? `, tied ${v.tied}` : ''}`)),
      h('div', { class: 'split', 'aria-hidden': 'true' }, [['a', v.ahead], ['t', v.tied], ['b', v.behind]].map(([c, n]) => n > 0 && h('i', { class: c, style: `flex:${n}` })))))];
}
