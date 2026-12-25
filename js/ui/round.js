import { h, btn } from './dom.js';
export const enterRound = (app, { id }) => ({ body: [h('header', { class: 'top' }, btn('Back', () => app.up(id ? `/history/${id}` : '/game')), h('h1', {}, 'Round'))] });
