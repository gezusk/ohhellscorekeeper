// The rules, in a sheet over whatever page is open, so nothing on that page is disturbed.
import { h, btn } from './dom.js';
import { SECTIONS, topics, searchRules } from '../rules.js';

export function openRules(game) {
  const inUse = game ? [game.scoring, game.order] : [];
  const entry = t => h('article', {},
    h('h3', {}, t.title, inUse.includes(t.id) && h('span', { class: 'first' }, 'In this game')),
    t.own && h('p', { class: 'own' }, t.own),
    t.body.map(b => h('p', {}, b)),
    t.example && h('p', {}, t.example));
  const list = h('div', {});
  const fill = query => {
    const found = searchRules(query);
    list.replaceChildren(...(!query.trim() ? SECTIONS.flatMap(s => [h('h2', { class: 'sec' }, s.title), ...topics.filter(t => t.section === s.id).map(entry)])
      : found.length ? found.map(entry)
        : [h('p', { class: 'gap' }, 'No rule matches that. Try a word like “trump”, “dealer” or “tie”.')]));
  };
  const sheet = h('dialog', { class: 'sheet', 'aria-label': 'Rules', onclose: () => sheet.remove(), onclick: e => { if (e.target === sheet) sheet.close(); } },
    h('div', { class: 'rules' },
      h('header', {}, h('h1', {}, 'Rules'), btn('Close', () => sheet.close())),
      h('input', { type: 'search', placeholder: 'Search, for example “trump”', 'aria-label': 'Search the rules', oninput: e => fill(e.target.value) }),
      list,
      h('p', { class: 'gap' }, 'Written in our own words, with help from Trickster Cards’ guide to Oh Hell.')));
  fill('');
  document.body.append(sheet);
  sheet.showModal();
}
