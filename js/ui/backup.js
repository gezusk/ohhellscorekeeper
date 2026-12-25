import { h, btn } from './dom.js';
export const backup = app => ({ body: [h('header', { class: 'top' }, btn('Back', () => app.up('/')), h('h1', {}, 'Backup'))] });
