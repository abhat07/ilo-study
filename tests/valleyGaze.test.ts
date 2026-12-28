import { expect, it } from 'vitest';
import { berth, Gaze, ROOM } from '../src/valley/gaze';
import { shapes } from '../src/valley/flora';
import { height, limits, plants, STOPS, WATER } from '../src/valley/world';

it('a click finds the animal under the pointer when the browser is zoomed and offsetX is wrong', () => {
  const on: Record<string, (e: unknown) => void> = {}, listen = (n: string, f: (e: unknown) => void) => { on[n] = f; }, el = { ownerDocument: { addEventListener: listen, querySelector: () => null }, tabIndex: 0, style: {}, clientWidth: 1000, clientHeight: 600, addEventListener: listen, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 }) };
  const animal = { kind: 'triceratops', walker: { x: 12, z: -10, h: 0, base: 0, air: 0 } }, far = { kind: 'baryonyx', walker: { x: 300, z: 60, h: 0, base: 0, air: 0 } }, g = new Gaze(el as unknown as HTMLElement, () => [far as never, animal as never]);
  g.camera.aspect = 1000 / 600; g.camera.updateProjectionMatrix(); g.set({}); g.step(0);
  const p = g.camera.position.clone().set(12, 1.4, -10).project(g.camera), x = (p.x + 1) * 500, y = (1 - p.y) * 300, e = { clientX: x, clientY: y, offsetX: x / 2, offsetY: y / 2, pointerId: 1 };
  on.pointerdown(e); on.pointerup(e); expect(g.target).toBe(animal);
  g.look(); on.keydown({ key: 'Enter', target: { closest: (q: string) => (q.includes('button') ? {} : null) }, preventDefault() {} }); expect(g.target).toBeUndefined(); // the button's own press
  on.keydown({ key: 'Enter', target: { closest: () => null }, preventDefault() {} }); expect(g.target).toBe(animal); // the nearest, not the first in the list
}, 600_000); // laying out 16,000 plants takes a second, more when every test runs at once

it('the five approved animals keep the camera distances they were approved with', () => {
  const el = { ownerDocument: { addEventListener() {} }, style: {}, addEventListener() {} }, g = new Gaze(el as unknown as HTMLElement, () => []); g.camera.aspect = 1.6;
  const room = (kind: string) => (g as unknown as { room: (s: unknown) => number[] }).room({ kind }).map((v) => +v.toFixed(2));
  expect(Object.fromEntries(['baryonyx', 'triceratops', 'stegosaurus', 'diplodocus', 'parasaurolophus'].map((k) => [k, room(k)]))).toEqual({ baryonyx: [7.5, 17], triceratops: [7.5, 17], stegosaurus: [6.3, 11.9], diplodocus: [17, 34], parasaurolophus: [7.83, 14.79] });
});

it('a close look at a small swimmer keeps the camera above the water', () => {
  const el = { ownerDocument: { addEventListener() {} }, style: {}, addEventListener() {} }, s = { kind: 'ichthyosaurus', y: -0.87, walker: { x: 628, z: -8, h: 0, speed: 1.4, base: 0, air: 0 } }, g = new Gaze(el as unknown as HTMLElement, () => [s as never]);
  g.camera.aspect = 1.6; for (const close of [3, 4.5, 9]) { g.set({ target: s as never, turn: 0, close }); g.step(0); expect(g.camera.position.y).toBeGreaterThan(WATER + 0.3); }
});

it('the camera comes in to a small animal with a long neck too', () => {
  const el = { ownerDocument: { addEventListener() {} }, style: {}, addEventListener() {} }, reach = (kind: string, x: number, z: number) => { const s = { kind, y: -0.72, walker: { x, z, h: 0, speed: 1, base: 0, air: 0 } }, g = new Gaze(el as unknown as HTMLElement, () => [s as never]); g.camera.aspect = 1.6; g.look(s as never); return (g as unknown as { reach: number }).reach; };
  expect(reach('plesiosaurus', 710, -27)).toBeLessThan(6); expect(reach('elasmosaurus', 640, -35)).toBeGreaterThan(7.5);
});

