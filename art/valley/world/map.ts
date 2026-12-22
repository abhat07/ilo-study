// Writes the world's numbers for map.py to draw. See map.sh.
import { writeFileSync } from 'node:fs';
import { height, LANDMARKS, limits, leave, on, lengthOf, PLACES, plants, ROUTES, spot, STANDINS, STOPS } from '../../../src/valley/world';

const [X0, X1, Z0, Z1, K] = [-560, 900, -440, 260, 2], w = (X1 - X0) / K, h = (Z1 - Z0) / K, a = new Float32Array(w * h * 6);
let t = performance.now(); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = X0 + i * K, z = Z0 + j * K, s = spot(x, z); a.set([height(x, z, s), s.d, s.sand, s.rock, s.leave, s.deep], (j * w + i) * 6); }
console.log(`${w * h} points in ${Math.round(performance.now() - t)} ms`); t = performance.now(); const p = plants(); console.log(`${p.length} plants in ${Math.round(performance.now() - t)} ms`, JSON.stringify(p.reduce((o, q) => { o[q.kind] = (o[q.kind] ?? 0) + 1; return o; }, {} as Record<string, number>)));
writeFileSync(`${process.argv[2]}/map.bin`, new Uint8Array(a.buffer));
writeFileSync(`${process.argv[2]}/map.json`, JSON.stringify({ X0, Z0, K, w, h, plants: p.map((q) => [q.kind, Math.round(q.x), Math.round(q.z)]), routes: ROUTES.map((r) => ({ kind: r.kind, y: r.y ?? 0, pts: Array.from({ length: 80 }, (_, i) => on(r, (i / 79) * lengthOf(r))) })), places: PLACES.map((q) => { const r = q.route === undefined ? null : ROUTES[q.route], b = r ? on(r, q.at as number) : [(q.at as number[])[0], (q.at as number[])[1]]; let head = r ? 0 : (q.at as number[])[2]; if (r) { const c = on(r, (q.at as number) + 0.5); head = Math.atan2(b[1] - c[1], c[0] - b[0]); } return { kind: q.kind, at: b, head, size: STANDINS[q.kind] ?? { front: 4, back: 4 } }; }), marks: LANDMARKS, stops: STOPS, limits: Array.from({ length: 200 }, (_, i) => limits(-352 + (i * 1094) / 199)) }));
