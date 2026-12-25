// Running totals: every player's line, with one picked out.
// The quiet lines show the pack; the bright one is the player whose name is tapped, so nobody is told apart by colour alone.
import { h, svg, btn, minus, nameOf } from './dom.js';
import { pointsIn } from '../scoring.js';

const W = 360, H = 230, LEFT = 38, RIGHT = 14, TOP = 14, BOTTOM = 26;

export function runningTotals(game) {
  return Object.fromEntries(game.playerIds.map(id => {
    let sum = 0;
    return [id, [0, ...game.rounds.map(r => (sum += pointsIn(game, r, id)))]];
  }));
}

function steps(low, high) {
  const size = [2, 5, 10, 25, 50, 100, 200, 250, 500, 1000, 5000].find(s => (high - low) / s <= 5) ?? 10000;
  const first = Math.ceil(low / size) * size;
  return Array.from({ length: Math.floor((high - first) / size) + 1 }, (_, i) => first + i * size);
}

export function runningTotalsChart(game, lit, at = null) {
  const lines = runningTotals(game);
  const values = Object.values(lines).flat();
  const low = Math.min(0, ...values);
  const high = Math.max(10, ...values);
  const n = game.rounds.length;
  const x = i => LEFT + (W - LEFT - RIGHT) * i / n;
  const y = v => TOP + (H - TOP - BOTTOM) * (high - v) / (high - low);
  const path = id => lines[id].map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const every = Math.ceil(n / 8);
  const point = at ?? n;
  return svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Running totals by round. The same numbers are in the table below.' },
    steps(low, high).map(v => [
      svg('line', { class: 'grid', x1: LEFT, x2: W - RIGHT, y1: y(v), y2: y(v) }),
      svg('text', { x: LEFT - 6, y: y(v) + 4, 'text-anchor': 'end' }, minus(v))]),
    lines[lit].map((_, i) => i > 0 && (i % every === 0 || n <= 8) && svg('text', { x: x(i), y: H - 8, 'text-anchor': 'middle' }, String(i))),
    at !== null && svg('line', { class: 'guide', x1: x(at), x2: x(at), y1: TOP, y2: H - BOTTOM }),
    game.playerIds.filter(id => id !== lit).map(id => svg('path', { class: 'line', 'data-player': id, d: path(id) })),
    svg('path', { class: 'line lit', 'data-player': lit, d: path(lit) }),
    svg('circle', { class: 'dot', cx: x(point), cy: y(lines[lit][point]), r: 5 }));
}

export function chartPanel(app, game, firstLit) {
  const ui = app.ui.screen;
  const lit = game.playerIds.includes(ui.lit) ? ui.lit : firstLit;
  const at = ui.at ?? null;
  const totals = runningTotals(game)[lit];
  const name = nameOf(app.state, lit);
  const chart = runningTotalsChart(game, lit, at);
  const read = e => {
    const box = chart.getBoundingClientRect();
    const along = ((e.clientX - box.left) / box.width * W - LEFT) / (W - LEFT - RIGHT);
    const nearest = Math.min(game.rounds.length, Math.max(1, Math.round(along * game.rounds.length)));
    if (nearest !== ui.at) { ui.at = nearest; app.draw(); }
  };
  return h('section', { class: 'totals', 'aria-label': 'Running totals' },
    h('h2', {}, 'How it went'),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Highlight a player' }, game.playerIds.map(id =>
      btn(nameOf(app.state, id), () => { ui.lit = id; ui.at = null; app.draw(); }, { 'data-k': 'lit' + id, 'aria-pressed': String(id === lit) }))),
    h('p', { class: 'readout', 'aria-live': 'polite' }, at === null ? `${name} finished on ${minus(totals.at(-1))}` : `After round ${at}, ${name} had ${minus(totals[at])}`),
    h('div', { class: 'plot', onpointerdown: read, onpointermove: e => { if (e.pointerType === 'mouse' || e.buttons) read(e); } }, chart),
    h('p', { class: 'small' }, 'Totals, round by round. Tap the chart to read a round.'));
}
