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
 *  - optionally ~/.ilo-study-writer.json: { "repo": "owner/ilo-study-data", "claude": "/path/to/claude" }
 * `npm run write-ahead:schedule` makes a Mac run it at login and every 2 hours (see scripts/schedule.mjs).
 */
import 'fake-indexeddb/auto';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { homedir, hostname, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const stamp = () => new Date().toLocaleString('en-GB');
const log = (m) => console.log(`[${stamp()}] ${m}`);
const fail = (m) => { console.error(`[${stamp()}] ${m}`); process.exit(1); };

// ---- one run at a time (the schedule and a manual run could overlap)
const lock = join(tmpdir(), 'ilo-study-writer.lock');
if (existsSync(lock)) {
  const pid = Number(readFileSync(lock, 'utf8'));
  try { process.kill(pid, 0); log(`Already running (process ${pid}).`); process.exit(0); } catch { /* stale lock */ }
}
writeFileSync(lock, String(process.pid));
process.on('exit', () => { try { unlinkSync(lock); } catch { /* gone */ } });

// ---- settings
const cfgPath = join(homedir(), '.ilo-study-writer.json');
const cfg = existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, 'utf8')) : {};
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

/** Each AI call as one `claude -p` run, in an empty folder so no project files or memories are picked up. */
const cwd = mkdtempSync(join(tmpdir(), 'ilo-writer-'));
function claudeBackend(bin, { claudeArgs, parseResult, StopRun }, timeoutMs = 15 * 60_000) {
  return (call) =>
    new Promise((resolve, reject) => {
      const child = spawn(bin, claudeArgs(call), {
        cwd,
        stdio: ['pipe', 'pipe', 'pipe'],
        // the same reply limit as the API call: Haiku's thinking counts towards it, so long lectures need the room
        env: { ...process.env, CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(call.maxTokens) },
      });
      let out = '', err = '';
      const timer = setTimeout(() => child.kill(), timeoutMs);
      child.stdout.on('data', (d) => (out += d));
      child.stderr.on('data', (d) => (err += d));
      child.on('error', (e) => { clearTimeout(timer); reject(new StopRun(`Could not start Claude Code (${bin}): ${e.message}`)); });
      child.on('close', (code) => {
        clearTimeout(timer);
        try {
          resolve(parseResult(out));
        } catch (e) {
          reject(code && !out.trim() ? new StopRun(`Claude Code stopped (${code}): ${err.trim().slice(0, 300)}`) : e);
        }
      });
      child.stdin.end((call.prefix ? call.prefix + '\n\n' : '') + call.user);
    });
}

const { createServer, createServerModuleRunner } = await import('vite');
const server = await createServer({ root, configFile: join(root, 'vite.config.ts'), logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
let code = 0;
try {
  const { run } = await runner.import('/scripts/writer.ts');
  const { claudeArgs, parseResult, StopRun } = await runner.import('/scripts/claudeCode.ts');
  const { GitHubRemote } = await runner.import('/src/sync/remote.ts');
  const bin = claudeBin();
  const device = `${hostname().replace(/\.local$/, '')} (Claude Code)`;
  log(`Using ${bin} · sync repo ${repo}`);
  // right after login the network may not be up yet: try a few times
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await run({ remote: new GitHubRemote(repo, token()), backend: claudeBackend(bin, { claudeArgs, parseResult, StopRun }), device, modules: process.argv.slice(2), log });
      if (r.error) code = 2;
      break;
    } catch (e) {
      // only a network failure is worth waiting for (a bad token or repo name won't fix itself)
      if (attempt >= 3 || !(e instanceof TypeError)) throw e;
      log(`${e.message}. Trying again in a minute…`);
      await new Promise((r) => setTimeout(r, 60_000));
    }
  }
} catch (e) {
  console.error(`[${stamp()}] Failed: ${e.message}`);
  code = 1;
} finally {
  await runner.close();
  await server.close();
}
process.exit(code);
