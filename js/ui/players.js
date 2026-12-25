import { h, btn, onEnter, plural } from './dom.js';
import { refusalForName } from './new-game.js';
import { addPlayer, renamePlayer, setHidden, deletePlayer, newId } from '../state.js';
import { playerStats } from '../stats.js';
import { statsPanel } from './player-stats.js';

export function playerList(app) {
  const { state } = app;
  const ui = app.ui.screen;
  const byName = [...state.players].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  const line = p => {
    const s = playerStats(state, p.id, 'all');
    const path = `/players/${p.id}`;
    return h('a', { class: 'go-row', href: '#' + path, onclick: e => { e.preventDefault(); app.navigate(path); } },
      h('b', {}, p.name), h('span', {}, s.games ? `${plural(s.wins, 'win')} in ${plural(s.games, 'game')}` : 'No games yet'));
  };
  const add = () => {
    if (!app.change(s => addPlayer(s, ui.name ?? '', newId()), refusalForName(app, ui.name ?? ''))) return;
    app.toast(`${ui.name.trim()} added`);
    ui.name = '';
    app.draw();
  };
  const hidden = byName.filter(p => p.hidden);
  return { body: [
    h('header', { class: 'top' }, btn('Back', () => app.up('/'), { 'data-k': 'back' }), h('h1', {}, 'Players')),
    h('main', {},
      !state.players.length && h('p', { class: 'hint' }, 'Nobody here yet. Add the people you play with, and their stats build up as you finish games.'),
      h('div', { class: 'go-rows' }, byName.filter(p => !p.hidden).map(line)),
      h('div', { class: 'add-row' },
        h('input', { type: 'text', 'data-k': 'name', placeholder: 'Name', 'aria-label': 'New player’s name', maxlength: 40, autocomplete: 'off', value: ui.name ?? '', oninput: e => { ui.name = e.target.value; }, onkeydown: onEnter(add) }),
        btn('Add player', add)),
      hidden.length > 0 && [h('h2', {}, 'Hidden from New game'), h('div', { class: 'go-rows' }, hidden.map(line))])] };
}

function editPanel(app, player, ui) {
  const played = [...app.state.games, app.state.current].some(g => g?.playerIds.includes(player.id));
  const rename = () => {
    if (app.change(s => renamePlayer(s, player.id, ui.name), refusalForName(app, ui.name))) app.toast('Name saved');
  };
  const remove = async () => {
    if (!await app.confirm({ title: `Delete ${player.name}?`, text: 'They haven’t played any games, so nothing else changes.', yes: 'Delete', no: 'Cancel' })) return;
    if (app.change(s => deletePlayer(s, player.id))) app.up('/players');
  };
  return h('section', { class: 'panel', 'aria-label': `Edit ${player.name}` },
    h('label', { for: 'rename' }, 'Name'),
    h('div', { class: 'add-row' },
      h('input', { id: 'rename', type: 'text', 'data-k': 'rename', maxlength: 40, autocomplete: 'off', value: ui.name, oninput: e => { ui.name = e.target.value; }, onkeydown: onEnter(rename) }),
      btn('Save name', rename)),
    btn(player.hidden ? 'Bring back to New game' : 'Hide from New game', () => app.change(s => setHidden(s, player.id, !player.hidden)), { class: 'btn wide', 'data-k': 'hide' }),
    h('p', { class: 'small' }, player.hidden ? 'They’re hidden from New game. Their games and stats are kept.' : 'Hiding keeps their games and stats.'),
    played ? h('p', { class: 'small' }, `${player.name} has played games, so they can’t be deleted.`)
      : btn(`Delete ${player.name}`, remove, { class: 'btn wide' }));
}

export function playerPage(app, { id }) {
  const player = app.state.players.find(p => p.id === id);
  if (!player) return { goTo: '/players' };
  const ui = app.ui.screen;
  ui.name ??= player.name;
  return { body: [
    h('header', { class: 'top' }, btn('Back', () => app.up('/players'), { 'data-k': 'back' }), h('h1', {}, player.name),
      btn(ui.editing ? 'Done' : 'Edit', () => { ui.editing = !ui.editing; ui.name = player.name; app.draw(); }, { 'data-k': 'edit' })),
    h('main', {}, ui.editing && editPanel(app, player, ui), statsPanel(app, player))] };
}
