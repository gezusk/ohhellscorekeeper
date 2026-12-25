import { h, btn, onEnter, nameOf, plural, refusalText } from './dom.js';
import { STYLES, ORDERS, schedule, maxCardsFor, isComplete } from '../scoring.js';
import { addPlayer, newId, nameKey, pickerPlayers, lastGamePlayerIds, startGame, discardCurrent, finishGame } from '../state.js';
import { askAboutGame } from './quit.js';

// Choices survive leaving the screen, and are cleared once a game starts.
// `wanted` is the card count asked for. A bigger group can lower what's played, and it comes back if they leave.
function choicesFor(app) {
  const { order, scoring, maxCards } = app.state.settings.last;
  return (app.ui.newGame ??= { order, scoring, wanted: maxCards, picked: [], adding: false, name: '' });
}

const choose = (id, label, options, value, pick) => h('div', {}, h('label', { for: id }, label),
  h('select', { id, 'data-k': id, onchange: e => pick(e.target.value) }, Object.entries(options).map(([key, { name }]) => h('option', { value: key, selected: key === value }, name))));

export function refusalForName(app, name) {
  return code => {
    const other = app.state.players.find(p => nameKey(p.name) === nameKey(name));
    if (code !== 'name-taken' || !other) return refusalText(code);
    return other.hidden ? `${other.name} is hidden. Bring them back from Players.` : `${other.name} is already on the list`;
  };
}

export function newGame(app) {
  const { state } = app;
  const c = choicesFor(app);
  const list = pickerPlayers(state);
  c.picked = c.picked.filter(id => list.some(p => p.id === id));
  const n = c.picked.length;
  const last = lastGamePlayerIds(state);
  const group = plural(Math.max(n, 2), 'player');
  const limit = maxCardsFor(Math.max(n, 2));
  const cards = Math.min(c.wanted, limit);
  const set = change => () => { Object.assign(c, change); app.draw(); };
  const toggle = id => set({ picked: c.picked.includes(id) ? c.picked.filter(x => x !== id) : [...c.picked, id] });

  const deal = by => () => {
    const wanted = cards + by;
    if (wanted > limit) app.toast(`${limit} is the most for ${group}`);
    else if (wanted > 0) set({ wanted })();
  };

  const add = () => {
    const id = newId();
    if (!app.change(s => addPlayer(s, c.name, id), refusalForName(app, c.name))) return;
    Object.assign(c, { picked: [...c.picked, id], adding: false, name: '' });
    app.draw();
    document.querySelector('[data-k=add]').focus();
  };

  const start = async () => {
    if (n < 2) { app.toast('Pick at least 2 players'); return; }
    const choice = app.state.current ? await askAboutGame(app, true) : 'discard';
    if (!choice) return;
    const options = { order: c.order, scoring: c.scoring, maxCards: cards, playerIds: c.picked };
    if (!app.change(s => startGame(choice === 'save' ? finishGame(s) : discardCurrent(s), options))) return;
    app.ui.newGame = null;
    app.navigate('/game', { replace: true });
    app.navigate('/round/1');
  };

  return { body: [
    h('header', { class: 'top' }, btn('Back', () => app.up('/'), { 'data-k': 'back' }), h('h1', {}, 'New game')),
    h('main', {},
      state.current && h('div', { class: 'resume' }, h('p', {}, isComplete(state.current) ? 'Your last game isn’t finished yet.' : `Your last game is still going, on round ${state.current.rounds.length + 1}.`), btn('Go back to it', () => app.navigate('/game', { replace: true }))),
      h('div', { class: 'setup' },
        choose('order', 'Round order', ORDERS, c.order, order => set({ order })()),
        h('div', {}, choose('scoring', 'Scoring', STYLES, c.scoring, scoring => set({ scoring })()), h('p', { class: 'small' }, STYLES[c.scoring].rule)),
        h('div', {}, h('span', { class: 'label', id: 'cards-label' }, 'Most cards'),
          h('div', { class: 'count', role: 'group', 'aria-labelledby': 'cards-label' },
            btn('−', deal(-1), { 'data-k': 'fewer', 'aria-label': 'Fewer cards' }), h('output', {}, String(cards)), btn('+', deal(1), { 'data-k': 'more', 'aria-label': 'More cards' }),
            h('p', { class: 'small' }, plural(schedule(c.order, cards).length, 'round'), cards < c.wanted && `. ${limit} is the most for ${group}`)))),
      h('div', { class: 'head' }, h('h2', {}, 'Who’s playing?'), h('span', {}, n ? `${n} picked` : '')),
      !list.length && h('p', { class: 'hint' }, 'Add the people you play with. They’ll be here to pick next time.'),
      last.length > 1 && btn(`Same ${last.length} as last game`, set({ picked: last }), { class: 'btn wide', 'data-k': 'same' }),
      h('div', { class: 'people' }, list.map(p => {
        const seat = c.picked.indexOf(p.id);
        return h('button', { type: 'button', 'data-k': 'p' + p.id, 'aria-pressed': String(seat >= 0), 'aria-label': p.name, onclick: toggle(p.id) },
          seat >= 0 && h('span', { class: 'seat' }, String(seat + 1)), h('span', {}, p.name));
      }), !c.adding && h('button', { type: 'button', class: 'dashed', 'data-k': 'add', onclick: () => { set({ adding: true })(); document.getElementById('new-name').focus(); } }, 'Add player')),
      c.adding && h('div', { class: 'add-row' },
        h('input', { id: 'new-name', type: 'text', 'data-k': 'name', placeholder: 'Name', 'aria-label': 'New player’s name', maxlength: 40, autocomplete: 'off', value: c.name, oninput: e => { c.name = e.target.value; }, onkeydown: onEnter(add) }),
        btn('Add', add)),
      n > 1 && [h('div', { class: 'head' }, h('h2', {}, 'Seating order'), h('span', {}, 'Drag, or use the arrows')), seating(app, c)]),
    h('div', { class: 'bar' }, btn(n < 2 ? 'Pick at least 2 players' : `Start with ${n} players`, start, { class: 'btn go wide', 'data-k': 'start', 'aria-disabled': String(n < 2) })),
  ] };
}

