import { play } from '../../src/scenes/stage';
import { clauses, sceneProblem, type Scene, stageLength } from '../../src/scenes/spec';

const q = new URLSearchParams(location.search), out = document.getElementById('out')!, dark = q.get('dark') === '1';
document.documentElement.dataset.scheme = dark ? 'dark' : 'light'; if (dark) document.body.style.cssText = 'background:#262624;color:#eee';
if (q.get('c')) document.body.style.setProperty('--c', q.get('c')); if (q.get('h')) document.body.style.setProperty('--h', `${q.get('h')}px`);
const all = Object.entries(await (await fetch(q.get('src')!)).json() as Record<string, Scene>), from = Number(q.get('from') ?? 0);
let bad = 0;
for (const [text, scene] of all.slice(from, from + Number(q.get('n') ?? 12))) {
  const wrong = sceneProblem(scene, text), parts = clauses(text); let first = 0;
  if (wrong) { bad++; const d = document.createElement('div'); d.className = 'cell cap'; d.style.color = 'red'; d.textContent = `${wrong}: ${text}`; out.append(d); continue; }
  for (const [n, g] of scene.stages.entries()) {
    const cell = document.createElement('div'); cell.className = 'cell'; const box = document.createElement('div'); box.className = 'scene-box'; const cap = document.createElement('div'); cap.className = 'cap'; cap.textContent = `${n + 1}/${scene.stages.length} ${parts.slice(first, g.to + 1).join('')}`; first = g.to + 1; cell.append(box, cap); out.append(cell);
    const p = await play(box, scene, dark, () => {}); p.draw(n, Number(q.get('t') ?? stageLength(g)));
    const img = new Image(); img.src = box.querySelector('canvas')!.toDataURL(); const labels = [...box.children].filter((x) => x.tagName !== 'CANVAS').map((x) => x.cloneNode(true)); p.close(); box.replaceChildren(img, ...labels);
  }
}
document.title = `done ${bad} bad`;
