import { h, btn } from './dom.js';
export const scoreboard = app => ({ body: [h('header', { class: 'top' }, btn('Home', () => app.up('/')), h('h1', {}, 'Total scores'))] });
