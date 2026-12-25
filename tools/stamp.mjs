// Writes the list of app files and a version made from their contents into sw.js.
// Run it after any change: node tools/stamp.mjs. A unit test fails if it was forgotten.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const inside = (root, folder, wanted) => readdirSync(join(root, folder), { recursive: true })
  .map(f => `${folder}/${f.replaceAll('\\', '/')}`).filter(f => wanted.test(f)).sort();

export const appFiles = root => ['./', 'styles.css', 'manifest.json', 'logo.svg', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', ...inside(root, 'fonts', /\.woff2$/), ...inside(root, 'js', /\.js$/)];

export function stampFor(root) {
  const files = appFiles(root);
  const hash = createHash('sha256');
  for (const f of files) {
    const body = readFileSync(join(root, f === './' ? 'index.html' : f));
    hash.update(f).update(/\.(png|woff2)$/.test(f) ? body : body.toString('utf8').replaceAll('\r\n', '\n'));
  }
  return { version: hash.digest('hex').slice(0, 12), files };
}

export function stamp(root) {
  const { version, files } = stampFor(root);
  const sw = readFileSync(join(root, 'sw.js'), 'utf8')
    .replace(/const VERSION = '.*';/, () => `const VERSION = '${version}';`)
    .replace(/const FILES = \[[^\]]*\];/, () => `const FILES = [\n${files.map(f => `  '${f}',\n`).join('')}];`);
  writeFileSync(join(root, 'sw.js'), sw);
  return version;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(stamp(fileURLToPath(new URL('..', import.meta.url))));
