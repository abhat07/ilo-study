#!/usr/bin/env node
/**
 * npm run write-ahead [-- AMB Genetics]
 *
 * Writes every lesson and review question still missing, with Claude Code on your Claude subscription,
 * and syncs them to your devices. Needs, once per computer:
 *  - Claude Code, signed in with your Claude account (`claude auth login`)
 *  - the app's GitHub sync token in the keychain (Mac):
 *      security add-generic-password -s ilo-study-sync -a "$USER" -w
 *    or in the ILO_SYNC_TOKEN environment variable (any computer)
 *  - optionally ~/.ilo-study-writer.json: { "repo": "owner/ilo-study-data", "claude": "/path/to/claude", "codeNotes": true }
 *    (codeNotes: also try one notepad note a run, on a local branch; see scripts/codeNotes.ts)
 * With --lessons it only readies the next lessons: repeated steps merged, 3D scenes chosen.
 * `npm run write-ahead:schedule` makes a Mac run it by itself, with --auto (see scripts/schedule.mjs and scripts/due.mjs).
 */
import 'fake-indexeddb/auto';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { homedir, hostname, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dueRun } from './due.mjs';
import { noteWorktree } from './noteWorktree.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const stamp = () => new Date().toLocaleString('en-GB');
const log = (m) => console.log(`[${stamp()}] ${m}`);
const fail = (m) => { console.error(`[${stamp()}] ${m}`); process.exit(1); };

// ---- started by the schedule: only when a run is due and the Mac is really awake
const statePath = join(homedir(), '.ilo-study-writer-state.json');
const auto = process.argv.includes('--auto');
let state = {};
try { state = JSON.parse(readFileSync(statePath, 'utf8')); } catch { /* first run */ }
const save = (more) => writeFileSync(statePath, JSON.stringify(state = { ...state, ...more }));
let lessonsOnly = process.argv.includes('--lessons');
if (auto) {
  const awake = /Graphics/.test(spawnSync('pmset', ['-g', 'systemstate'], { encoding: 'utf8' }).stdout ?? '');
  const due = dueRun({ now: Date.now(), awake, state });
  if (!due) process.exit(0);
  lessonsOnly = due === 'lessons';
}

// ---- one run at a time (the schedule and a manual run could overlap)
const lock = join(tmpdir(), 'ilo-study-writer.lock');
if (existsSync(lock)) {
  const pid = Number(readFileSync(lock, 'utf8'));
  try { process.kill(pid, 0); log(`Already running (process ${pid}).`); process.exit(0); } catch { /* stale lock */ }
}
writeFileSync(lock, String(process.pid));
process.on('exit', () => { try { unlinkSync(lock); } catch { /* gone */ } });
if (auto) save({ tried: Date.now() });
// a Mac left alone would doze off mid-run; closing the lid still sleeps it
if (process.platform === 'darwin') spawn('caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' }).on('error', () => {}).unref();

// ---- settings
const cfgPath = join(homedir(), '.ilo-study-writer.json');
const cfg = existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, 'utf8')) : {};
// Keep a deployed ~/ilo-study checkout current when it is safe to fast-forward.
try {
  const dirty = spawnSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: root, encoding: 'utf8' });
  if (dirty.status === 0 && !dirty.stdout.trim()) {
    const pulled = spawnSync('git', ['pull', '--ff-only'], { cwd: root, encoding: 'utf8' });
    if (pulled.status === 0) log('Repository fast-forward check complete.');
    else log(`Repository pull skipped: ${(pulled.stderr || pulled.stdout || 'git pull failed').trim()}`);
  } else log('Repository pull skipped because tracked files are modified.');
} catch (e) { log(`Repository pull skipped: ${e.message}`); }
const repo = process.env.ILO_SYNC_REPO || cfg.repo || 'abhat07/ilo-study-data';

function token() {
  if (process.env.ILO_SYNC_TOKEN) return process.env.ILO_SYNC_TOKEN.trim();
  if (process.platform === 'darwin') {
    try { return execFileSync('security', ['find-generic-password', '-s', 'ilo-study-sync', '-w'], { encoding: 'utf8' }).trim(); } catch { /* not saved */ }
  }
  fail('No sync token. On a Mac: security add-generic-password -s ilo-study-sync -a "$USER" -w   (then paste the token the app uses for sync)');
}

function claudeBin() {
  if (process.env.CLAUDE_BIN || cfg.claude) return process.env.CLAUDE_BIN || cfg.claude;
  try { return execFileSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8' }).split(/\r?\n/)[0].trim(); } catch { /* not on PATH */ }
  for (const p of [join(homedir(), '.local/bin/claude'), join(homedir(), '.claude/local/claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude']) if (existsSync(p)) return p;
  fail('Claude Code not found. Install it (https://claude.com/claude-code), sign in with `claude auth login`, then run this again.');
}

// ---- the app's code expects a browser: give it storage and a database that live only for this run
const mem = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; } },
});

