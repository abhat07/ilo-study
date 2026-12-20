/**
 * The reef as one self-contained, animated SVG file, for the Mac desktop widget (Übersicht).
 * After a sync it is saved to your private sync repo as widget/reef.svg (only when it changed, at most every
 * 15 minutes); the widget on your Mac reads it from there with a read-only token. Your study data stays in
 * the private repo like everything else that syncs.
 */
import { render } from 'preact';
import JSZip from 'jszip';
import { loadReef } from '../reef/state';
import { db, sha256 } from '../db';
import type { GitHubRemote } from '../sync/remote';
import { ReefTank } from './Reef';
import { setupAgents, bakeSwim, bakeCss } from '../reef/swim';
import { rng } from '../reef/art';
import { loadTarget, DAILY_XP_GOAL } from '../plan/target';
import TARGET_JSX from '../widgets/target-widget.jsx.txt?raw';
import { isNightAt } from '../reef/sun';
import { Icon } from './Icon';

export const WIDGET_PATH = 'widget/reef.svg';
const STATE_KEY = 'local:widget';
const MIN_GAP = 15 * 60_000;

/** CSS rules the reef's animations need, copied from the app's stylesheet (no reduced-motion rules). */
function reefCss(): string {
  const out: string[] = [];
  const wanted = (sel: string) => /\.rf-|\.reef-tank/.test(sel);
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const r of Array.from(rules)) {
      if (r instanceof CSSKeyframesRule && /^rf/.test(r.name)) out.push(r.cssText);
      else if (r instanceof CSSStyleRule && wanted(r.selectorText) && !/reef-still|reef-motion/.test(r.selectorText)) out.push(r.cssText);
    }
  }
  return out.join('\n');
}

/** Render the reef tank off-screen and return it as a standalone SVG document. */
export async function reefSvg(H = 250): Promise<string> {
  const reef = await loadReef();
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:480px';
  document.body.appendChild(host);
  try {
    // drawn by day: the widget switches it to night itself at sunset (see isNight in the widget)
    render(<ReefTank reef={reef} H={H} night={false} />, host);
    // let effects settle (not requestAnimationFrame: it never fires while the tab is in the background)
    await new Promise((r) => setTimeout(r, 0));
    const svg = host.querySelector('svg');
    if (!svg) throw new Error('no reef');
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.setAttribute('width', '100%');
    svg.removeAttribute('class');
    svg.setAttribute('class', 'reef-tank');
    // bake the swimming into CSS keyframes (a fixed seed, so the file only changes when the reef does)
    const r = rng('widget-swim');
    const { els, agents } = setupAgents(svg as SVGSVGElement, 480, r);
    const css = bakeCss(bakeSwim(agents, H - 34, r));
    els.forEach((el, i) => el.classList.add('bk' + i));
    const style = `<style>${reefCss()}\n${css}\nsvg.reef-tank{display:block;width:100%;height:auto}</style>`;
    return svg.outerHTML.replace(/^(<svg[^>]*>)/, `$1${style}`);
  } finally {
    render(null, host);
    host.remove();
  }
}

/** Save the reef picture for the widget if it changed (called after a successful sync). */
export async function publishWidget(remote: GitHubRemote): Promise<boolean> {
  const d = await db();
  const st = ((await d.get('kv', STATE_KEY)) as { at: number; hash: string; sha: string } | undefined) ?? { at: 0, hash: '', sha: '' };
  if (Date.now() - st.at < MIN_GAP) return false;
  const svg = await reefSvg();
  const hash = await sha256(svg);
  if (hash === st.hash) { await d.put('kv', { ...st, at: Date.now() }, STATE_KEY); return false; }
  const bytes = new TextEncoder().encode(svg);
  let sha = st.sha || (await remote.get(WIDGET_PATH))?.sha || null;
  try {
    sha = await remote.put(WIDGET_PATH, bytes, sha, 'Reef widget');
  } catch {
    // our saved sha was stale (e.g. another device wrote it): fetch the current one and retry once
    sha = await remote.put(WIDGET_PATH, bytes, (await remote.get(WIDGET_PATH))?.sha ?? null, 'Reef widget');
  }
  await d.put('kv', { at: Date.now(), hash, sha }, STATE_KEY);
  return true;
}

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
2. Put a READ-ONLY GitHub token for __REPO__ in token.txt (Contents: Read-only). You can reuse the
   reef widget's token: GitHub → Settings → Developer settings → Fine-grained tokens.
3. Übersicht menu-bar icon → Open Widgets Folder, and move this whole "target.widget" folder into it.

It is a 170 x 170 square like a native "Small" widget, top-right, and refreshes every 2 minutes. The study app updates it as you study (after
each sync, at most every 2 minutes). Click it to open the app. At midnight it asks you to open the app so the
new day's target can be set. To move it, edit CORNER and SLOT at the top of index.jsx (SLOT 0 = in the corner, 1 = next to it).
If you had an earlier version of this widget, copy your existing token.txt into the new folder and keep using it.
Keep the token private: it can read your study data (and nothing else).
`;

/** The Übersicht widget folder (reef.widget), zipped, with your sync repo filled in. The token is yours to add. */
export async function widgetZip(repo: string): Promise<Blob> {
  const zip = new JSZip();
  const dir = zip.folder('reef.widget')!;
  dir.file('index.jsx', WIDGET_JSX.replace('__REPO__', repo).replace('__ISNIGHT__', isNightAt.toString()));
  dir.file('token.txt', 'PASTE-A-READ-ONLY-TOKEN-HERE\n');
  dir.file('README.txt', WIDGET_README.replace(/__REPO__/g, repo));
  return zip.generateAsync({ type: 'blob' });
}

const WIDGET_JSX = `// Your reef, animated, on the Mac desktop (Übersicht: https://tracesof.net/uebersicht/).
// It shows widget/reef.svg from your private sync repo, which the study app updates after it syncs.
// Put a read-only GitHub token in token.txt next to this file (see README.txt).

