#!/usr/bin/env node
/** npm run anki:install: makes ~/Applications/ILO Anki.app, which opens ilo-anki:// links from ILO and runs run.mjs once. Safe to repeat. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { root } from '../nodeApp.mjs';

if (process.platform !== 'darwin') throw new Error('The Anki helper needs a Mac.');
const app = join(homedir(), 'Applications/ILO Anki.app');
const path = [dirname(process.execPath), join(homedir(), '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':');
const q = (s) => `quoted form of ${JSON.stringify(s)}`;
const script = `on run
end run
on open location theLink
	do shell script "PATH=" & ${q(path)} & " " & ${q(process.execPath)} & " " & ${q(join(root, 'scripts/anki/run.mjs'))} & " --url " & quoted form of theLink & " >/dev/null 2>&1 &"
end open location
`;
mkdirSync(dirname(app), { recursive: true });
rmSync(app, { recursive: true, force: true });
const src = join(mkdtempSync(join(tmpdir(), 'ilo-anki-')), 'app.applescript');
writeFileSync(src, script);
execFileSync('osacompile', ['-o', app, src]);
const plist = join(app, 'Contents/Info.plist');
const set = (key, type, json) => execFileSync('plutil', ['-replace', key, type, json, plist]);
set('CFBundleIdentifier', '-string', 'com.ilostudy.anki');
set('LSUIElement', '-bool', 'YES');
set('CFBundleURLTypes', '-json', '[{"CFBundleURLName":"com.ilostudy.anki","CFBundleURLSchemes":["ilo-anki"]}]');
execFileSync('codesign', ['--force', '--deep', '-s', '-', app], { stdio: 'ignore' }); // editing Info.plist breaks the first signature
execFileSync('/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister', ['-f', app]);
console.log(`Installed ${app}`);
