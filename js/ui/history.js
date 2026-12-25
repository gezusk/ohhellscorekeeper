import { h, btn, listNames, nameOf, niceDate, plural, minus } from './dom.js';
import { STYLES, isComplete, standings, winners } from '../scoring.js';
import { usedStyles } from '../stats.js';

const newestFirst = games => [...games].sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));

// The filter in use, or all games if the last game with that style has been deleted.
export const filterFor = (state, value) => (usedStyles(state).includes(value) ? value : 'all');

export function filterRow(state, value, choose) {
  const styles = usedStyles(state).map(style => [style, STYLES[style].name]);
  return styles.length > 0 && h('div', { class: 'chips filters', role: 'group', 'aria-label': 'Which games' },
    [['all', 'All'], ...styles].map(([key, label]) => btn(label, () => choose(key), { 'data-k': 'f-' + key, 'aria-pressed': String(value === key) })));
}

export function resultText(app, game) {
  const names = winners(game).map(id => nameOf(app.state, id));
  return names.length === 1 ? `${names[0]} won` : `${listNames(names)} shared the win`;
}

export function history(app) {
  const { state } = app;
  const ui = (app.ui.history ??= { filter: 'all', player: '' });
  const filter = filterFor(state, ui.filter);
  const players = state.players.filter(p => state.games.some(g => g.playerIds.includes(p.id))).sort((a, b) => a.name.localeCompare(b.name));
  const who = players.some(p => p.id === ui.player) ? ui.player : ''; // their last game may have been deleted
  const shown = newestFirst(state.games).filter(g => (filter === 'all' || g.scoring === filter) && (!who || g.playerIds.includes(who)));
  const set = change => { Object.assign(ui, change); app.draw(); };
  const header = h('header', { class: 'top' }, btn('Back', () => app.up('/'), { 'data-k': 'back' }), h('h1', {}, 'History'));
  if (!state.games.length) return { body: [header, h('main', {}, h('p', { class: 'hint' }, 'Finished games show up here, with every round. Tap Finish game after the last round, or Quit to stop early and save.'))] };
  return { body: [header, h('main', {},
    filterRow(state, filter, value => set({ filter: value })),
    h('div', { class: 'pick' }, h('label', { for: 'who' }, 'Player'),
      h('select', { id: 'who', 'data-k': 'who', onchange: e => set({ player: e.target.value }) },
        h('option', { value: '' }, 'Everyone'), players.map(p => h('option', { value: p.id, selected: who === p.id }, p.name)))),
    shown.length ? h('ol', { class: 'go-rows plain', 'aria-label': 'Finished games' }, shown.map(g => h('li', {},
      h('a', { class: 'go-row', href: `#/history/${g.id}`, onclick: e => { e.preventDefault(); app.navigate(`/history/${g.id}`); } },
        h('b', {}, resultText(app, g), h('small', {}, `${STYLES[g.scoring].name}, ${plural(g.playerIds.length, 'player')}${isComplete(g) ? '' : ', ended early'}`)),
        h('span', {}, niceDate(g.finishedAt), h('small', {}, minus(standings(g)[0].total)))))))
      : h('p', { class: 'hint' }, 'No games match. Try All, or Everyone.'))] };
}
