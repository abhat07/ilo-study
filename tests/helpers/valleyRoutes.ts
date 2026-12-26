import { rot, type Joint, type Mover, type V } from '../../src/valley/motion';
import { Glider, Herd, astray } from '../../src/valley/herd';
import { HABITS } from '../../src/valley/habits';
import * as bend from '../../src/valley/river';
import { height, NESTS, plants, REACH, ROUTES, spot, STANDINS, stones, WATER, type Place } from '../../src/valley/world';
import { Stander } from '../../src/valley/stand';
import { Crawler } from '../../src/valley/crawl';
import { Flyer, RHAMPHORHYNCHUS } from '../../src/valley/fly';
import { ELASMOSAURUS, ICHTHYOSAURUS, LIOPLEURODON, METRIORHYNCHUS, MOSASAURUS, PLESIOSAURUS, SHONISAURUS, Swimmer } from '../../src/valley/swim';
import { Walker } from '../../src/valley/walk';
import { Walker4 } from '../../src/valley/walk4';
import { Stalker } from '../../src/valley/stalk';
import { CARCHARODONTOSAURUS, DIMETRODON, DIPLODOCUS, GALLIMIMUS, IGUANODON, PARASAUROLOPHUS, POLACANTHUS, PSITTACOSAURUS, QUETZALCOATLUS, SARCOSUCHUS, SINOSAUROPTERYX, SPINOSAURUS, STEGOSAURUS, STYRACOSAURUS, THERIZINOSAURUS, VELOCIRAPTOR, YUTYRANNUS } from '../../src/valley/gaits';
import joints from '../../art/valley/baryonyx/baryonyx-walk-joints.json';
import joints4 from '../../art/valley/triceratops/triceratops-walk-joints.json';
import jointsS from '../../art/valley/stegosaurus/stegosaurus-walk-joints.json';
import jointsD from '../../art/valley/diplodocus/diplodocus-walk-joints.json';
import jointsY from '../../art/valley/styracosaurus/styracosaurus-walk-joints.json';
import jointsQ from '../../art/valley/quetzalcoatlus/quetzalcoatlus-walk-joints.json';
import jointsP from '../../art/valley/parasaurolophus/parasaurolophus-walk-joints.json';
import jointsG from '../../art/valley/gallimimus/gallimimus-walk-joints.json';
import jointsV from '../../art/valley/velociraptor/velociraptor-walk-joints.json';
import jointsT from '../../art/valley/tanystropheus/tanystropheus-walk-joints.json';
import jointsA from '../../art/valley/archelon/archelon-walk-joints.json';
import jointsE from '../../art/valley/elasmosaurus/elasmosaurus-walk-joints.json';
import jointsM from '../../art/valley/mosasaurus/mosasaurus-walk-joints.json';
import jointsI from '../../art/valley/ichthyosaurus/ichthyosaurus-walk-joints.json';
import jointsL from '../../art/valley/plesiosaurus/plesiosaurus-walk-joints.json';
import jointsB from '../../art/valley/liopleurodon/liopleurodon-walk-joints.json';
import jointsH from '../../art/valley/shonisaurus/shonisaurus-walk-joints.json';
import jointsN from '../../art/valley/pteranodon/pteranodon-walk-joints.json';
import jointsO from '../../art/valley/spinosaurus/spinosaurus-walk-joints.json';
import jointsC from '../../art/valley/carcharodontosaurus/carcharodontosaurus-walk-joints.json';
import jointsU from '../../art/valley/yutyrannus/yutyrannus-walk-joints.json';
import jointsK from '../../art/valley/iguanodon/iguanodon-walk-joints.json';
import jointsQ2 from '../../art/valley/polacanthus/polacanthus-walk-joints.json';
import jointsO2 from '../../art/valley/metriorhynchus/metriorhynchus-walk-joints.json';
import jointsS5 from '../../art/valley/sarcosuchus/sarcosuchus-walk-joints.json';
import jointsS6 from '../../art/valley/sinosauropteryx/sinosauropteryx-walk-joints.json';
import jointsR2 from '../../art/valley/rhamphorhynchus/rhamphorhynchus-walk-joints.json';
import jointsX from '../../art/valley/psittacosaurus/psittacosaurus-walk-joints.json';
import jointsD4 from '../../art/valley/dimetrodon/dimetrodon-walk-joints.json';
import jointsZ from '../../art/valley/therizinosaurus/therizinosaurus-walk-joints.json';

