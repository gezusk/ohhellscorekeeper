// How to play Oh Hell, in our own words, matching how this app scores.
// own: set where groups play differently, or the usual rules don't say. keywords only help the search.
import { STYLES, ORDERS, points, schedule } from './scoring.js';

export const SECTIONS = [
  { id: 'play', title: 'How to play' },
  { id: 'scoring', title: 'Scoring' },
  { id: 'orders', title: 'Round orders' },
  { id: 'ending', title: 'Ending and winning' },
];

const OURS = 'Groups differ on this. This is how the app does it:';
const signed = n => String(n).replace('-', '−');
const take = (style, bid, tricks) => `Bid ${bid} and take ${tricks || 'none'}: ${signed(points(style, bid, tricks))}.`;

const ABOUT = {
  standard: ['Making your bid earns 10, plus 1 for each trick. Miss it either way and you keep only 1 for each trick you took.', 'normal usual bonus'],
  simple: ['Making your bid earns 10, whatever you bid. Missing earns nothing.', 'easy flat bonus'],
  highStakes: ['Making your bid earns 10, plus 1 for each trick. Miss and you lose 1 for every trick you were over or under, so scores can drop below zero.', 'negative minus lose penalty'],
  hybrid: ['Making your bid earns 10, plus 1 for each trick. Miss and you get 1 for each trick you took, less 1 for every trick you were over or under.', 'negative minus penalty mix'],
};
const HOW = {
  maxDownUp: 'Start with the most cards, come down to 1, then go back up. The 1-card round is played twice.',
  upDown: 'Start with 1 card, climb to the most, then come back down. The biggest round is played once.',
  up: 'Start with 1 card and finish on the most. A short game.',
  down: 'Start with the most cards and finish on 1. A short game.',
  upMaxDown: 'Start with 1 card, climb to the most, then come back down. The biggest round is played twice.',
};

export const topics = [
  {
    section: 'play', id: 'goal', title: 'The goal', keywords: 'objective aim win tricks',
    body: ['Say how many tricks you’ll take, then take exactly that many. One too many is as much a miss as one too few.', 'Everyone plays for themselves, and the highest score after the last round wins.'],
  },
  {
    section: 'play', id: 'deck', title: 'The cards', keywords: 'deck pack 52 ace high low suits how many',
    body: ['Use an ordinary 52-card deck without jokers. Aces are high and 2s are low.', 'Most rounds leave some cards undealt, so you can’t be sure which ones are in play.'],
  },
  {
    section: 'play', id: 'deal', title: 'The deal', keywords: 'shuffle dealer hand size cards each start',
    body: ['The dealer shuffles and gives everyone the same number of cards. That number changes by one from round to round, and the app shows it at the top of the screen.', 'The first dealer is whoever is at the top of the seating order.'],
  },
  {
    section: 'play', id: 'trump', title: 'Trump', keywords: 'trumps suit turn up flip beats',
    body: ['After dealing, the dealer turns the next card face up. Its suit is trump for that round, and any trump beats every card of the other suits.'],
  },
  {
    section: 'play', id: 'no-trump', title: 'When no card is left to turn up', keywords: 'no trumps all dealt whole deck', own: 'Groups differ on this. A common way:',
    body: ['If the deal uses the whole deck, play that round without trump. The highest card of the suit led takes each trick.'],
  },
  {
    section: 'play', id: 'bidding', title: 'Bidding', keywords: 'bid zero nil guess predict order first',
    body: ['Look at your cards and say how many tricks you’ll take, from zero up to the number of cards you hold.', 'The player on the dealer’s left bids first, then it goes round the table. The dealer bids last.'],
  },
  {
    section: 'play', id: 'dealer-bid', title: 'The dealer’s bid', keywords: 'hook last bidder restriction screw not allowed crossed out',
    body: ['The bids can’t add up to the number of cards each player holds, so someone always misses. As the last to bid, the dealer has to avoid that number. Many groups call this the hook.', 'The app crosses out the bid that isn’t allowed. Once the other bids are already over the number of cards, the dealer can bid anything.'],
    example: 'With 7 cards and bids of 2, 3 and 0, the dealer can’t bid 2.',
  },
  {
    section: 'play', id: 'tricks', title: 'Playing the tricks', keywords: 'lead led follow suit win trick turn clockwise',
    body: ['The player on the dealer’s left leads any card. Going clockwise, everyone else has to play a card of the suit led if they have one. If they don’t, they can play anything, trump included.', 'The highest trump takes the trick. If nobody played trump, the highest card of the suit led takes it. Whoever wins a trick leads the next.'],
  },
  {
    section: 'play', id: 'next-round', title: 'The next round', keywords: 'rotate pass dealer left',
    body: ['Enter how many tricks each player took, and the app adds up the scores. The deal then passes to the left.'],
  },
  ...Object.keys(STYLES).map(style => ({
    section: 'scoring', id: style, title: STYLES[style].name, keywords: `score points style ${ABOUT[style][1]}`,
    body: [ABOUT[style][0]], example: [[2, 2], [2, 3], [2, 0]].map(([bid, tricks]) => take(style, bid, tricks)).join(' '),
  })),
  ...Object.keys(ORDERS).map(order => ({
    section: 'orders', id: order, title: ORDERS[order].name, keywords: 'round order pattern up down max cards rounds',
    body: [HOW[order]], example: `With 4 as the most cards: ${schedule(order, 4).join(', ')}.`,
  })),
  {
    section: 'ending', id: 'game-end', title: 'The last round', keywords: 'winner win finish over final',
    body: ['The game is over once every round has been played. The highest total wins.'],
  },
  {
    section: 'ending', id: 'ties', title: 'Ties', keywords: 'tie tied draw same score shared equal', own: OURS,
    body: ['Everyone on the highest total shares the win. It counts as a win for each of them in their stats.'],
  },
  {
    section: 'ending', id: 'ending-early', title: 'Stopping early', keywords: 'quit end stop leave early discard', own: OURS,
    body: ['Quit lets you stop before the last round. You can save the game with the rounds you’ve played, and whoever is ahead wins, or discard it.'],
  },
];

// Every word has to appear somewhere. A match in the title counts most, then keywords, then the text.
export function searchRules(query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const rank = topic => {
    const title = topic.title.toLowerCase(), keywords = topic.keywords, text = [...topic.body, topic.example ?? ''].join(' ').toLowerCase();
    let total = 0;
    for (const w of words) {
      const p = title.split(/[\s,:]+/).includes(w) ? 9 : title.includes(w) ? 6 : keywords.split(' ').includes(w) ? 4 : keywords.includes(w) ? 3 : text.includes(w) ? 1 : 0;
      if (!p) return 0;
      total += p;
    }
    return total;
  };
  return topics.map(topic => ({ topic, points: rank(topic) })).filter(r => r.points).sort((a, b) => b.points - a.points).map(r => r.topic);
}
