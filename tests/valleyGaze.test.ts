import { expect, it } from 'vitest';
import { Gaze } from '../src/valley/gaze';

it('a click finds the animal under the pointer when the browser is zoomed and offsetX is wrong', () => {
  const on: Record<string, (e: unknown) => void> = {}, el = { tabIndex: 0, style: {}, clientWidth: 1000, clientHeight: 600, addEventListener: (n: string, f: (e: unknown) => void) => { on[n] = f; }, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 600 }) };
  const animal = { kind: 'triceratops', walker: { x: 12, z: -10, h: 0 } }, g = new Gaze(el as unknown as HTMLElement, () => [animal as never]);
  g.camera.aspect = 1000 / 600; g.camera.updateProjectionMatrix(); g.set({}); g.step(0);
  const p = g.camera.position.clone().set(12, 1.4, -10).project(g.camera), x = (p.x + 1) * 500, y = (1 - p.y) * 300, e = { clientX: x, clientY: y, offsetX: x / 2, offsetY: y / 2, pointerId: 1 };
  on.pointerdown(e); on.pointerup(e); expect(g.target).toBe(animal);
}, 30000); // laying out 16,000 plants takes a second, more when every test runs at once
