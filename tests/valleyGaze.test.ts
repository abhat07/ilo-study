import { expect, it } from 'vitest';
import { Gaze } from '../src/valley/gaze';

it('a click finds the animal under the pointer when the browser is zoomed and offsetX is wrong', () => {
  const on: Record<string, (e: unknown) => void> = {}, listen = (n: string, f: (e: unknown) => void) => { on[n] = f; }, el = { ownerDocument: { addEventListener: listen, querySelector: () => null }, tabIndex: 0, style: {}, clientWidth: 1000, clientHeight: 600, addEventListener: listen, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 }) };
  const animal = { kind: 'triceratops', walker: { x: 12, z: -10, h: 0 } }, far = { kind: 'baryonyx', walker: { x: 300, z: 60, h: 0 } }, g = new Gaze(el as unknown as HTMLElement, () => [far as never, animal as never]);
  g.camera.aspect = 1000 / 600; g.camera.updateProjectionMatrix(); g.set({}); g.step(0);
  const p = g.camera.position.clone().set(12, 1.4, -10).project(g.camera), x = (p.x + 1) * 500, y = (1 - p.y) * 300, e = { clientX: x, clientY: y, offsetX: x / 2, offsetY: y / 2, pointerId: 1 };
  on.pointerdown(e); on.pointerup(e); expect(g.target).toBe(animal);
  g.look(); on.keydown({ key: 'Enter', target: { closest: (q: string) => (q.includes('button') ? {} : null) }, preventDefault() {} }); expect(g.target).toBeUndefined(); // the button's own press
  on.keydown({ key: 'Enter', target: { closest: () => null }, preventDefault() {} }); expect(g.target).toBe(animal); // the nearest, not the first in the list
}, 30000); // laying out 16,000 plants takes a second, more when every test runs at once

it('the five approved animals keep the camera distances they were approved with', () => {
  const el = { ownerDocument: { addEventListener() {} }, style: {}, addEventListener() {} }, g = new Gaze(el as unknown as HTMLElement, () => []); g.camera.aspect = 1.6;
  const room = (kind: string) => (g as unknown as { room: (s: unknown) => number[] }).room({ kind }).map((v) => +v.toFixed(2));
  expect(Object.fromEntries(['baryonyx', 'triceratops', 'stegosaurus', 'diplodocus', 'parasaurolophus'].map((k) => [k, room(k)]))).toEqual({ baryonyx: [7.5, 17], triceratops: [7.5, 17], stegosaurus: [6.3, 11.9], diplodocus: [17, 34], parasaurolophus: [7.83, 14.79] });
});
