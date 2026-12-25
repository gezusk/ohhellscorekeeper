// Installing on a phone, working offline, and moving to a new version.
import { h, btn } from './dom.js';

export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

const CHECK_EVERY = 15 * 60_000;
let offered = null; // the browser's own install prompt, on Android and computers
let waiting = null; // a new version, downloaded and ready

export function installPanel(app) {
  if (isInstalled()) return null;
  if (offered) {
    const install = () => { const prompt = offered; offered = null; prompt.prompt(); app.draw(); };
    return h('section', { class: 'notice side', 'aria-label': 'Install' },
      h('p', {}, 'Put Oh Hell on your home screen. It opens like any app, even with no connection.'), btn('Install', install, { 'data-k': 'install' }));
  }
  if (!isApple()) return null;
  // An iPhone keeps the installed app's data apart from Safari's, so players added first would be left behind.
  const used = app.state.players.length > 0;
  return h('section', { class: 'notice', 'aria-label': 'Install' },
    h('h2', {}, 'Put it on your home screen'),
    h('ol', {}, h('li', {}, 'Tap Share. In Safari it may be under the ••• button.'), h('li', {}, 'Tap ', h('b', {}, 'Add to Home Screen'), '.'), h('li', {}, 'Open Oh Hell from its new icon.')),
    h('p', {}, used ? 'The installed app starts empty. To bring your players and games along, save a backup here first, then load it there.'
      : 'Install before you add players. The installed app keeps its own list.'));
}

export function updateNotice() {
  if (!waiting) return null;
  const update = () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    waiting.postMessage('update');
  };
  return h('section', { class: 'notice side', 'aria-label': 'Update' }, h('p', {}, h('b', {}, 'A new version is ready.'), ' Your players and games stay.'), btn('Update now', update, { 'data-k': 'update' }));
}

export async function setUpInstall(app) {
  addEventListener('beforeinstallprompt', event => { event.preventDefault(); offered = event; app.draw(); });
  addEventListener('appinstalled', () => { offered = null; app.draw(); });
  if (!('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const look = () => {
      // With nothing in charge yet this is the first visit, not an update.
      const ready = navigator.serviceWorker.controller ? registration.waiting : null;
      if (ready !== waiting) { waiting = ready; app.draw(); }
    };
    const follow = () => registration.installing?.addEventListener('statechange', look);
    registration.addEventListener('updatefound', follow);
    follow();
    look();
    // An installed app can stay open for days, so check again when it comes back to the front.
    let checked = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || Date.now() - checked < CHECK_EVERY) return;
      checked = Date.now();
      registration.update().catch(() => {}); // no connection: try next time
    });
  } catch { /* the app still works, just not offline */ }
}
