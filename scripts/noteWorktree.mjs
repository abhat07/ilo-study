/**
 * The Node side of codeNotes.ts: a git worktree per note at ~/ilo-wt/note-<id> on branch note/<id>, and the checks.
 * The main checkout's files are never touched, nothing is pushed, and nothing is removed by force.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, symlinkSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const MAX = { maxBuffer: 64 * 1024 * 1024 };
const git = async (cwd, ...args) =>
  (await exec('git', args, { ...MAX, cwd, timeout: 2 * 60_000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } })).stdout;

export function noteWorktree({ root, log, base = join(homedir(), 'ilo-wt') }) {
  /** nothing on the branch that isn't already in main */
  const nothingNew = (branch) => git(root, 'merge-base', '--is-ancestor', branch, 'origin/main').then(() => true, () => false);
  return {
    async open(id) {
      await git(root, 'fetch', '--quiet', 'origin', 'main');
      mkdirSync(base, { recursive: true });
      for (let n = 1; ; n++) {
        const name = n === 1 ? id : `${id}-${n}`;
        const work = { dir: join(base, `note-${name}`), branch: `note/${name}` };
        const exists = await git(root, 'rev-parse', '--verify', '--quiet', `refs/heads/${work.branch}`).then(() => true, () => false);
        // only checked work is ever committed, so a branch with a commit is a finished note
        if (exists && !(await nothingNew(work.branch))) return { ...work, done: true };
        // a run that was cut short may have left files here: leave them and use the next name
        if (exists || existsSync(work.dir)) continue;
        await git(root, 'worktree', 'add', '--quiet', '--no-track', '-b', work.branch, work.dir, 'origin/main');
        return work;
      }
    },
    async changes({ dir }) {
      await git(dir, 'add', '-A');
      return git(dir, 'diff', '--cached', '--raw', '-z', '--no-renames', 'HEAD');
    },
    async check({ dir }) {
      // linked only now: after Claude has finished (it can't reach it) and after staging (it can't be committed)
      symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'));
      const env = { PATH: [dirname(process.execPath), '/usr/bin', '/bin'].join(':'), TMPDIR: tmpdir() };
      for (const [what, bin, arg] of [['type check', 'tsc', '--noEmit'], ['tests', 'vitest', 'run'], ['build', 'vite', 'build']]) {
        try {
          await exec(join(dir, 'node_modules/.bin', bin), [arg], { ...MAX, cwd: dir, env, timeout: 5 * 60_000 });
        } catch (e) {
          log(`${bin} ${arg}: ${`${e.stdout ?? ''}\n${e.stderr ?? e.message}`.trim().slice(-2000)}`);
          throw new Error(`The change didn’t pass the ${what}, so it wasn’t kept.`);
        }
      }
    },
    commit: ({ dir }, message) => git(dir, 'commit', '--quiet', '-m', message),
    async discard({ dir, branch }) {
      try {
        await git(root, 'worktree', 'remove', dir); // refuses if there are changes
        if (await nothingNew(branch)) await git(root, 'branch', '-D', branch);
      } catch (e) {
        log(`Left ${dir} in place: ${e.message.trim()}`);
      }
    },
  };
}