function seating(app, c) {
  const move = (i, by) => () => {
    const j = i + by;
    if (j < 0 || j >= c.picked.length) return;
    const next = [...c.picked];
    [next[i], next[j]] = [next[j], next[i]];
    c.picked = next;
    app.draw();
  };
  return h('ol', { class: 'seats', 'aria-label': 'Seating order' }, c.picked.map((id, i) => {
    const name = nameOf(app.state, id);
    return h('li', { 'data-id': id, 'data-name': name },
      h('span', { class: 'grip', 'aria-hidden': 'true', onpointerdown: e => drag(e, app, ids => { c.picked = ids; }) }, '☰'),
      h('span', { class: 'nm' }, name, i === 0 && h('small', {}, 'Deals first')),
      h('button', { type: 'button', 'data-k': 'up' + id, 'aria-label': `Move ${name} up`, 'aria-disabled': String(i === 0), onclick: move(i, -1) }, '▲'),
      h('button', { type: 'button', 'data-k': 'down' + id, 'aria-label': `Move ${name} down`, 'aria-disabled': String(i === c.picked.length - 1), onclick: move(i, 1) }, '▼'));
  }));
}

function drag(event, app, setOrder) {
  if (event.button) return;
  event.preventDefault();
  const item = event.target.closest('li');
  const list = item.parentNode;
  const pointer = event.pointerId;
  const grabbed = event.clientY - item.getBoundingClientRect().top;
  const edge = 90; // near the top or bottom of the screen, the page scrolls
  let y = event.clientY;
  let frame;
  app.pause(true);
  item.classList.add('held');

  const place = () => {
    item.style.transform = '';
    const want = y - grabbed;
    const middle = want + item.offsetHeight / 2;
    for (let next; (next = item.nextElementSibling) && middle > next.getBoundingClientRect().top;) list.insertBefore(next, item);
    for (let before; (before = item.previousElementSibling) && middle < before.getBoundingClientRect().bottom;) list.insertBefore(before, item.nextElementSibling);
    item.style.transform = `translateY(${want - item.getBoundingClientRect().top}px)`;
  };
  const tick = () => {
    if (y < edge) scrollBy(0, -8);
    else if (y > innerHeight - edge - 70) scrollBy(0, 8);
    place();
    frame = requestAnimationFrame(tick);
  };
  const moved = e => { if (e.pointerId === pointer) { y = e.clientY; place(); } };
  const ended = e => {
    if (e.pointerId !== pointer) return;
    cancelAnimationFrame(frame);
    removeEventListener('pointermove', moved);
    removeEventListener('pointerup', ended);
    removeEventListener('pointercancel', ended);
    app.pause(false);
    setOrder([...list.children].map(li => li.dataset.id));
    app.draw();
  };
  addEventListener('pointermove', moved);
  addEventListener('pointerup', ended);
  addEventListener('pointercancel', ended);
  frame = requestAnimationFrame(tick);
}
