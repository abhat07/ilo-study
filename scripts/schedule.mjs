#!/usr/bin/env node
/**
 * npm run write-ahead:schedule            run write-ahead by itself while this Mac is awake
 * npm run write-ahead:schedule -- --off   stop
 *
 * A macOS launch agent (launchd) asks every half hour whether a run is due (scripts/due.mjs): everything once a day, and the next
 * lessons again 6 hours later until all are ready. The log is ~/Library/Logs/ilo-study-writer.log. Only schedule it on one computer.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.platform !== 'darwin') {
  console.error('This sets up the Mac schedule. On Windows, use Task Scheduler to run `npm run write-ahead` in this folder.');
  process.exit(1);
}
const LABEL = 'com.ilostudy.writeahead';
const plist = join(homedir(), 'Library/LaunchAgents', `${LABEL}.plist`);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const uid = process.getuid();
const quiet = (args) => { try { execFileSync('launchctl', args, { stdio: 'ignore' }); } catch { /* not loaded */ } };

quiet(['bootout', `gui/${uid}/${LABEL}`]);
if (process.argv.includes('--off')) {
  if (existsSync(plist)) unlinkSync(plist);
  console.log('Write-ahead schedule removed.');
  process.exit(0);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const log = join(homedir(), 'Library/Logs/ilo-study-writer.log');
const path = [dirname(process.execPath), join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':');
mkdirSync(dirname(plist), { recursive: true });
writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array><string>${esc(process.execPath)}</string><string>${esc(join(root, 'scripts/write-ahead.mjs'))}</string><string>--auto</string></array>
  <key>WorkingDirectory</key><string>${esc(root)}</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${esc(path)}</string></dict>
  <key>RunAtLoad</key><false/>
  <key>StartInterval</key><integer>1800</integer>
  <key>StandardOutPath</key><string>${esc(log)}</string>
  <key>StandardErrorPath</key><string>${esc(log)}</string>
</dict>
</plist>
`);
quiet(['enable', `gui/${uid}/${LABEL}`]);
execFileSync('launchctl', ['bootstrap', `gui/${uid}`, plist]);
console.log(`Scheduled: runs once a day while this Mac is awake, and the lessons again 6 hours later. Log: ${log}`);
