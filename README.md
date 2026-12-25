# Oh Hell Score Keeper

Open it at https://ohhell.ezellpc.com

Keeps score for the card game Oh Hell: bids, tricks and points, with four scoring styles and five round orders. It keeps a list of players, a history of games and stats for everyone, and has the rules built in.

Everything stays on your device. There are no accounts, no tracking and no server. Use **Backup** to keep a copy or move to another phone.

## Install it

- **Android:** open the site in Chrome and tap **Install** on the home page.
- **iPhone:** open the site in Safari, tap Share, then **Add to Home Screen**. Do this before adding players, because the installed app keeps its own list.

## Work on it

It is plain HTML, CSS and JavaScript, with no build step. Node 22 or later is only needed for the tests.

    npm install
    npx playwright install chromium webkit
    node tools/serve.mjs        # http://localhost:8179
    npm test                    # scoring, saving, stats and rules
    npm run test:e2e            # the screens, in Chromium and WebKit
    node tools/icons.mjs        # only when the icon drawing changes
    node tools/stamp.mjs        # after any change, before publishing

`tools/stamp.mjs` updates the offline file list and version, which is how installed copies find out about an update. The tests fail if it was forgotten.

The font is Gabarito, under the SIL Open Font License (`fonts/OFL.txt`).