it('on open land the view goes to where the animals are, inside the limits, and stays where it was when nobody lives there', () => {
  const el = { ownerDocument: { addEventListener() {} }, style: {}, addEventListener() {} }, at = (kind: string, x: number, z: number) => ({ kind, walker: { x, z, h: 0, base: 0, air: 0 } }), view = (who: unknown[], stop: number) => { const g = new Gaze(el as unknown as HTMLElement, () => who as never); g.camera.aspect = 1.6; return g.liveliest(STOPS[stop]); };
  const herd = [0, 6, 12].map((d) => at('gallimimus', 370 + d, 136 + d / 3)), v = view([at('parasaurolophus', 300, 43), ...herd], 2), l = limits(v.x);
  expect(v.x).toBeGreaterThan(360); expect(v.z).toBeLessThanOrEqual(l.z1); expect(v.z).toBeGreaterThanOrEqual(l.z0); expect(v.far).toBeLessThanOrEqual(l.far);
  const turtle = at('archelon', 700, 60), sea = { ...at('elasmosaurus', 640, -35), y: -1.07 }; expect(Math.abs(view([sea, turtle], 3).x - 700)).toBeLessThan(20); // one on the sand before one under water
  expect(view([], 2)).toMatchObject({ x: STOPS[2].x, far: STOPS[2].far }); expect(view([at('triceratops', -10, 15)], 1)).toBe(STOPS[1]);
});

it('the bend opens on its animals even when none is in the usual view, and the forest on the nearest among the trees when its clearing is empty', () => {
  const el = { ownerDocument: { addEventListener() {} }, style: {}, addEventListener() {} }, view = (kind: string, x: number, z: number, stop: number) => { const g = new Gaze(el as unknown as HTMLElement, () => [{ kind, walker: { x, z, h: 0, base: 0, air: 0 } }] as never); g.camera.aspect = 1.6; return g.liveliest(STOPS[stop]); };
  const v = view('triceratops', -58, 30, 1); expect(Math.abs(v.x + 58)).toBeLessThan(20); expect(Math.abs(v.z - 30)).toBeLessThan(20);
  expect(view('gallimimus', 370, 130, 1)).toMatchObject({ x: STOPS[1].x, z: STOPS[1].z }); // too far off to count as at the bend
  expect(view('stegosaurus', -245, -78, 0)).toBe(STOPS[0]);
  for (const [x, z, follows] of [[-245, -78, true], [-305, -62, false], [300, 60, false]] as const) { const m = { kind: 'stegosaurus', walker: { x, z, h: 0, base: 0, air: 0, speed: 0.5 } }, g = page([m]).g; g.go(0); expect(g.target, `${x}`).toBe(follows ? m : undefined); }
});