const REPO = '__REPO__';
// London sunset to sunrise (the same sum the app uses): the reef switches to night by itself, even with the app closed
const isNight = __ISNIGHT__;

export const command = \`TOKEN=$(tr -d '[:space:]' < reef.widget/token.txt); \\
curl -sf -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github.raw" \\
  "https://api.github.com/repos/\${REPO}/contents/widget/reef.svg" || echo "ERROR"\`;

export const refreshFrequency = 10 * 60 * 1000; // every 10 minutes

// Where it sits (like a native "Small" widget, 170 x 170): the corner, and which place along the edge.
const CORNER = 'top-right'; // top-left, top-right, bottom-left, bottom-right
const SLOT = 1; // 0 = in the corner, 1 = next to it (the target widget uses 0)
const [V, H] = CORNER.split('-');

export const className = \`
  \${V}: \${V === 'top' ? 44 : 20}px;
  \${H}: \${20 + SLOT * 186}px;
  width: 170px;
  height: 170px;
  border-radius: 22px;
  overflow: hidden;
  background: #fff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.12), 0 4px 14px rgba(0, 0, 0, 0.18);
  font-family: -apple-system, sans-serif;
  @media (prefers-color-scheme: dark) {
    background: #1c1c1e;
    box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.18), 0 4px 14px rgba(0, 0, 0, 0.5);
  }
  svg.reef-tank { width: 100%; height: 100%; }
\`;

export const render = ({ output, error }) => {
  if (error || !output || !output.trim().startsWith('<svg')) {
    return (
      <div style={{ padding: '14px', fontSize: '12px', lineHeight: 1.35, color: '#8e8e93' }}>
        Can't load your reef yet. Check token.txt (a read-only token for {REPO}), and open the study app once so it saves the picture.
      </div>
    );
  }
  // fill the square from the middle of the tank, cropping the sides
  let svg = output.replace('xMidYMax slice', 'xMidYMid slice');
  if (isNight(Date.now())) svg = svg.replace('class="reef-tank"', 'class="reef-tank night"');
  return <div style={{ width: '100%', height: '100%' }} dangerouslySetInnerHTML={{ __html: svg }} />;
};
`;

const WIDGET_README = `Reef widget for the Mac desktop
===============================

1. Install Übersicht (free): https://tracesof.net/uebersicht/ and open it.
2. Make a READ-ONLY GitHub token, just for this widget:
   GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token
   - Repository access: Only select repositories → __REPO__
   - Permissions → Repository permissions → Contents: Read-only
   - Copy the token.
3. Open token.txt in this folder, replace the placeholder with the token, and save.
4. Übersicht menu-bar icon → Open Widgets Folder, and move this whole "reef.widget" folder into it.

The reef is a 170 x 170 square like a native "Small" widget, top-right next to the target widget, and refreshes every 10 minutes. The study app saves a new picture after it syncs
(at most every 15 minutes), so open the app now and then to keep it up to date.
To move it, edit CORNER and SLOT at the top of index.jsx (SLOT 0 = in the corner, 1 = next to it).
If you had an earlier version of this widget, copy your existing token.txt into the new folder and keep using it.
Keep the token private: it can read your study data (and nothing else).
`;

/** Settings: get the Mac desktop widget. */
export function WidgetCard({ repo, connected }: { repo: string; connected: boolean }) {
  const save = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const download = async () => save(await widgetZip(repo), 'reef.widget.zip');
  const downloadTarget = async () => save(await targetWidgetZip(repo, location.origin + location.pathname), 'target.widget.zip');
  const preview = async () => {
    const w = window.open('', '_blank');
    if (w) w.document.body.innerHTML = `<div style="max-width:480px">${await reefSvg()}</div>`;
  };
  return (
    <div class="card">
      <h2><Icon name="computer" /> Mac desktop widgets</h2>
      <p class="small">
        Two widgets for the Mac desktop, using the free app Übersicht: your <b>animated reef</b> (refreshes every 10 minutes)
        and <b>today's target</b> (both modules' rings, which to start with and your target streak, refreshing every 2 minutes;
        click it to open the app). Both are small square cards that follow the Mac's light or dark look; to move one, edit CORNER and SLOT at the top of its index.jsx. After each sync this app saves them to your private sync repo, and the widgets read them from there.
      </p>
      {connected ? (
        <>
          <ol class="small">
            <li>Install <a href="https://tracesof.net/uebersicht/" target="_blank" rel="noopener">Übersicht</a> on your Mac.</li>
            <li>Download one or both widgets below and unzip them. If you already have them, download again and copy your existing <code>token.txt</code> into the new folders.</li>
            <li>Make a <b>read-only</b> GitHub token for {repo} (Contents: Read-only) and paste it into each widget's <code>token.txt</code> (the same token works for both). Full steps are in README.txt.</li>
            <li>Move the <code>reef.widget</code> and <code>target.widget</code> folders into Übersicht's widgets folder (menu-bar icon → Open Widgets Folder).</li>
          </ol>
          <div class="row">
            <button class="btn primary" onClick={() => void download()}>Reef widget</button>
            <button class="btn primary" onClick={() => void downloadTarget()}>Daily-target widget</button>
            <button class="btn" onClick={() => void preview()}>Preview the reef</button>
          </div>
        </>
      ) : (
        <p class="small muted">Turn on sync first (above): the widget reads your reef from the sync repo.</p>
      )}
    </div>
  );
}
