import { test } from 'node:test';
import { deepStrictEqual as eq, ok } from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { appFiles, stampFor } from '../../tools/stamp.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const ICONS = ['67b3058388cbccab', '77e2c545c4fc2a6d'];
const text = f => readFileSync(root + f, 'utf8');

test('the saved-for-offline list and version are up to date (if not, run: node tools/stamp.mjs)', () => {
  const sw = text('sw.js');
  const { version, files } = stampFor(root);
  eq([sw.match(/const VERSION = '(.*)';/)[1], JSON.parse(sw.match(/const FILES = (\[[^\]]*\]);/)[1].replaceAll("'", '"').replace(/,\s*\]/, ']'))], [version, files]);
});
test('everything the app loads is on the list', () => {
  const files = appFiles(root);
  for (const f of files.filter(f => f !== './')) ok(existsSync(root + f), f);
  const wanted = readdirSync(root + 'js', { recursive: true }).map(f => 'js/' + f.replaceAll('\\', '/')).filter(f => f.endsWith('.js'));
  for (const [file, find] of [['index.html', /(?:href|src)="([^"#]+)"/g], ['styles.css', /url\(([^)]+)\)/g]]) wanted.push(...[...text(file).matchAll(find)].map(m => m[1]));
  wanted.push(...JSON.parse(text('manifest.json')).icons.map(i => i.src));
  for (const f of wanted) ok(files.includes(f), f);
  ok(files.includes('./'));
});
test('addresses are relative, and nothing comes from another site', () => {
  for (const f of appFiles(root).filter(f => /\.(js|css|json|svg)$/.test(f)).concat('index.html', 'sw.js')) {
    const outside = [...text(f).matchAll(/https?:\/\/[^\s'")]+/g)].map(m => m[0]).filter(u => u !== 'http://www.w3.org/2000/svg');
    eq([f, outside, /(?:href|src|url|from|register|import)\s*[=(]?\s*["'(]\/[^/]/.test(text(f))], [f, [], false]);
  }
});
test('the address is the new one, and the home screen icons are the ones people already have', () => {
  eq(text('CNAME').trim(), 'ohhell.ezellpc.com');
  const print = f => createHash('sha256').update(readFileSync(root + f)).digest('hex').slice(0, 16);
  eq([print('icon-192.png'), print('icon-512.png')], ICONS);
});
