/** What a script needs to run the app's own code on this Mac: its settings, the sync token, Claude Code, and browser storage. */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cfgPath = join(homedir(), '.ilo-study-writer.json');
export const cfg = existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, 'utf8')) : {};
export const repo = process.env.ILO_SYNC_REPO || cfg.repo || 'abhat07/ilo-study-data';

export function token() {
  if (process.env.ILO_SYNC_TOKEN) return process.env.ILO_SYNC_TOKEN.trim();
  if (process.platform === 'darwin') {
    try { return execFileSync('security', ['find-generic-password', '-s', 'ilo-study-sync', '-w'], { encoding: 'utf8' }).trim(); } catch { /* not saved */ }
  }
  throw new Error('No sync token. On a Mac: security add-generic-password -s ilo-study-sync -a "$USER" -w   (then paste the token the app uses for sync)');
}

export function claudeBin() {
  if (process.env.CLAUDE_BIN || cfg.claude) return process.env.CLAUDE_BIN || cfg.claude;
  try { return execFileSync(process.platform === 'win32' ? 'where' : 'which', ['claude'], { encoding: 'utf8' }).split(/\r?\n/)[0].trim(); } catch { /* not on PATH */ }
  for (const p of [join(homedir(), '.local/bin/claude'), join(homedir(), '.claude/local/claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude']) if (existsSync(p)) return p;
  throw new Error('Claude Code not found. Install it (https://claude.com/claude-code), sign in with `claude auth login`, then run this again.');
}

/** The app's code expects a browser: give it storage that lives only for this run (import fake-indexeddb/auto for the database). */
export function browserStorage() {
  const mem = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), clear: () => mem.clear(), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; } },
  });
}

/** ilo-anki://run?reason=…&lecture=… → the helper's arguments. Any website can open such a link, so nothing else gets through. */
export function parseAnkiUrl(url) {
  const u = new URL(url), reason = u.searchParams.get('reason') ?? '', lecture = u.searchParams.get('lecture');
  if (u.protocol !== 'ilo-anki:' || !/^(finish|send|refresh|upload|open)$/.test(reason) || (lecture !== null && !/^[A-Za-z0-9_-]{1,80}$/.test(lecture))) throw new Error('Not a link from ILO.');
  return lecture ? [reason, lecture] : [reason];
}

/** One `claude -p` run: the prompt goes in on stdin, its JSON reply comes back. */
export function runClaude(bin, args, input, { cwd, env, timeoutMs }, { parseResult, StopRun }) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'], env });
    let out = '', err = '', late = false;
    const timer = setTimeout(() => { late = true; child.kill(); }, timeoutMs);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => { clearTimeout(timer); reject(new StopRun(`Could not start Claude Code (${bin}): ${e.message}`)); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (late) return reject(new Error(`Claude Code took longer than ${timeoutMs / 60_000} minutes.`));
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
export function claudeCaller(lib) {
  const cwd = mkdtempSync(join(tmpdir(), 'ilo-writer-'));
  return (call) => runClaude(claudeBin(), lib.claudeArgs(call), (call.prefix ? call.prefix + '\n\n' : '') + call.user, {
    cwd,
    timeoutMs: 15 * 60_000,
    // the same reply limit as the API call: Haiku's thinking counts towards it, so long lectures need the room
    env: { ...process.env, CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(call.maxTokens) },
  }, lib);
}
