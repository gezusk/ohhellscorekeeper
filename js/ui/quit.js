// Leaving a game before its last round: from Quit, or by starting another one.
import { btn, listNames, minus, nameOf, plural } from './dom.js';
import { schedule, standings, winners, isComplete } from '../scoring.js';
import { draftChanged, discardCurrent, finishGame } from '../state.js';

export const roundNames = list => `${list.length > 1 ? 'rounds' : 'round'} ${listNames(list.map(i => String(i + 1)))}`;

// What finishing now would lose: bids for the next round, and fixes nobody saved.
function dropped({ state }) {
  const next = state.current.rounds.length;
  const loose = Object.keys(state.drafts).map(Number).filter(i => draftChanged(state, i));
  const fixes = loose.filter(i => i < next);
  return [
    loose.includes(next) && ` What’s entered for round ${next + 1} is dropped.`,
    fixes.length > 0 && ` Your unsaved changes to ${roundNames(fixes)} are dropped.`,
  ].filter(Boolean).join('');
}

// Gives back 'save', 'discard' or null for leaving the game as it is.
export function askAboutGame(app, starting = false) {
  const game = app.state.current;
  const played = game.rounds.length, all = schedule(game.order, game.maxCards).length;
  const names = winners(game).map(id => nameOf(app.state, id));
  const text = played
    ? `You’ve played ${played === all ? `all ${all}` : `${played} of ${all}`} rounds. Save it, and ${listNames(names)} ${names.length > 1 ? 'share the win' : 'wins'} with ${minus(standings(game)[0].total)}.${dropped(app)}`
    : 'No rounds are saved yet, so there’s nothing to keep.';
  return app.ask({
    title: starting ? 'What about the game in progress?' : 'Quit this game?', text,
    choices: [
      played > 0 && ['save', starting ? 'Save it to History and start' : 'Save to History', 'btn go'],
      [null, starting ? 'Keep that game' : 'Keep playing'],
      ['discard', starting ? 'Discard it and start' : played ? `Discard it, and delete ${plural(played, 'round')}` : 'Discard it'],
    ].filter(Boolean),
  });
}

export function toHistory(app) {
  const { id } = app.state.current;
  if (!app.change(finishGame)) return;
  app.toastNext('Game saved to History');
  app.navigate(`/history/${id}`, { replace: true });
}

async function quit(app) {
  const choice = await askAboutGame(app);
  if (choice === 'save') toHistory(app);
  if (choice === 'discard' && app.change(discardCurrent)) {
    app.toastNext('Game discarded');
    app.up('/');
  }
}
export const quitButton = (app, game) => !isComplete(game) && btn('Quit', () => quit(app), { 'data-k': 'quit', 'aria-label': 'Quit this game' });
