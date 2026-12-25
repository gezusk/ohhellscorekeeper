import { h, btn } from './dom.js';
export const gameDetail = app => ({ body: [h('header', { class: 'top' }, btn('Back', () => app.up('/history')), h('h1', {}, 'Game'))] });