/** One `claude -p` run: the prompt goes in on stdin, its JSON reply comes back. */
function runClaude(bin, args, input, { cwd, env, timeoutMs }, { parseResult, StopRun, StuckError }) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], env });
    let out = '', err = '', late = false;
    const timer = setTimeout(() => { late = true; child.kill(); }, timeoutMs);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => { clearTimeout(timer); reject(new StopRun(`Could not start Claude Code (${bin}): ${e.message}`)); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (late) return reject(new StuckError(`Claude Code took longer than ${timeoutMs / 60_000} minutes.`));
      try {
        resolve(parseResult(out));
      } catch (e) {
        reject(code && !out.trim() ? new StopRun(`Claude Code stopped (${code}): ${err.trim().slice(0, 300)}`) : e);
      }
    });
    child.stdin.end(input);
  });
}

/** Each of the app's AI calls, in an empty folder so no project files or memories are picked up. */
const cwd = mkdtempSync(join(tmpdir(), 'ilo-writer-'));
const callClaude = (bin, lib) => (call, model) =>
  runClaude(bin, lib.claudeArgs(call, model), (call.prefix ? call.prefix + '\n\n' : '') + call.user, {
    cwd,
    timeoutMs: 15 * 60_000,
    // the same reply limit as the API call: Haiku's thinking counts towards it, so long lectures need the room
    env: { ...process.env, CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(call.maxTokens) },
  }, lib);

/** All that Claude gets of the environment when it edits code for a note: no sync or GitHub token. */
const noteEnv = () => Object.fromEntries(
  ['HOME', 'USER', 'LOGNAME', 'SHELL', 'PATH', 'TMPDIR', 'LANG', 'CLAUDE_CONFIG_DIR', 'CLAUDE_CODE_OAUTH_TOKEN'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]),
);

const { createServer, createServerModuleRunner } = await import('vite');
const server = await createServer({ root, configFile: join(root, 'vite.config.ts'), logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
let code = 0, lessonsDone; // undefined: stopped before the lessons were through
try {
  const { run } = await runner.import('/scripts/writer.ts');
  const { codeNote } = await runner.import('/scripts/codeNotes.ts');
  const lib = await runner.import('/scripts/claudeCode.ts');
  const { GitHubRemote } = await runner.import('/src/sync/remote.ts');
  const bin = claudeBin();
  const modules = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const remote = new GitHubRemote(repo, token());
  let stopped = false; // the usage limit, or Claude Code signed out
  const backend = (call, model) => callClaude(bin, lib)(call, model).catch((e) => { stopped ||= e instanceof lib.StopRun; throw e; });
  const device = `${hostname().replace(/\.local$/, '')} (Claude Code)`;
  log(`Using ${bin} · sync repo ${repo}`);
  // right after login the network may not be up yet: try a few times
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await run({ remote, backend, device, modules, log, lessonsOnly });
      lessonsDone = r.lessonsDone;
      if (r.error) code = 2;
      if (r.newGaps && process.platform === 'darwin') spawnSync('osascript', ['-e', 'on run a', '-e', 'display notification (item 1 of a) with title "ILO Study"', '-e', 'end run', `${r.newGaps} piece${r.newGaps === 1 ? '' : 's'} of work declined by every model. They are listed on the Plan page and will be tried again.`]);
      break;
    } catch (e) {
      // only a network failure is worth waiting for (a bad token or repo name won't fix itself)
      if (attempt >= 3 || !(e instanceof TypeError)) throw e;
      log(`${e.message}. Trying again in a minute…`);
      await new Promise((r) => setTimeout(r, 60_000));
    }
  }
  // last, so lessons come first: one notepad note (not when you asked for particular modules)
  await codeNote({
    enabled: cfg.codeNotes === true && !stopped && !modules.length && !lessonsOnly,
    remote, device, log,
    ...noteWorktree({ root, log }),
    code: ({ dir }, prompt) => runClaude(bin, lib.codeArgs(), prompt, { cwd: dir, env: noteEnv(), timeoutMs: 20 * 60_000 }, lib),
  });
} catch (e) {
  console.error(`[${stamp()}] Failed: ${e.message}`);
  code = 1;
} finally {
  await runner.close();
  await server.close();
}
// a daily run that got through the lessons counts, even if the question jobs were cut short: they carry on tomorrow
if (auto && lessonsDone !== undefined) save({ [lessonsOnly ? 'lessons' : 'full']: Date.now(), lessonsDone });
process.exit(code);
