import { h, btn, listNames, niceDate, plural } from './dom.js';
import { markBackedUp } from '../state.js';
import { writeBackup, readBackup, addBackup, replaceWithBackup } from '../backup.js';
import { isApple } from './install.js';

const REFUSED = {
  'not-a-backup': 'That file isn’t an Oh Hell backup. Nothing was changed.',
  damaged: 'That backup is damaged, so it wasn’t used. Nothing was changed.',
  'newer-version': 'That backup is from a newer version of Oh Hell. Update the app, then try again.',
};

// iPhones save files through the Share sheet; everything else downloads them.
async function handOver(text) {
  const name = `ohhell-${new Date().toLocaleDateString('sv')}.backup.json`;
  const file = new File([text], name, { type: 'application/json' });
  if (isApple() && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (error) { if (error.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file);
  const link = h('a', { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

export function backup(app) {
  const ui = app.ui.screen;
  const { state } = app;
  const save = async () => {
    if (!await handOver(writeBackup(markBackedUp(app.state)))) return;
    app.change(markBackedUp);
    app.toast('Backup saved');
  };
  const load = async e => {
    const [file] = e.target.files;
    if (!file) return;
    ui.file = readBackup(await file.text());
    app.draw();
  };
  const add = () => {
    let result;
    if (!app.change(s => { result = addBackup(s, ui.file.data); return result.state; })) return;
    ui.file = null;
    app.draw();
    app.toast(`${plural(result.added, 'game')} added${result.skipped ? `, ${result.skipped} already here` : ''}${result.inProgress === 'added' ? ', and the game in progress' : ''}`);
  };
  const replace = async () => {
    if (!await app.confirm({ title: 'Replace everything?', text: 'All players and games on this device are deleted and swapped for the ones in the file.', yes: 'Replace', no: 'Cancel' })) return;
    const { data } = ui.file;
    if (!app.change(() => replaceWithBackup(data))) return;
    ui.file = null;
    app.draw();
    app.toast('Everything was replaced');
  };
  const holds = (players, games, inProgress) => listNames([plural(players, 'player'), plural(games, 'finished game'), inProgress && 'a game in progress'].filter(Boolean));
  const inside = ({ players, games, inProgress, from, to }) => {
    const first = from && niceDate(from, true), last = to && niceDate(to, true);
    return `${holds(players, games, inProgress)}${from ? (first === last ? `, from ${first}` : `, from ${first} to ${last}`) : ''}`;
  };

  return { body: [
    h('header', { class: 'top' }, btn('Back', () => app.up('/'), { 'data-k': 'back' }), h('h1', {}, 'Backup')),
    h('main', {},
      h('p', { class: 'hint' }, 'Your players and games are only on this device. A backup is one file with all of it, for safekeeping or for moving to another phone.'),
      h('h2', {}, 'Save'),
      h('p', { class: 'hint' }, `${holds(state.players.length, state.games.length, !!state.current)} on this device.`),
      btn('Save a backup', save, { class: 'btn go wide gap', 'data-k': 'save' }),
      h('h2', {}, 'Load'),
      h('label', { class: 'btn wide file' }, 'Choose a backup file', h('input', { type: 'file', 'data-k': 'file', onchange: load })),
      ui.file && !ui.file.ok && h('p', { class: 'warn gap', role: 'alert' }, REFUSED[ui.file.reason]),
      ui.file?.ok && h('section', { class: 'panel gap', 'aria-label': 'What’s in the file' },
        h('p', {}, h('b', {}, inside(ui.file.summary))),
        addBackup(state, ui.file.data).inProgress === 'left' && h('p', {}, 'You have a game in progress here, so the one in the file will be left out.'),
        btn('Add to what’s here', add, { class: 'btn go wide', 'data-k': 'add' }),
        h('p', { class: 'small' }, 'Games already here are skipped, and players are matched by name.'),
        btn('Replace everything', replace, { class: 'btn wide', 'data-k': 'replace' })))] };
}