/** The animals finished in stage 5: skeleton, walk, and snout and tail tips as modelled, each with the joint that carries it. */
export const NEW = {
  stegosaurus: { joints: jointsS as Joint[], gait: STEGOSAURUS, speed: 0.9, turn: 0.15, tips: [['head', [3.25, 1.05, 0]], ['tail8', [-3.68, 1.2, 0.5]], ['tail8', [-3.68, 1.2, -0.5]]] as [string, V][] },
  diplodocus: { joints: jointsD as Joint[], gait: DIPLODOCUS, speed: 1.1, turn: 0.06, tips: [['head', [8.9, 4.4, 0]], ['tail14', [-15.6, 1.2, 0]]] as [string, V][] },
  parasaurolophus: { joints: jointsP as Joint[], gait: PARASAUROLOPHUS, speed: 1.2, turn: 0.18, tips: [['head', [3.8, 2, 0]], ['tail9', [-4.82, 1.95, 0]]] as [string, V][] },
  iguanodon: { joints: jointsK as Joint[], gait: IGUANODON, speed: 1, turn: 0.17, tips: [['head', [3.96, 2.3, 0]], ['tail9', [-4.87, 1.97, 0]]] as [string, V][] },
  polacanthus: { joints: jointsQ2 as Joint[], gait: POLACANTHUS, speed: 0.6, turn: 0.25, tips: [['head', [2.44, 0.45, 0]], ['tail8', [-2.55, 0.535, 0]]] as [string, V][] },
  velociraptor: { joints: jointsV as Joint[], gait: VELOCIRAPTOR, speed: 1.2, turn: 0.45, tips: [['head', [0.75, 0.6, 0]], ['tail10', [-1.235, 0.585, 0]]] as [string, V][] },
  therizinosaurus: { joints: jointsZ as Joint[], gait: THERIZINOSAURUS, speed: 0.8, turn: 0.15, tips: [['head', [4.115, 4.425, 0]], ['tail10', [-4.21, 1.16, 0]]] as [string, V][] },
  spinosaurus: { joints: jointsO as Joint[], gait: SPINOSAURUS, speed: 0.9, turn: 0.12, tips: [['head', [6.05, 2.61, 0]], ['tail10', [-6.64, 1.59, 0]]] as [string, V][] },
  carcharodontosaurus: { joints: jointsC as Joint[], gait: CARCHARODONTOSAURUS, speed: 1.2, turn: 0.15, tips: [['head', [5.3, 2.78, 0]], ['tail10', [-6.75, 2.73, 0]]] as [string, V][] },
  yutyrannus: { joints: jointsU as Joint[], gait: YUTYRANNUS, speed: 1.15, turn: 0.18, tips: [['head', [3.05, 2.05, 0]], ['tail10', [-4.84, 1.72, 0]]] as [string, V][] },
  psittacosaurus: { joints: jointsX as Joint[], gait: PSITTACOSAURUS, speed: 0.8, turn: 0.45, tips: [['head', [0.76, 0.52, 0]], ['head', [0.625, 0.54, 0.112]], ['head', [0.625, 0.54, -0.112]], ['tail10', [-0.96, 0.41, 0]]] as [string, V][] },
  styracosaurus: { joints: jointsY as Joint[], gait: STYRACOSAURUS, speed: 0.85, turn: 0.16, tips: [['head', [2.93, 1.35, 0]], ['head', [1.74, 2.53, 0.33]], ['head', [1.74, 2.53, -0.33]], ['head', [1.72, 2.18, 0.59]], ['head', [1.72, 2.18, -0.59]], ['tail8', [-1.98, 0.5, 0]]] as [string, V][] },
  quetzalcoatlus: { joints: jointsQ as Joint[], gait: QUETZALCOATLUS, speed: 0.9, turn: 0.14, tips: [['head', [4.52, 3.66, 0]], ['head', [2.86, 4.67, 0]], ['wingL', [0.71, 2.72, -0.6]], ['wingR', [0.71, 2.72, 0.6]], ['tail2', [-0.42, 1.82, 0]]] as [string, V][] },
  gallimimus: { joints: jointsG as Joint[], gait: GALLIMIMUS, speed: 1.25, turn: 0.24, tips: [['head', [2.63, 2.2, 0]], ['tail10', [-3.47, 1.2, 0]]] as [string, V][] },
  sinosauropteryx: { joints: jointsS6 as Joint[], gait: SINOSAUROPTERYX, speed: 0.55, turn: 0.45, tips: [['head', [0.37, 0.267, 0]], ['tail10', [-0.638, 0.234, 0]]] as [string, V][] },
  sarcosuchus: { joints: jointsS5 as Joint[], gait: SARCOSUCHUS, speed: 0.6, turn: 0.14, tips: [['head', [4.62, 0.85, 0]], ['tail9', [-4.8, 0.17, 0]]] as [string, V][] },
  dimetrodon: { joints: jointsD4 as Joint[], gait: DIMETRODON, speed: 0.42, turn: 0.3, tips: [['head', [1.65, 0.42, 0]], ['tail8', [-1.3, 0.21, 0]]] as [string, V][] },
};
/** The Tanystropheus only stands, so it is not in the list above: the walking tests would have nothing to measure. */
export const stander = (seed: number, ground?: (x: number, z: number) => number) => new Stander(jointsT as Joint[], seed, ground);
/** Animals with their own way of moving, and the parts that reach past their joints: like the Tanystropheus, not for the walking tests. */
export const OTHERS: Record<string, { make: (seed: number) => Mover; tips: [string, V][] }> = {
  archelon: { make: (seed) => new Crawler(jointsA as Joint[], seed), tips: [['head', [2.38, 0.4, 0]], ['tail3', [-1.94, 0.06, 0]], ['fingersL', [-0.2, 0.05, -2.22]], ['fingersR', [-0.2, 0.05, 2.22]]] },
  elasmosaurus: { make: (seed) => new Swimmer(jointsE as Joint[], seed, ELASMOSAURUS), tips: [['head', [7.51, 2.03, 0]], ['tail3', [-2.82, 2.02, 0]], ['fingersL', [0.3, 1.27, -2.05]], ['fingersR', [0.3, 1.27, 2.05]], ['toesL', [-1.75, 1.42, -1.77]], ['toesR', [-1.75, 1.42, 1.77]]] },
  mosasaurus: { make: (seed) => new Swimmer(jointsM as Joint[], seed, MOSASAURUS), tips: [['head', [4.77, 2.1, 0]], ['head', [4.33, 2.26, 0.12]], ['pelvis', [1.53, 2.79, 0]], ['tail8', [-5.76, 2.92, 0]], ['tail9', [-7.21, 1.76, 0]], ['fingersL', [1.43, 0.68, -1.5]], ['fingersR', [1.43, 0.68, 1.5]], ['toesL', [-2.26, 1.29, -1.2]], ['toesR', [-2.26, 1.29, 1.2]]] },
  ichthyosaurus: { make: (seed) => new Swimmer(jointsI as Joint[], seed, ICHTHYOSAURUS), tips: [['head', [1.05, 0.615, 0]], ['pelvis', [-0.35, 1.11, 0]], ['tail9', [-1.52, 0.99, 0]], ['tail9', [-1.53, 0.35, 0]], ['fingersL', [0.1, 0.34, -0.36]], ['fingersR', [0.1, 0.34, 0.36]], ['toesL', [-0.68, 0.4, -0.19]], ['toesR', [-0.68, 0.4, 0.19]]] },
  plesiosaurus: { make: (seed) => new Swimmer(jointsL as Joint[], seed, PLESIOSAURUS), tips: [['head', [2.05, 0.665, 0]], ['pelvis', [0.02, 0.86, 0]], ['tail4', [-1.25, 0.67, 0]], ['tail4', [-1.13, 0.78, 0]], ['fingersL', [0.1, 0.454, -0.77]], ['fingersR', [0.1, 0.454, 0.77]], ['toesL', [-0.64, 0.487, -0.635]], ['toesR', [-0.64, 0.487, 0.635]]] },
  liopleurodon: { make: (seed) => new Swimmer(jointsB as Joint[], seed, LIOPLEURODON), tips: [['head', [3.455, 1.955, 0]], ['head', [2.36, 2.24, 0]], ['pelvis', [0, 2.434, 0]], ['tail4', [-2.76, 1.97, 0]], ['tail4', [-2.3, 2.21, 0]], ['fingersL', [0.22, 1.364, -1.488]], ['fingersR', [0.22, 1.364, 1.488]], ['toesL', [-1.9, 1.534, -1.453]], ['toesR', [-1.9, 1.534, 1.453]]] },
  shonisaurus: { make: (seed) => new Swimmer(jointsH as Joint[], seed, SHONISAURUS), tips: [['head', [5.61, 3.24, 0]], ['head', [2.54, 3.67, 0]], ['pelvis', [0, 4.01, 0]], ['tail9', [-7.6, 4.19, 0]], ['tail9', [-8.35, 2.75, 0]], ['fingersL', [0.24, 1.6, -1.78]], ['fingersR', [0.24, 1.6, 1.78]], ['toesL', [-4.88, 1.78, -1.5]], ['toesR', [-4.88, 1.78, 1.5]]] },
  metriorhynchus: { make: (seed) => new Swimmer(jointsO2 as Joint[], seed, METRIORHYNCHUS), tips: [['head', [1.23, 0.69, 0]], ['head', [0.75, 0.756, 0]], ['pelvis', [0, 0.79, 0]], ['tail9', [-1.604, 0.88, 0]], ['tail9', [-1.77, 0.415, 0]], ['fingersL', [0.259, 0.504, -0.224]], ['fingersR', [0.259, 0.504, 0.224]], ['toesL', [-0.772, 0.368, -0.333]], ['toesR', [-0.772, 0.368, 0.333]]] },
  pteranodon: { make: (seed) => new Flyer(jointsN as Joint[], seed, height), tips: [['head', [1.87, 1.28, 0]], ['head', [0.38, 1.85, 0]], ['wing4L', [0.16, 1.1, -2.768]], ['wing4R', [0.16, 1.1, 2.768]], ['footL', [-0.98, 1, -0.33]], ['footR', [-0.98, 1, 0.33]]] },
  rhamphorhynchus: { make: (seed) => new Flyer(jointsR2 as Joint[], seed, height, RHAMPHORHYNCHUS), tips: [['head', [0.401, 0.372, 0]], ['head', [0.238, 0.416, 0]], ['tail6', [-0.677, 0.325, 0]], ['wing4L', [-0.11, 0.385, -0.873]], ['wing4R', [-0.11, 0.385, 0.873]], ['footL', [-0.265, 0.328, -0.091]], ['footR', [-0.265, 0.328, 0.091]]] },
};
type Two = 'velociraptor' | 'gallimimus' | 'therizinosaurus' | 'spinosaurus' | 'carcharodontosaurus' | 'yutyrannus' | 'psittacosaurus' | 'sinosauropteryx'; const TWO: Record<Two, number[]> = { velociraptor: [3, 4], gallimimus: [2, 3, 4], therizinosaurus: [1, 2, 3, 4], spinosaurus: [2, 3, 4], carcharodontosaurus: [2, 3, 4], yutyrannus: [2, 3, 4], psittacosaurus: [2, 3, 4], sinosauropteryx: [2, 3, 4] }, isTwo = (k: string): k is Two => k in TWO; // the two-legged ones, and the toes they stand on
export const walkerOf = (k: keyof typeof NEW, seed: number) => (isTwo(k) ? new Walker(NEW[k].joints, seed, NEW[k].gait) : new (k === 'quetzalcoatlus' ? Stalker : Walker4)(NEW[k].joints, seed, NEW[k].gait));
/** The joints that carry weight in each foot, in the walker's order: every landing toe of a two-legged animal, one toe joint for each foot of a four-legged one. */
export const landing = (k: keyof typeof NEW) => (isTwo(k) ? ['L', 'R'].map((s) => TWO[k].map((n) => `toe${n}a${s}`)) : [['toesL'], ['fingersL'], ['toesR'], ['fingersR']]);
const isNew = (k: string): k is keyof typeof NEW => k in NEW;

