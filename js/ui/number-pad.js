import { h } from './dom.js';

// How many buttons go across, so rows come out even and each stays big enough to tap.
const across = n => (n <= 6 ? n : n <= 8 ? 4 : n <= 10 ? 5 : 6);

// A button for every number from 0 to max. `crossed` is the one that isn't allowed, if any.
export function numberPad({ max, value, crossed = null, choose, id = '' }) {
  const n = max + 1;
  return h('div', { class: 'nums', style: `--n:${across(n)}` }, Array.from({ length: n }, (_, v) => {
    const no = v === crossed;
    return h('button', {
      type: 'button', class: no ? 'key no' : 'key', 'data-k': `n${id}-${v}`, disabled: no,
      'aria-label': no ? `${v}, not allowed` : null, 'aria-pressed': String(v === value), onclick: () => choose(v),
    }, String(v));
  }));
}
