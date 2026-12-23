import JSZip from 'jszip';
import { db, sha256 } from '../db';
import type { GitHubRemote } from '../sync/remote';
import { loadTarget, DAILY_XP_GOAL } from '../plan/target';
import TARGET_JSX from '../widgets/target-widget.jsx.txt?raw';
import { Icon } from './Icon';

// ---------------- daily-target widget ----------------

export const TARGET_PATH = 'widget/target.json';
const TARGET_STATE = 'local:widget-target';
const TARGET_GAP = 2 * 60_000;

/**
 * Today's target as the small JSON file the desktop widgets (and Asal) show; null before any module is set up.
 * They show reviewGoal - reviewsDone, so reviewGoal here is done + still to do: the same number as the app's buttons.
 */
export async function targetJson(): Promise<string | null> {
  const t = await loadTarget();
  if (!t) return null;
  const reviews = (m: { reviewsDone: number; toDo: number }) => m.reviewsDone + m.toDo;
  return JSON.stringify({
    day: t.day,
    goal: t.goal,
    doneToday: t.modules.reduce((s, m) => s + m.doneToday, 0),
    hit: t.hit,
    xp: DAILY_XP_GOAL,
    streak: t.streak,
    best: t.best,
    left: t.modules.reduce((s, m) => s + m.left, 0),
    daysLeft: t.daysLeft,
    learnBy: new Date(t.learnBy).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    reviewGoal: t.modules.reduce((s, m) => s + reviews(m), 0),
    reviewsDone: t.modules.reduce((s, m) => s + m.reviewsDone, 0),
    modules: t.modules.map((m) => ({ short: m.short, goal: m.goal, doneToday: m.doneToday, hit: m.hit, next: m.next?.label ?? '', reviewGoal: reviews(m), reviewsDone: m.reviewsDone })),
    updated: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
  });
}

/** Save today's target for the widget if it changed (called after a successful sync; at most every 2 minutes). */
export async function publishTarget(remote: GitHubRemote): Promise<boolean> {
  const d = await db();
  const st = ((await d.get('kv', TARGET_STATE)) as { at: number; hash: string; sha: string } | undefined) ?? { at: 0, hash: '', sha: '' };
  if (Date.now() - st.at < TARGET_GAP) return false;
  const json = await targetJson();
  if (!json) return false;
  // the "updated" time alone doesn't count as a change
  const hash = await sha256(json.replace(/"updated":"[^"]*"/, ''));
  if (hash === st.hash) { await d.put('kv', { ...st, at: Date.now() }, TARGET_STATE); return false; }
  const bytes = new TextEncoder().encode(json);
  let sha = st.sha || (await remote.get(TARGET_PATH))?.sha || null;
  try {
    sha = await remote.put(TARGET_PATH, bytes, sha, 'Daily target widget');
  } catch {
    sha = await remote.put(TARGET_PATH, bytes, (await remote.get(TARGET_PATH))?.sha ?? null, 'Daily target widget');
  }
  await d.put('kv', { at: Date.now(), hash, sha }, TARGET_STATE);
  return true;
}

/** The Übersicht folder for the daily-target widget, zipped, with your sync repo and the app's address filled in. */
export async function targetWidgetZip(repo: string, app: string): Promise<Blob> {
  const zip = new JSZip();
  const dir = zip.folder('target.widget')!;
  dir.file('index.jsx', TARGET_JSX.replace('__REPO__', repo).replace('__APP__', app));
  dir.file('token.txt', 'PASTE-A-READ-ONLY-TOKEN-HERE\n');
  dir.file('README.txt', TARGET_README.replace(/__REPO__/g, repo));
  return zip.generateAsync({ type: 'blob' });
}

const TARGET_README = `Daily-target widget for the Mac desktop
=======================================

Shows today's target (both modules, which to start with, progress rings and your target streak).

1. Install Übersicht (free): https://tracesof.net/uebersicht/ and open it.
2. Make a fine-grained GitHub token: GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token. Select only __REPO__, set Repository permissions → Contents: Read-only, then copy it into token.txt.
3. Übersicht menu-bar icon → Open Widgets Folder, and move this whole "target.widget" folder into it.

It is a 170 x 170 square like a native "Small" widget, top-right, and refreshes every 2 minutes. The study app updates it as you study (after
each sync, at most every 2 minutes). Click it to open the app. At midnight it asks you to open the app so the
new day's target can be set. To move it, edit CORNER and SLOT at the top of index.jsx (SLOT 0 = in the corner, 1 = next to it).
If you had an earlier version of this widget, copy your existing token.txt into the new folder and keep using it.
Keep the token private: it can read your study data (and nothing else).
`;

/** Settings: download the daily-target widget. */
export function WidgetCard({ repo, connected }: { repo: string; connected: boolean }) {
  const download = async () => {
    const url = URL.createObjectURL(await targetWidgetZip(repo, location.origin + location.pathname));
    const a = document.createElement('a'); a.href = url; a.download = 'target.widget.zip'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  return <div class="card"><h2><Icon name="computer" /> Mac widget</h2><p class="small">Your daily target: both modules' progress, which to start with and your target streak. It refreshes every 2 minutes and opens the app when clicked.</p>
    {connected ? <><ol class="small"><li>Install <a href="https://tracesof.net/uebersicht/" target="_blank" rel="noopener">Übersicht</a> on your Mac.</li><li>Download and unzip the widget. Make a read-only fine-grained GitHub token for {repo}, with Contents: Read-only, and paste it into <code>token.txt</code>. Full steps are in README.txt.</li><li>Move <code>target.widget</code> into Übersicht's widgets folder.</li></ol><button class="btn primary" onClick={() => void download()}>Daily-target widget</button></> : <p class="small muted">Turn on sync first (above): the widget reads your target from the sync repo.</p>}</div>;
}
