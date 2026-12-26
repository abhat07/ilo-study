import { expect, it } from 'vitest';
import { Gaze } from '../src/valley/gaze';
import { limits, STOPS, WATER } from '../src/valley/world';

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
  expect(view([], 2)).toMatchObject({ x: STOPS[2].x, far: STOPS[2].far }); expect(view([at('triceratops', -30, 15)], 1)).toBe(STOPS[1]);
});