/** A page that only passes events on, and a camera on it. */
function page(who: unknown[] = []) {
  const on: Record<string, (e: unknown) => void> = {}, listen = (n: string, f: (e: unknown) => void) => { on[n] = f; }, doc = { addEventListener: listen, querySelector: () => null, pointerLockElement: undefined as unknown, exitPointerLock() { doc.pointerLockElement = undefined; on.pointerlockchange?.({}); } }, shown: Record<string, boolean> = {};
  const el = { ownerDocument: doc, style: {}, clientWidth: 1000, clientHeight: 600, addEventListener: listen, setPointerCapture() {}, parentElement: { classList: { toggle: (n: string, v: boolean) => { shown[n] = v; } } }, requestPointerLock() { doc.pointerLockElement = el; on.pointerlockchange?.({}); }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 }) }, g = new Gaze(el as unknown as HTMLElement, () => who as never); g.camera.aspect = 1000 / 600; g.camera.updateProjectionMatrix();
  const key = (key: string, more = {}) => { const e = { key, code: key, target: {}, preventDefault() {}, ...more }; on.keydown(e); return () => on.keyup(e); }, run = (s: number) => { for (let i = 0; i < s * 60; i++) g.step(1 / 60); };
  return { on, shown, doc, el, g, key, run, at: () => g.camera.position.clone(), click: (x: number, y: number) => { const e = { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse' }; on.pointerdown(e); on.pointerup(e); }, mouse: (movementX: number, movementY: number, clientX = 500, clientY = 300) => on.pointermove({ movementX, movementY, clientX, clientY, pointerType: 'mouse' }) };
}

it('the view turns without end: a pointer held at the edge of the picture keeps it going, all the way round, at the coast too', () => {
  for (const stop of [0, 3]) { const { g, on, mouse, run } = page(); g.set(STOPS[stop]); g.step(0); const { face, dip } = g; mouse(0, 0, 999); run(9); expect(face - g.face).toBeGreaterThan(Math.PI * 4); mouse(0, 0, 1); run(9); expect(g.face).toBeCloseTo(face, 0); expect(g.dip).toBe(dip); mouse(0, 0); const f = g.face; run(1); expect(g.face).toBe(f); mouse(0, 0, 999); on.pointerleave({}); run(1); expect(g.face).toBe(f); }
});
it('a click takes the pointer, then moving the mouse looks round from where the camera stands; a click on an animal gives it back', () => {
  const s = { kind: 'triceratops', walker: { x: 12, z: -10, h: 0, speed: 0, base: 0, air: 0 } }, { g, shown, doc, el, click, mouse, run, at } = page([s]); g.set({}); g.step(0); const was = at();
  mouse(100, 0); expect(g.face).toBeCloseTo(-0.18); /* no click needed */ g.set({}); g.step(0); click(20, 20); expect(doc.pointerLockElement).toBe(el);
  mouse(200, 0); expect(g.face).toBeLessThan(-0.2); const { dip } = g; mouse(0, 100); expect(g.dip).toBeGreaterThan(dip); mouse(0, -300); mouse(0, -300); mouse(0, -300); expect(g.dip).toBeLessThan(0); run(1); expect(at().distanceTo(was)).toBeLessThan(0.01);
  click(20, 20); expect(doc.pointerLockElement).toBeUndefined(); const { face } = g; mouse(100, 0); expect(g.face).toBe(face); /* the pointer is wanted for something else */ click(20, 20); expect(doc.pointerLockElement).toBe(el); // again to stop, again to go on
  g.set({ x: 12, z: -10, far: 60 }); g.step(0); expect(shown['on-animal']).toBe(true); s.walker.x = 40; g.step(0); expect(shown['on-animal']).toBe(false); s.walker.x = 12; g.step(0); /* the dot keeps up with an animal that walks off */ click(1, 1); expect(g.target).toBe(s); expect(doc.pointerLockElement).toBeUndefined(); // it follows what is in the middle, not where the hidden pointer is
}, 600_000);

it('W, A, S and D move the way the view faces, E and Q up and down, Shift is faster, and a place button faces north again', () => {
  const { g, doc, el, key, mouse, run, at } = page(), went = (k: string, turn = 0, more = {}) => { g.set({ x: 12, z: 10, far: 60, turn }); g.step(0); const from = at(), up = key(k, more); run(1); up(); run(1); const to = at(); run(1); expect(at().distanceTo(to)).toBeLessThan(0.01); expect(g.face).toBe(turn); return to.sub(from); };
  for (const [k, x, z] of [['w', 0, -1], ['W', 0, -1], ['ArrowUp', 0, -1], ['s', 0, 1], ['ArrowDown', 0, 1], ['a', -1, 0], ['d', 1, 0]] as const) { const d = went(k); expect(d.x * x + d.z * z).toBeGreaterThan(8); expect(Math.abs(d.x * z) + Math.abs(d.z * x)).toBeLessThan(0.01); }
  expect(went('w', -Math.PI / 2).x).toBeGreaterThan(8); expect(went('d', -Math.PI / 2).z).toBeGreaterThan(8); // facing east
  expect(went('e').y).toBeGreaterThan(3); expect(went('q').y).toBeLessThan(-3); expect(went('W', 0, { shiftKey: true }).z).toBeLessThan(went('w').z * 1.8);
  g.set({ x: 12, z: 10, far: 60 }); g.step(0); const from = at(), a = key('w'), b = key('d'); run(1); a(); b(); run(1); expect(Math.abs(at().distanceTo(from) + went('w').z)).toBeLessThan(1); // no faster cornerwise
  for (const [k, way] of [['ArrowRight', -1], ['ArrowLeft', 1]] as const) { g.set({}); const up = key(k); run(1); up(); run(1); expect(g.face * way).toBeGreaterThan(0.8); }
  g.set({}); key('ArrowLeft')(); run(1); expect(g.face).toBeGreaterThan(0.05); g.set({}); g.step(0); const tap = at(); key('w')(); run(1); expect(at().z).toBeLessThan(tap.z - 0.3); // taps shorter than a frame
  g.set({}); g.step(0); const still = at(); key('w'); key('Meta', { metaKey: true }); const { z } = g.eye; run(1); expect(g.eye.z).toBe(z); expect(still.z - z).toBeLessThan(3); // no key-up comes for W
  g.set({ turn: 5 }); g.step(0); key('ArrowLeft')(); g.go(3); expect(Math.abs(g.face)).toBeLessThan(Math.PI + 0.1); run(9); expect(g.face).toBeCloseTo(0); expect(at().x).toBeGreaterThan(500);
  g.go(0); mouse(50, 0); run(9); expect(at().x).toBeLessThan(-250); expect(g.face).toBeCloseTo(0); g.go(3); run(9); // moving the mouse off the place button doesn't stop the glide
  g.set({}); g.step(0); key('w')(); expect(doc.pointerLockElement).toBe(el); g.go(3); run(9); const to = at(); g.set(STOPS[3]); g.step(0); expect(to.distanceTo(at())).toBeLessThan(0.5); // the glide ends exactly on the place's own picture
  g.set({}); g.step(10, 1 / 60); const then = at(); key('w'); g.step(10, 1 / 60); expect(then.distanceTo(at())).toBeLessThan(3); // with "reduce motion" too
}, 600_000);

it('every place opens on its approved picture, and wherever it goes the camera stays above the ground and inside the valley', () => {
  const { g, key, at } = page();
  for (const s of STOPS) { g.set(s); g.step(0); const l = limits(s.x, s.z), k = Math.min(1, Math.max(0, (s.far - 24) / 68)), t = (l.low + (l.high - l.low) * k * k * (3 - 2 * k)) * Math.PI / 180, c = at(); expect(c.x).toBeCloseTo(s.x); expect(c.y).toBeCloseTo(Math.sin(t) * s.far); expect(c.z).toBeCloseTo(s.z + Math.cos(t) * s.far); const d = g.aim.clone().sub(c); expect(c.y + (d.y / d.z) * (s.z - c.z)).toBeCloseTo(0.8); }
  for (const [x, z] of [[580, -20], [12, 10], [-370, -40], [700, 40]]) for (let turn = 0; turn < 6; turn += 0.8) { g.set({ x, z, far: 24, turn }); const down = key('q'), on = key('w', { shiftKey: true }); for (let i = 0; i < 400; i++) { g.step(1 / 30); const c = g.camera.position; if (i > 5) expect(c.y).toBeGreaterThan(Math.max(height(c.x, c.z), WATER) + 0.5); expect(c.x >= ROOM.x[0] && c.x <= ROOM.x[1] && c.z >= ROOM.z[0] && c.z <= ROOM.z[1]).toBe(true); } down(); on(); }
}, 600_000);

it('a close look can be turned right round and raised, stays there, and W walks on from it without a jump', () => {
  const s = { kind: 'triceratops', walker: { x: 12, z: 10, h: 0, speed: 0, base: 0, air: 0 } }, { g, key, run, at } = page([s]);
  g.set({ target: s as never }); g.step(0); expect(g.camera.position.z).toBeGreaterThan(10); const up = key('ArrowRight'); for (let i = 0; i < 500 && g.face > -Math.PI; i++) g.step(1 / 60); up();
  run(1); (g as unknown as { checked: number }).checked = 0; run(5); expect(at().z).toBeLessThan(8); const low = at().y; g.turnBy(0, 0.5); g.step(0); expect(at().y).toBeGreaterThan(low + 2);
  const was = at(), way = g.aim.clone().sub(was).normalize(); key('w')(); expect(g.target).toBeUndefined(); g.step(1 / 60); expect(at().distanceTo(was)).toBeLessThan(1); expect(g.aim.clone().sub(at()).normalize().dot(way)).toBeGreaterThan(0.999);
}, 600_000);

it('over the beach the camera looks out as it always did, and the farther out to sea it goes the higher and the steeper it may look down', () => {
  expect(limits(625, 26)).toMatchObject({ far: 96, low: 11, high: 14.5 }); let was = limits(700, 26); for (let z = 25; z >= -170; z--) { const l = limits(700, z); expect(l.high).toBeGreaterThanOrEqual(was.high); expect(l.high - was.high).toBeLessThan(0.4); expect(l.far - was.far).toBeLessThan(1); was = l; }
  expect(was).toMatchObject({ far: 130, low: 21, high: 27 }); // and close up too: the Coast button may open near an animal on the beach
});

it('flying through the forest no tree gives way, and the camera goes round trunks, never through one or stuck on one', () => {
  const { g, key } = page(), trunks = plants().filter((p) => ['conifer', 'treefern', 'snag'].includes(p.kind) && p.x < -40 && p.x > -420 && p.z > -200 && p.z < 60);
  const fly = (x: number, y: number, z: number, turn: number, fast: boolean, s: number) => { g.set({ x: 0, z: 0, far: 50, turn }); g.eye.set(x, y, z); (g as unknown as { at: typeof g.eye }).at.copy(g.eye); g.step(0); const up = key('w', { shiftKey: fast }), from = g.camera.position.clone(); for (let i = 0; i < s * 60; i++) { g.step(1 / 60); const c = g.camera.position; expect(g.giving).toBe(0); expect(Math.min(...trunks.map((p) => Math.hypot(p.x - c.x, p.z - c.z) - berth(p, c.y)))).toBeGreaterThan(-0.12); } up(); g.step(10); return g.camera.position.clone().sub(from); };
  for (let turn = 0; turn < 6; turn += Math.PI / 2) for (const fast of [false, true]) fly(-303, 4, -20, turn, fast, 2);
  for (const p of trunks.filter((t) => t.kind === 'conifer' && Math.abs(t.x + 250) < 60 && Math.abs(t.z + 60) < 40).filter((_, i) => i % 12 === 0)) for (const off of [0, 0.3]) for (const fast of [false, true]) expect(-fly(p.x + off, p.y + 3, p.z + 9, 0, fast, 3).z).toBeGreaterThan(10); // straight at it and a little to one side
}, 600_000);

it('following an animal, trees in between give way slowly, and come back slowly where they were when it is left', () => {
  const s = { kind: 'stegosaurus', walker: { x: -303, z: -54, h: 0, speed: 0, base: 0, air: 0 } }, { g, key } = page([s]); g.set({ x: -303, z: -30, far: 40 }); g.step(1 / 60); expect(g.giving).toBe(0); g.look(s as never); let was = 0; 
  for (let i = 0; i < 180; i++) { g.step(1 / 60); expect(g.giving - was).toBeLessThan(0.02); expect(g.camera.position.y).toBeGreaterThan(0); was = g.giving; } expect(was).toBeCloseTo(1);
  const line = g.sight.clone(); key('w'); for (let i = 0; i < 60; i++) { g.step(1 / 60); expect(was - g.giving).toBeLessThan(0.02); was = g.giving; expect(g.giving).toBeGreaterThan(0); expect(g.sight.equals(line)).toBe(true); } for (let i = 0; i < 60; i++) g.step(1 / 60); expect(g.giving).toBe(0);
}, 600_000);

it('the camera keeps clear of every conifer trunk, flared foot included', () => {
  for (const [name, kinds] of [['monkey', 3], ['spire', 3], ['young', 1]] as const) for (let k = 0; k < kinds; k++) for (const far of [false, true]) {
    const { pos } = shapes[name](far, 11 + k * 7).wood; // below 1.5 m there is only trunk, no dead branches
    for (let i = 0; i < pos.length; i += 3) if (pos[i + 1] < 1.5) expect(Math.hypot(pos[i], pos[i + 2])).toBeLessThan(berth({ kind: 'conifer', x: 0, y: 0, z: 0, size: 1, turn: 0, look: 0 }, pos[i + 1]) - 0.2);
  }
});
