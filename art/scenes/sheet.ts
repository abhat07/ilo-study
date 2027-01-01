import { isFlat, play as flat } from '../../src/scenes/flat';
import { moves, sceneProblem, type Scene, stageLengths, tidy } from '../../src/scenes/spec';
import { play } from '../../src/scenes/stage';

const q = new URLSearchParams(location.search), out = document.getElementById('out')!, dark = q.get('dark') === '1';
document.documentElement.dataset.scheme = dark ? 'dark' : 'light'; if (dark) document.body.style.cssText = 'background:#262624;color:#eee';
if (q.get('c')) document.body.style.setProperty('--c', q.get('c')); if (q.get('h')) document.body.style.setProperty('--h', `${q.get('h')}px`);
const only = q.get('f')?.split(','), all = Object.entries(await (await fetch(q.get('src')!)).json() as Record<string, Scene | null>).map(([t, s], i) => [t, s, i + 1] as const).filter((x): x is readonly [string, Scene, number] => !!x[1] && (!only || only.includes(x[1].f))), from = Number(q.get('from') ?? 0);
let bad = 0;
for (const [text, raw, no] of all.slice(from, from + Number(q.get('n') ?? 12))) {
  const wrong = sceneProblem(raw, text);
  if (wrong) { bad++; const d = document.createElement('div'); d.className = 'cell cap'; d.style.color = 'red'; d.textContent = `${no} ${wrong}: ${text}`; out.append(d); continue; }
  const scene = tidy(raw), lens = stageLengths(scene);
  for (const [n, g] of scene.stages.entries()) {
    const cell = document.createElement('div'); cell.className = 'cell'; const box = document.createElement('div'); box.className = 'scene-box'; const cap = document.createElement('div'); cap.className = 'cap'; cap.textContent = `${no}. ${n + 1}/${scene.stages.length}${moves(scene) ? '' : ' still'} · ${g.say ?? ''}${n ? '' : ` — ${text.slice(0, 150)}`}`; cell.append(box, cap); out.append(cell);
    const p = isFlat(scene) ? flat(box, scene) : await play(box, scene, dark, () => {}); p.draw(n, q.get('at') ? lens[n] * Number(q.get('at')) : lens[n]);
    if (isFlat(scene)) continue;
    const img = new Image(); img.src = box.querySelector('canvas')!.toDataURL(); const labels = [...box.children].filter((x) => x.tagName !== 'CANVAS').map((x) => x.cloneNode(true)); p.close(); box.replaceChildren(img, ...labels);
  }
}
document.title = `done ${bad} bad`;