/** Snout or horn tip, tail tip and frill edges as modelled: the parts that reach past the joints. */
const TIPS: Record<string, V[]> = { baryonyx: [[3.75, 2.1, 0]], triceratops: [[4.75, 2.35, 0.35], [4.75, 2.35, -0.35], [2.7, 2.6, 0.85], [2.7, 2.6, -0.85]] };
/** The sole under each foot's toe joint, carried by the posed toes: how far it creeps over the ground during one planted step. */
const TOES = /^(toe3a|toes|fingers)[LR]$/;
export function soles(m: { kind: string; walker: unknown }) {
  const w = m.walker as Walker, js = isNew(m.kind) ? NEW[m.kind].joints : (m.kind === 'baryonyx' ? joints : joints4) as Joint[], ids = js.map((_, k) => k).filter((k) => TOES.test(js[k].name) && (m.kind !== 'baryonyx' || js[k].name.startsWith('toe3')));
  const at = (k: number): V => { const d = rot(w.wq[k], [0, -js[k].pos[1], 0]); return w.toWorld([w.wp[k][0] + d[0], w.wp[k][1] + d[1], w.wp[k][2] + d[2]]); };
  // the new animals by name: the nearest joint can be another foot's when a long step is under way
  const foot = isNew(m.kind) ? landing(m.kind).map((t) => t.map((n) => js.findIndex((j) => j.name === n))) : w.feet.map((f) => [ids.reduce((a, b) => (Math.hypot(at(a)[0] - f.ball[0], at(a)[2] - f.ball[2]) < Math.hypot(at(b)[0] - f.ball[0], at(b)[2] - f.ball[2]) ? a : b))]), last: (V[] | undefined)[] = foot.map(() => undefined), run = foot.map((t) => t.map(() => 0));
  return () => { let worst = 0; w.feet.forEach((f, i) => { if (f.swing || w.air || w.base || (i % 2 === 1 && w.feet.length === 4 && w.act.bow > 0.02) /* rearing up, its front feet peel off the ground toes last: valleyHabits.test.ts holds them to 0.025 */ || (i === w.feet.length / 2 - 1 && w.act.paw + Math.abs(w.act.rake) > 1e-3)) { last[i] = undefined; run[i].fill(0); return; } const now = foot[i].map(at), q = last[i]; now.forEach((p, t) => { if (q && p[1] < 0.012 && q[t][1] < 0.012) run[i][t] += Math.hypot(p[0] - q[t][0], p[2] - q[t][2]); }); last[i] = now; worst = Math.max(worst, ...run[i]); }); return worst; };
}
/** Everything within `r` metres of a point, east-west and north-south. The list is sorted into squares once: looking through 97,000 plants each time took half the test. */
function nearby<T extends { x: number; z: number }>(all: T[], r: number) {
  const squares = new Map<string, T[]>(), key = (i: number, j: number) => `${i},${j}`; for (const g of all) { const k = key(Math.floor(g.x / r), Math.floor(g.z / r)); if (!squares.has(k)) squares.set(k, []); squares.get(k)!.push(g); }
  return (x: number, z: number) => { const out: T[] = [], a = Math.floor(x / r), b = Math.floor(z / r); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const g of squares.get(key(i, j)) ?? []) if (Math.abs(g.x - x) < r && Math.abs(g.z - z) < r) out.push(g); return out; };
}
/** At the water on purpose: how deep it goes, and that it stays on the ground, is checked in valleyHabits.test.ts. */
const off = (m: Herd['members'][number]) => !!m.doing.trip || !!m.walker.base;
/** A joint or tip: east, south, height, whether it is on the neck or head, and its name. */
type Spot = [number, number, number, boolean, string?];
const FACE = /^(neck|throat|head|jaw|lid|eye)/, busy = (m: Herd['members'][number]) => !!m.doing.now || !!m.doing.game || !!m.doing.rest || (['neck', 'turn', 'bow', 'drop', 'paw', 'arms', 'roll'] as const).some((k) => Math.abs(m.walker.act[k] ?? 0) > 0.03); // the small quiet movements don't count: those have to clear everything, like plain walking
/** Two that play together, or did in the last ten seconds, are nose to nose: valleyHabits.test.ts watches those. */
const games = new WeakMap<object, number>(), friends = (a: Herd['members'][number], b: Herd['members'][number], time: number) => { if (a.kind !== b.kind || !HABITS[a.kind].some((h) => h.pair)) return false; if (a.doing.game || b.doing.game) games.set(a, time); return time - (games.get(a) ?? -99) < 10; };
/** In an act a head may go down among the ferns, which is what grazing is, and a tail or a long neck may pass over them or over reeds. */
const clears = (busy: boolean, g: { kind: string; top: number }, up: number, face: boolean) => busy && ((face && g.kind === 'fern') || ((g.kind === 'fern' || g.kind === 'horsetail') && up > g.top));
/** Walk the herd and give the tightest clearances seen, in metres, measured from every joint and tip of each animal, not its middle. */
export function walkabout(count: number, seconds: number, places: Place[] = bend.PLACES) {
  const herd = new Herd(count, (kind, seed) => (isNew(kind) ? walkerOf(kind, seed) : kind === 'baryonyx' ? new Walker(joints as Joint[], seed) : new Walker4(joints4 as Joint[], seed)), places);
  const worst = { water: Infinity, plant: Infinity, animal: Infinity, uneven: 0, reach: 0, stray: 0, slide: 0, walked: Infinity, where: {} as Record<string, string> }, green = nearby(plants(), 13), far = herd.members.map(() => 0), creep = herd.members.map(soles);
  herd.green = plants(); const less = (k: 'water' | 'plant' | 'animal', v: number, text: string) => { if (v < worst[k]) { worst[k] = v; worst.where[k] = text; } };
  for (let n = 0; n < seconds * 60; n++) {
    const was = herd.members.map((m) => [m.walker.x, m.walker.z]); herd.step(1 / 60);
    herd.members.forEach((m, i) => { far[i] += Math.hypot(m.walker.x - was[i][0], m.walker.z - was[i][1]); worst.reach = Math.max(worst.reach, (m.walker as Walker).over); const s = creep[i](); if (s > worst.slide) { worst.slide = s; worst.where.slide = `${m.kind} ${i} ${m.mood} at ${n / 60 | 0} s`; } });
    if (n % 30) continue;
    const seen = herd.members.map((m) => {
      const w = m.walker as Walker, js = isNew(m.kind) ? NEW[m.kind].joints : ((m.kind === 'baryonyx' ? joints : joints4) as Joint[]), tips = isNew(m.kind) ? NEW[m.kind].tips : TIPS[m.kind].map((t) => ['head', t] as [string, V]);
      const pts = js.map((_, k) => w.toWorld(w.wp[k])), face = js.map((j) => FACE.test(j.name)); for (const [n, t] of tips) { const head = js.findIndex((j) => j.name === n), p = js[head].pos, d = rot(w.wq[head], [t[0] - p[0], t[1] - p[1], t[2] - p[2]]); pts.push(w.toWorld([w.wp[head][0] + d[0], w.wp[head][1] + d[1], w.wp[head][2] + d[2]])); face.push(FACE.test(n)); }
      return pts.map((p, k): Spot => [p[0], p[2], p[1] + w.base + w.air, face[k]]);
    });
    seen.forEach((pts, i) => {
      const m = herd.members[i], name = `${m.kind} ${i} ${m.doing.now?.habit.name ?? ''}`, near = green(m.walker.x, m.walker.z), act = busy(m) || off(m), wet = spot(m.walker.x, m.walker.z), bank = wet.soft < 0.5 || wet.d < 22; worst.stray = Math.max(worst.stray, off(m) || m.doing.duel ? 0 : astray(m)); // nothing reaches 7 m from its hips
      for (const p of pts) {
        const low = p[2] < 0.3; if (!off(m) && (bank || low)) { const s = spot(p[0], p[1]); less('water', s.soft > 0.5 ? s.d : -1, name); if (low) worst.uneven = Math.max(worst.uneven, Math.abs(height(p[0], p[1], s))); }
        for (const g of near) { const dx = g.x - p[0], dz = g.z - p[1]; if (Math.abs(dx) < 6 && Math.abs(dz) < 6 && !clears(act, { kind: g.kind, top: 1.5 * g.size }, p[2], p[3])) less('plant', Math.hypot(dx, dz) - REACH[g.kind] * g.size, `${name} and ${g.kind} at ${g.x.toFixed(0)}, ${g.z.toFixed(0)}`); }
      }
      for (let k = i + 1; k < seen.length; k++) if (Math.hypot(m.walker.x - herd.members[k].walker.x, m.walker.z - herd.members[k].walker.z) < 14 && !(m.doing.duel && herd.members[k].doing.duel) /* horn to horn on purpose: valleyLifeScenes.test.ts watches those */) { const high = busy(m) || busy(herd.members[k]) ? 1 : 0; for (const a of pts) for (const b of seen[k]) less('animal', Math.hypot(a[0] - b[0], a[1] - b[1], high * (a[2] - b[2])), `${name} and ${herd.members[k].kind} ${k} ${herd.members[k].doing.now?.habit.name ?? ''}`); }
    });
  }
  herd.members.forEach((m, i) => { if (m.route >= 0) worst.walked = Math.min(worst.walked, far[i]); });
  return worst;
}

