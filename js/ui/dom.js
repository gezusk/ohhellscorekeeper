// Building page elements. Text is always added as text, never as HTML.
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  setProps(el, props);
  el.append(...children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false));
  return el;
}

export function svg(tag, props, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  setProps(el, props);
  el.append(...children.flat(Infinity).filter(Boolean));
  return el;
}

function setProps(el, props) {
  for (const [name, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith('on')) el.addEventListener(name.slice(2), value);
    else if (name === 'style') el.style.cssText = value;
    else el.setAttribute(name, value === true ? '' : value);
  }
}

export const btn = (label, onclick, props = {}) => h('button', { type: 'button', class: 'btn', onclick, ...props }, label);

// Runs something when Enter is pressed. Without preventDefault, the key press would also land on whatever gets the focus next.
export const onEnter = fn => event => { if (event.key === 'Enter') { event.preventDefault(); fn(); } };

// ---------- words and numbers ----------

export const minus = n => String(n).replace('-', '−');
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const listNames = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
export const nameOf = (state, id) => state.players.find(p => p.id === id)?.name ?? '?';

export function niceDate(iso, withYear = false) {
  const date = new Date(iso);
  const year = withYear || date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year });
}

// What each refusal from state.js means to the person using the app.
export function refusalText(code) {
  return {
    'name-empty': 'Type a name first',
    'name-taken': 'That name is already on the list',
    'has-games': 'They’re in saved games, so they can only be hidden',
    'next-round-started': 'The next round already has bids in it',
    'round-has-problems': 'This round isn’t ready to save',
    'bids-not-ready': 'The bids aren’t ready yet',
    'no-rounds': 'No rounds are saved yet',
    'game-in-progress': 'There’s already a game in progress',
  }[code] ?? 'That didn’t work. Go back and try again.';
}
