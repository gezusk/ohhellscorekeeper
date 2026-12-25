// Draws the icons: three cards, with a spade that turns out to be the devil on the middle one.
// Run by hand when the drawing changes: node tools/icons.mjs, then node tools/stamp.mjs
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TABLE = '#1A1A2E', DEEP = '#10101F', RED = '#E5432F', DARK = '#A92318', CREAM = '#FFF9EE';
const SPADE = 'M0 -152C18 -98 152 -44 152 50C152 108 110 140 68 140C40 140 14 128 0 106C-14 128 -40 140 -68 140C-110 140 -152 108 -152 50C-152 -44 -18 -98 0 -152ZM-14 96H14C14 150 30 180 62 200H-62C-30 180 -14 150 -14 96Z';
const HORN = 'M-140 -8C-190 -62 -196 -146 -156 -208C-150 -152 -112 -112 -40 -106L-20 -60Z';
const EYE = 'M-108 0L-24 36C-30 72 -92 72 -108 0Z';
const GRIN = 'M-72 82C-32 106 32 106 72 82C52 132 -52 132 -72 82Z';
const HEART = 'M0 130C-60 80 -140 20 -140 -50C-140 -100 -104 -130 -66 -130C-34 -130 -10 -112 0 -88C10 -112 34 -130 66 -130C104 -130 140 -100 140 -50C140 20 60 80 0 130Z';

const place = (x, y, size, turn, inner) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${inner}</g>`;
const pair = d => `<path d="${d}"/><path d="${d}" transform="scale(-1 1)"/>`;
const card = (width, top, bottom) => `<rect x="${-width / 2}" y="${top}" width="${width}" height="${bottom - top}" rx="34" fill="${DEEP}"/><rect x="${15 - width / 2}" y="${top + 15}" width="${width - 30}" height="${bottom - top - 30}" rx="21" fill="${CREAM}"/>`;
const heart = `<path d="${HEART}" fill="${RED}"/>`;
const club = `<g fill="${DEEP}"><circle cy="-68" r="66"/><circle cx="-72" cy="36" r="66"/><circle cx="72" cy="36" r="66"/><circle cy="6" r="40"/><path d="M-14 20H14C14 90 28 118 58 136H-58C-28 118 -14 90 -14 20Z"/></g>`;
const devil = `<g fill="${DARK}">${pair(HORN)}</g><path d="${SPADE}" fill="${RED}"/><g fill="${CREAM}">${pair(EYE)}<path d="${GRIN}"/></g>`;
const cards = [
  place(98, 280, 0.88, -11, card(208, -151, 151) + place(-32, -6, 0.38, 0, heart)),
  place(414, 280, 0.88, 11, card(208, -151, 151) + place(32, -6, 0.38, 0, club)),
  place(256, 256, 1.1, 0, card(264, -170, 170) + place(0, 2, 0.555, 0, devil)),
].join('\n');

// size shrinks the cards to keep them inside the circle that Android may cut; round gives the plain icon its corners.
const icon = ({ size = 0.93, round = 0 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" rx="${round}" fill="${TABLE}"/>
${place(256 - 256 * size, 256 - 256 * size, size, 0, cards)}</svg>\n`;

export const drawings = {
  'icon.svg': icon({ round: 112 }),
  // The cards alone, for the top of Home.
  'logo.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 66 544 380">\n${cards}\n</svg>\n`,
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { chromium } = await import('@playwright/test');
  const folder = fileURLToPath(new URL('../', import.meta.url));
  for (const [name, drawing] of Object.entries(drawings)) writeFileSync(folder + name, drawing);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [name, pixels, options] of [['icon-192.png', 192, { round: 112 }], ['icon-512.png', 512, { round: 112 }], ['icon-maskable-512.png', 512, { size: 0.72 }], ['apple-touch-icon.png', 180, {}]]) {
    await page.setViewportSize({ width: pixels, height: pixels });
    await page.setContent(`<style>*{margin:0}svg{display:block;width:${pixels}px;height:${pixels}px}</style>${icon(options)}`);
    await page.screenshot({ path: folder + name, omitBackground: true });
  }
  await browser.close();
}
