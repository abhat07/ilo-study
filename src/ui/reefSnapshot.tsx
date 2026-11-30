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
    render(<ReefTank reef={reef} H={H} />, host);
    // let effects settle (not requestAnimationFrame: it never fires while the tab is in the background)
    await new Promise((r) => setTimeout(r, 0));
    const svg = host.querySelector('svg');
    if (!svg) throw new Error('no reef');
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.setAttribute('width', '100%');
    svg.removeAttribute('class');
    svg.setAttribute('class', 'reef-tank');
    const style = `<style>${reefCss()}\nsvg.reef-tank{display:block;width:100%;height:auto}</style>`;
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

/** The Übersicht widget folder (reef.widget), zipped, with your sync repo filled in. The token is yours to add. */
export async function widgetZip(repo: string): Promise<Blob> {
  const zip = new JSZip();
  const dir = zip.folder('reef.widget')!;
  dir.file('index.jsx', WIDGET_JSX.replace('__REPO__', repo));
  dir.file('token.txt', 'PASTE-A-READ-ONLY-TOKEN-HERE\n');
  dir.file('README.txt', WIDGET_README.replace(/__REPO__/g, repo));
  return zip.generateAsync({ type: 'blob' });
}

const WIDGET_JSX = `// Your reef, animated, on the Mac desktop (Übersicht: https://tracesof.net/uebersicht/).
// It shows widget/reef.svg from your private sync repo, which the study app updates after it syncs.
// Put a read-only GitHub token in token.txt next to this file (see README.txt).

const REPO = '__REPO__';

export const command = \`TOKEN=$(tr -d '[:space:]' < reef.widget/token.txt); \\
curl -sf -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github.raw" \\
  "https://api.github.com/repos/\${REPO}/contents/widget/reef.svg" || echo "ERROR"\`;

export const refreshFrequency = 10 * 60 * 1000; // every 10 minutes

// Where it sits and how big it is: change left/bottom/width to move or resize it.
export const className = \`
  left: 28px;
  bottom: 28px;
  width: 440px;
  border-radius: 22px;
  overflow: hidden;
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.35);
  font-family: -apple-system, sans-serif;
\`;

export const render = ({ output, error }) => {
  if (error || !output || !output.trim().startsWith('<svg')) {
    return (
      <div style={{ padding: '16px', background: 'rgba(10, 60, 90, 0.85)', color: 'white', fontSize: '13px' }}>
        🪸 Can't load your reef yet. Check token.txt (a read-only token for {REPO}), and open the study app once so it saves the picture.
      </div>
    );
  }
  return <div dangerouslySetInnerHTML={{ __html: output }} />;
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

The reef appears bottom-left and refreshes every 10 minutes. The study app saves a new picture after it syncs
(at most every 15 minutes), so open the app now and then to keep it up to date.
To move or resize it, edit left/bottom/width in index.jsx.
Keep the token private: it can read your study data (and nothing else).
`;

/** Settings: get the Mac desktop widget. */
export function WidgetCard({ repo, connected }: { repo: string; connected: boolean }) {
  const download = async () => {
    const url = URL.createObjectURL(await widgetZip(repo));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'reef.widget.zip';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const preview = async () => {
    const w = window.open('', '_blank');
    if (w) w.document.body.innerHTML = `<div style="max-width:480px">${await reefSvg()}</div>`;
  };
  return (
    <div class="card">
      <h2>🖥 Reef on your Mac desktop</h2>
      <p class="small">
        An animated reef widget for the Mac desktop, using the free app Übersicht. After each sync this app saves a picture
        of your reef to your private sync repo; the widget shows it and refreshes every 10 minutes.
      </p>
      {connected ? (
        <>
          <ol class="small">
            <li>Install <a href="https://tracesof.net/uebersicht/" target="_blank" rel="noopener">Übersicht</a> on your Mac.</li>
            <li>Download the widget below and unzip it.</li>
            <li>Make a <b>read-only</b> GitHub token for {repo} (Contents: Read-only) and paste it into <code>token.txt</code>. Full steps are in README.txt.</li>
            <li>Move the <code>reef.widget</code> folder into Übersicht's widgets folder (menu-bar icon → Open Widgets Folder).</li>
          </ol>
          <div class="row">
            <button class="btn primary" onClick={() => void download()}>Download the widget</button>
            <button class="btn" onClick={() => void preview()}>Preview the picture</button>
          </div>
        </>
      ) : (
        <p class="small muted">Turn on sync first (above): the widget reads your reef from the sync repo.</p>
      )}
    </div>
  );
}