/** Everyone beyond the bend. Finished animals walk for real and are measured from every joint and from snout and tail tip. Grey stand-ins are one stiff body of their full length and width: harder to fit than an animal that bends. Swimmers are checked for depth (`shoal`: one under 3 m long, which may come nearer the bed), flyers for clear air (`low`: one under 2 m across, which hunts low over the lagoon). */
export function standabout(places: (Place & { y?: number })[], seconds: number) {
  const herd = new Herd(places.length, (kind, seed) => (isNew(kind) ? walkerOf(kind, seed) : kind === 'tanystropheus' ? stander(seed, height) : OTHERS[kind]?.make(seed) ?? new Glider()), places), green = nearby([...plants().map((p) => ({ kind: p.kind as string, x: p.x, z: p.z, r: REACH[p.kind] * p.size, top: 1.5 * p.size })), ...stones().map((p) => ({ kind: 'rock', x: p.x, z: p.z, r: p.size, top: p.size })), ...NESTS.map(([x, z, r]) => ({ kind: 'nest', x, z, r: r * 1.75, top: 1 }))], 20), worst = { water: Infinity, plant: Infinity, animal: Infinity, uneven: 0, stray: 0, bed: Infinity, shoal: Infinity, air: Infinity, low: Infinity, slide: 0, reach: 0, where: {} as Record<string, string> }, far = herd.members.map(() => 0), creep = herd.members.map((m) => (isNew(m.kind) ? soles(m) : () => 0));
  herd.green = plants(); const less = (k: 'water' | 'plant' | 'animal' | 'bed' | 'shoal' | 'air' | 'low', v: number, text: string) => { if (v < worst[k]) { worst[k] = v; worst.where[k] = text; } };
  const body = (m: Herd['members'][number]): Spot[] => {
    if (isNew(m.kind) || OTHERS[m.kind]) { const w = m.walker as unknown as Walker4, k = isNew(m.kind) ? NEW[m.kind] : { joints: w.joints, tips: OTHERS[m.kind].tips }, at = (q: V, n: string): Spot => { const p = w.toWorld(q); return [p[0], p[2], p[1] + w.base + w.air, FACE.test(n), n]; }; return [...k.joints.map((j, i) => at(w.wp[i], j.name)), ...k.tips.map(([n, t]) => { const i = w.names[n], p = k.joints[i].pos, d = rot(w.wq[i], [t[0] - p[0], t[1] - p[1], t[2] - p[2]]); return at([w.wp[i][0] + d[0], w.wp[i][1] + d[1], w.wp[i][2] + d[2]], n); })]; }
    if (m.walker instanceof Stander) return m.walker.wp.map((p): Spot => { const q = m.walker.toWorld(p); return [q[0], q[2], q[1], false]; });
    const s = STANDINS[m.kind], pts: Spot[] = [], reach = s.front; for (let f = -s.back; f <= reach + 0.01; f += (s.front + s.back) / 12) for (const w of [-1, 0, 1]) { const p = m.walker.toWorld([f, 0, w * s.wide * (Math.abs(f) < s.front * 0.5 ? 1 : 0.5)]); pts.push([p[0], p[2], 1, false]); } return pts; };
  for (let n = 0; n < seconds * 60; n++) {
    const was = herd.members.map((m) => [m.walker.x, m.walker.z]); herd.step(1 / 60); herd.members.forEach((m, i) => { far[i] += Math.hypot(m.walker.x - was[i][0], m.walker.z - was[i][1]); const s = creep[i](); if (s > worst.slide) { worst.slide = s; worst.where.slide = `${m.kind} ${i} ${m.mood} at ${n / 60 | 0} s`; } if (isNew(m.kind) || m.kind === 'archelon') worst.reach = Math.max(worst.reach, (m.walker as unknown as Walker4).over); }); if (n % 60) continue;
    const seen = herd.members.map(body);
    seen.forEach((pts, i) => {
      const m = herd.members[i], name = `${m.kind} ${i} ${m.doing.now?.habit.name ?? ''}`, s = STANDINS[m.kind]; if (m.y <= 0 || ROUTES[m.route]) worst.stray = Math.max(worst.stray, m.walker instanceof Flyer || off(m) || m.doing.duel ? 0 : astray(m));
      const near = m.y ? [] : green(m.walker.x, m.walker.z), act = busy(m) || off(m);
      for (const [x, z, up, face, part] of pts) { const p = spot(x, z), y = height(x, z, p), air = m.walker.air ?? 0; if (m.y < 0) less(s.front + s.back < 3 ? 'shoal' : 'bed', m.y + Math.min(0, air) - s.tall / 2 - y, name); else if (m.y > 0) { if (m.route >= 0) less(s.wide < 1 ? 'low' : 'air', m.y + (m.doing.now?.habit.over || air < -m.y * 0.5 ? 0 : air) - Math.max(y, WATER), name); } else { if (!(m.walker instanceof Stander)) /* on the bank with its neck over the water: valleyStand.test.ts */ if (!off(m)) { less('water', p.d, name); if (up < 0.3 && Math.abs(y) > worst.uneven) { worst.uneven = Math.abs(y); worst.where.uneven = `${name} ${part}`; } } for (const g of near) if (!clears(act, g, up, face)) less('plant', Math.hypot(g.x - x, g.z - z) - g.r, `${name} ${part} and ${g.kind} at ${g.x.toFixed(0)}, ${g.z.toFixed(0)}`); } }
      for (let k = i + 1; k < seen.length; k++) if (Math.abs(m.y - herd.members[k].y) < 6 && Math.hypot(m.walker.x - herd.members[k].walker.x, m.walker.z - herd.members[k].walker.z) < 40 && !friends(m, herd.members[k], herd.time)) { const high = busy(m) || busy(herd.members[k]) ? 1 : 0; for (const a of pts) for (const b of seen[k]) less('animal', Math.hypot(a[0] - b[0], a[1] - b[1], high * (a[2] - b[2])), `${name} and ${herd.members[k].kind} ${k} ${herd.members[k].doing.now?.habit.name ?? ''}`); }
    });
  }
  return { ...worst, walked: Math.min(...herd.members.map((m, i) => (m.route >= 0 ? far[i] : Infinity))) };
}
