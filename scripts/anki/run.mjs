#!/usr/bin/env node
/**
 * npm run anki [-- mode]    the Anki helper: puts finished lectures' cards into Anki on this Mac
 *
 * Modes: scheduled (default) · open|finish|send|refresh|upload [lecture] (from ILO's buttons, through ILO Anki.app)
 *        load cards.json · first cards.json card-id · suspend-old · undo · fix-questions [--apply]
 * Its records are in ~/Library/Application Support/ILO Anki (ledger.json, log).
 */
import 'fake-indexeddb/auto';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { browserStorage, claudeCaller, parseAnkiUrl, repo, root, token } from '../nodeApp.mjs';

const dir = join(homedir(), 'Library/Application Support/ILO Anki');
mkdirSync(dir, { recursive: true });
const at = (f) => join(dir, f);
const log = (m) => { const line = `[${new Date().toLocaleString('en-GB')}] ${m}`; console.log(line); appendFileSync(at('log'), line + '\n'); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const running = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

const argv = process.argv[2] === '--url' ? parseAnkiUrl(process.argv[3]) : process.argv.slice(2);
if (argv[0] === 'open') spawnSync('open', ['-a', 'Anki']);

// one run at a time; a click waits its turn (a scheduled run may be writing cards)
const lock = at('lock');
for (const until = Date.now() + 30 * 60_000; ;) {
  try { writeFileSync(lock, String(process.pid), { flag: 'wx' }); break; } catch { /* taken */ }
  if (!running(Number(readFileSync(lock, 'utf8')) || -1)) { unlinkSync(lock); continue; }
  if (!argv[0] || argv[0] === 'scheduled' || Date.now() > until) { log('Another Anki run is still going.'); process.exit(0); }
  await wait(2_000);
}
process.on('exit', () => { try { unlinkSync(lock); } catch { /* gone */ } });

browserStorage();
const { createServer, createServerModuleRunner } = await import('vite');
const server = await createServer({ root, configFile: join(root, 'vite.config.ts'), logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false } });
const runner = createServerModuleRunner(server.environments.ssr, { hmr: false });
let code = 0, mode = '';
try {
  const app = await runner.import('/scripts/anki/job.ts');
  const lib = await runner.import('/scripts/claudeCode.ts');
  const { GitHubRemote } = await runner.import('/src/sync/remote.ts');
  const args = app.parseArgs(argv);
  mode = args.mode;
  // a damaged ledger must stop the run: starting an empty one would add every card twice
  const ledger = existsSync(at('ledger.json')) ? JSON.parse(readFileSync(at('ledger.json'), 'utf8')) : app.emptyLedger();
  const save = () => { writeFileSync(at('ledger.json.new'), JSON.stringify(ledger, null, 1)); renameSync(at('ledger.json.new'), at('ledger.json')); };
  const api = app.ankiConnect();
  const ankiOpen = () => spawnSync('pgrep', ['-xi', 'anki']).status === 0 || spawnSync('curl', ['-s', '-m', '2', 'http://127.0.0.1:8765']).status === 0;
  const python = join(homedir(), 'Library/Application Support/AnkiProgramFiles/.venv/bin/python');
  await app.runAnki(args.mode, args.rest, {
    api, ledger, save, log, wait, ankiOpen, remote: new GitHubRemote(repo, token()), callClaude: claudeCaller(lib), stop: lib.StopRun, now: Date.now,
    readCards: (p) => JSON.parse(readFileSync(p, 'utf8')),
    async openAnki() {
      spawnSync('open', ['-g', '-a', 'Anki']);
      for (let i = 0; i < 30; i++) { try { if (await api.invoke('getActiveProfile')) return true; } catch { /* still opening */ } await wait(2_000); }
      return false;
    },
    async build(cards) {
      if (!existsSync(python)) throw new Error("Anki's own Python has moved (an Anki update?), so no cards were added.");
      writeFileSync(at('package.json'), JSON.stringify(cards));
      execFileSync(python, ['-B', join(root, 'scripts/anki/build_apkg.py'), at('package.json'), at('seed.anki2'), at('cards.apkg')], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, QT_QPA_PLATFORM: 'offscreen' } });
      return at('cards.apkg');
    },
  });
} catch (e) {
  log(`Failed: ${e.message}`);
  code = 1;
  if (process.platform === 'darwin') spawnSync('osascript', ['-e', 'on run a', '-e', 'display notification (item 1 of a) with title "ILO Study: Anki"', '-e', 'end run', e.message.slice(0, 200)]);
} finally {
  await runner.close();
  await server.close();
}
// after a click, the normal writer carries on in the background (it ends with a scheduled Anki run, which writes cards ahead)
if (['finish', 'send', 'upload'].includes(mode)) {
  const out = openSync(join(homedir(), 'Library/Logs/ilo-study-writer.log'), 'a');
  spawn(process.execPath, [join(root, 'scripts/write-ahead.mjs')], { cwd: root, detached: true, stdio: ['ignore', out, out] }).unref();
}
process.exit(code);
