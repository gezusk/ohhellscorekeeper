// Looks for private names in the project and in all of its Git history.
// Usage: node tools/privacy-check.mjs <file with one name per line, kept outside the project>
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const names = readFileSync(process.argv[2], 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
if (!names.length) { console.error('The list of names is empty.'); process.exit(2); }

// Whole names only, so a short name isn't found inside a longer word. Digits and _ don't count as part of a word.
const any = new RegExp(`(?<![a-z])(?:${names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![a-z])`, 'i');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 30 });

const found = new Set();
for (const file of git('ls-files', '-z').split('\0').filter(Boolean)) {
  if (any.test(file)) found.add(`the name of ${file}`);
  let text = '';
  try { text = readFileSync(file, 'latin1'); } catch { /* deleted but not committed: history covers it */ }
  if (!text.includes('\0') && any.test(Buffer.from(text, 'latin1').toString('utf8'))) found.add(file);
}
let commit = '';
for (const line of git('log', '--all', '-m', '-p', '--format=commit %h%n%an <%ae>%n%cn <%ce>%n%B').split('\n')) {
  if (/^commit [0-9a-f]+$/.test(line)) commit = line;
  else if (any.test(line)) found.add(`history, ${commit}`);
}
if (any.test(git('for-each-ref', '--format=%(refname)'))) found.add('a branch or tag name');

if (found.size) { console.error(`Private names found in:\n${[...found].join('\n')}`); process.exit(1); }
console.log('No private names found.');
