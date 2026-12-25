import { h, btn } from './dom.js';
export const history = app => ({ body: [h('header', { class: 'top' }, btn('Back', () => app.up('/')), h('h1', {}, 'History'))] });
