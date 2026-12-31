#!/usr/bin/env node
/**
 * npm run write-ahead:schedule            daily while this Mac is on: everything at 04:00, and the next lessons again at 22:30
 * npm run write-ahead:schedule -- --off   stop both
 *
 * The 22:30 run only merges repeated steps and chooses 3D scenes. It takes itself off the schedule once every lesson is ready
 * (--lessons-off). macOS launch agents (launchd). Runs missed while the Mac sleeps happen when it wakes. The log is
 * ~/Library/Logs/ilo-study-writer.log. Only schedule it on one computer.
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
const RUNS = [{ label: 'com.ilostudy.writeahead', args: [], hour: 4, minute: 0 }, { label: 'com.ilostudy.writeahead.lessons', args: ['--lessons'], hour: 22, minute: 30 }];
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const uid = process.getuid();
const plistOf = (label) => join(homedir(), 'Library/LaunchAgents', `${label}.plist`);
const quiet = (args) => { try { execFileSync('launchctl', args, { stdio: 'ignore' }); } catch { /* not loaded */ } };
// the file goes first: stopping an agent also stops the run that asked for it
const remove = ({ label }) => { if (existsSync(plistOf(label))) unlinkSync(plistOf(label)); quiet(['bootout', `gui/${uid}/${label}`]); };

if (process.argv.includes('--lessons-off')) {
  remove(RUNS[1]);
  process.exit(0);
}
RUNS.forEach(remove);
if (process.argv.includes('--off')) {
  console.log('Write-ahead schedule removed.');
  process.exit(0);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const log = join(homedir(), 'Library/Logs/ilo-study-writer.log');
const path = [dirname(process.execPath), join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':');
mkdirSync(join(homedir(), 'Library/LaunchAgents'), { recursive: true });
for (const { label, args, hour, minute } of RUNS) {
  writeFileSync(plistOf(label), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key>
  <array>${[process.execPath, join(root, 'scripts/write-ahead.mjs'), ...args].map((a) => `<string>${esc(a)}</string>`).join('')}</array>
  <key>WorkingDirectory</key><string>${esc(root)}</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${esc(path)}</string></dict>
  <key>RunAtLoad</key><false/>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>${hour}</integer><key>Minute</key><integer>${minute}</integer></dict>
  <key>StandardOutPath</key><string>${esc(log)}</string>
  <key>StandardErrorPath</key><string>${esc(log)}</string>
</dict>
</plist>
`);
  quiet(['enable', `gui/${uid}/${label}`]);
  execFileSync('launchctl', ['bootstrap', `gui/${uid}`, plistOf(label)]);
}
console.log(`Scheduled: everything daily at 04:00, lessons also at 22:30. Log: ${log}`);
