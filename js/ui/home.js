import { h, btn, minus, plural, listNames, nameOf } from './dom.js';
import { installPanel, updateNotice } from './install.js';
import { schedule, standings, winners, isComplete } from '../scoring.js';

const REMIND_AFTER = 5;

const row = (app, path, title, detail) => h('a', { class: 'go-row', href: '#' + path, onclick: e => { e.preventDefault(); app.navigate(path); } },
  h('b', {}, title), detail && h('span', {}, detail));

function inProgress(app, game) {
  const names = winners(game).map(id => nameOf(app.state, id));
  const top = minus(standings(game)[0].total);
  const played = game.rounds.length, all = schedule(game.order, game.maxCards).length;
  const over = isComplete(game);
  const status = !played ? 'No rounds saved yet'
    : over ? `${listNames(names)} won with ${top}`
      : names.length === game.playerIds.length ? `Everyone is on ${top}`
        : `${listNames(names)} ${names.length === 1 ? 'leads' : 'lead'} with ${top}`;
  return h('section', { class: 'resume', 'aria-label': 'Game in progress' },
    h('p', {}, h('b', {}, over ? `After round ${played} of ${all}` : `Round ${played + 1} of ${all}`), h('br'), status),
    btn(over ? 'See the result' : 'Continue', () => app.navigate('/game'), { class: 'btn go' }));
}

export function home(app) {
  const { state } = app;
  const isNew = !state.players.length && !state.games.length;
  const unsaved = state.settings.finishedSinceBackup;
  return { body: [h('main', { class: 'home' },
    h('div', { class: 'brand' }, h('img', { src: 'logo.svg', alt: '', width: 126, height: 88 }), h('div', {}, h('h1', {}, 'Oh Hell'), h('p', { class: 'lead' }, 'Score keeper'))),
    isNew && h('p', { class: 'hint' }, 'Keep score, with history and stats for everyone you play with. It all stays on this device.'),
    updateNotice(),
    state.current && inProgress(app, state.current),
    btn('New game', () => app.navigate('/new'), { class: state.current ? 'btn wide tall' : 'btn go wide tall', 'data-k': 'new' }),
    unsaved >= REMIND_AFTER && h('section', { class: 'notice', 'aria-label': 'Backup reminder' },
      h('p', {}, `${plural(unsaved, 'game')} finished since your last backup. Clearing this browser’s data would erase them.`),
      btn('Back up now', () => app.navigate('/backup'))),
    h('nav', { class: 'go-rows', 'aria-label': 'Main' },
      row(app, '/history', 'History', state.games.length ? plural(state.games.length, 'game') : null),
      row(app, '/players', 'Players', state.players.length ? String(state.players.length) : null),
      h('button', { type: 'button', class: 'go-row', 'data-k': 'rules', onclick: () => app.rules() }, h('b', {}, 'Rules')),
      row(app, '/backup', 'Backup', null)),
    h('div', { class: 'foot' }, installPanel(app),
      h('p', { class: 'small' }, 'An unofficial score keeper, not associated with the makers of Oh Hell.')))] };
}
