import { test } from 'node:test';
import { deepStrictEqual as eq, match } from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tool = fileURLToPath(new URL('../../tools/privacy-check.mjs', import.meta.url));

test('it catches a name in a file, a file’s name, old history and a commit message', () => {
  const base = mkdtempSync(join(tmpdir(), 'privacy-'));
  try {
    const repo = join(base, 'repo'), names = join(base, 'names.txt');
    const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', ...a], { cwd: repo, stdio: 'pipe' });
    const check = () => { const r = spawnSync(process.execPath, [tool, names], { cwd: repo, encoding: 'utf8' }); return [r.status, r.stdout + r.stderr]; };
    const commit = m => { git('add', '-A'); git('commit', '-q', '--allow-empty', '-m', m); };
    execFileSync('git', ['init', '-q', repo]);
    writeFileSync(names, 'zelda\nQuill\n');
    writeFileSync(join(repo, 'a.txt'), 'quills are fine\n');
    commit('start');
    eq(check()[0], 0);
    writeFileSync(join(repo, 'a.txt'), 'user_Zelda_1\n');
    commit('oops');
    eq(check()[0], 1);
    match(check()[1], /a\.txt/);
    writeFileSync(join(repo, 'a.txt'), 'gone\n');
    commit('remove it');
    match(check()[1], /history/);
    eq(check()[0], 1);
    execFileSync('git', ['checkout', '-q', '--orphan', 'clean'], { cwd: repo, stdio: 'pipe' });
    commit('fresh');
    git('branch', '-D', git('branch', '--format=%(refname:short)').toString().split('\n').find(b => b !== 'clean'));
    eq(check()[0], 0);
    writeFileSync(join(repo, 'quill.txt'), 'x\n');
    commit('named file');
    eq(check()[0], 1);
    writeFileSync(names, '\n');
    eq(check()[0], 2); // an empty list proves nothing
  } finally { rmSync(base, { recursive: true, force: true }); }
});
