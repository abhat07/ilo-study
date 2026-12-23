// Test page for the valley (art/valley/scene/index.html): the scene the app opens, with everyone in it, and tools for pictures and timing. Not part of the app: nothing in src/ imports it.
// ?bend: only the bend's ten animals, for the approved pictures and speed readings. ?herd=N: the first N. ?still: as with "reduce motion".
import { save } from './animals';
import { homesFor, numbered } from './herd';
import * as bend from './river';
import { openValley, type Valley } from './scene';
import { plants, STOPS } from './world';

const $ = (id: string) => document.getElementById(id)!, ask = new URLSearchParams(location.search), who = numbered(ask.has('bend') ? bend.PLACES : undefined);
let v: Valley, closer = new AbortController();
const start = async () => { closer = new AbortController(); v = await openValley(document.body, who.slice(0, +(ask.get('herd') ?? (ask.has('bend') ? 10 : who.length))), { signal: closer.signal, still: ask.has('still'), onTarget: (t) => { $('back').hidden = !t; } }); };
const ready = start(); ready.catch((e: unknown) => { $('stats').textContent = `Could not open the valley: ${String(e)}`; });
const press = (night: boolean) => { v?.sky.go(night ? 1 : 0); for (const b of $('light').querySelectorAll('button')) b.setAttribute('aria-pressed', String((b.textContent === 'Moonlight') === night)); };
const button = (box: string, name: string, act: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = act; $(box).append(b); };
for (const n of ['Day', 'Moonlight']) button('light', n, () => press(n === 'Moonlight')); press(false);
STOPS.forEach((s, i) => button('places', s.name, () => v.gaze.go(i))); $('back').onclick = () => v.gaze.look();
setInterval(() => { if (v) $('stats').textContent = `${v.fps} frames a second`; }, 500);

interface Shot { x?: number; z?: number; far?: number; animal?: number; turn?: number; close?: number; w?: number; h?: number; t?: number; night?: boolean; weather?: number; aurora?: boolean; meteors?: boolean; ratio?: number }
const valley = {
  ready, save, plants, homesFor, get v() { return v; }, get animals() { return v.animals; }, get opening() { return v.opening; }, close: () => closer.abort(), start,
  /** The herd restarts and runs `t` seconds first, so the same call always gives the same picture. */
  async shot(o: Shot) {
    await ready; v.run(false); await v.show(v.homes); for (let i = 0; i < (o.t ?? 4) * 60; i++) v.herd.step(1 / 60);
    v.size(o.w ?? 1440, o.h ?? 900, 1, false); v.gaze.set(o.animal !== undefined ? { target: v.animals[o.animal], turn: o.turn, close: o.close } : o); v.sky.season(!!o.aurora, !!o.meteors); v.sky.set(o.night ? 1 : 0); v.sky.forecast(o.weather ?? 0, true); v.advance(0); v.paint(0); v.paint(0);
    const c = document.createElement('canvas'), d = v.renderer.domElement; c.width = d.width; c.height = d.height; c.getContext('2d')!.drawImage(d, 0, 0); v.size(); v.run(); return c;
  },
  /** Several shots on one sheet, two across. */
  async sheet(shots: Shot[], path: string) { const w = 960, h = 600, c = document.createElement('canvas'); c.width = w * 2; c.height = h * Math.ceil(shots.length / 2); for (const [i, o] of shots.entries()) c.getContext('2d')!.drawImage(await valley.shot({ w, h, ...o }), (i % 2) * w, Math.floor(i / 2) * h); await save(c, path); },
  /** Pictures for a clip, 12 a second, 25 to a sheet. `cue(second)` is called before each one and may move the camera or change the light. */
  async film(seconds: number, cue: (at: number) => void, path: string) {
    await ready; v.run(false); await v.show(v.homes); for (let i = 0; i < 240; i++) v.herd.step(1 / 60); const w = 720, h = 450, c = document.createElement('canvas'), g = c.getContext('2d')!; v.size(w, h, 2, false); v.gaze.set({}); v.sky.set(0);
    for (let n = 0; n < seconds * 12; n++) { const k = n % 25; if (!k) { c.width = w * 5; c.height = h * 5; } cue(n / 12); for (let i = 0; i < 5; i++) v.advance(1 / 60); v.river.time.value += 5 / 60; v.paint(0); g.drawImage(v.renderer.domElement, (k % 5) * w, Math.floor(k / 5) * h, w, h); if (k === 24 || n + 1 >= seconds * 12) await save(c, `${path}-${String(Math.floor(n / 25)).padStart(2, '0')}.jpg`); }
    v.size(); v.run();
  },
  /** At 2880 x 1800. `cost`: milliseconds a frame when the graphics chip is kept busy (waiting after every frame lets it slow its clock, and the numbers wander). `gap`: real time between frames on screen, what the eye sees. */
  async perf(count: number, o: Shot = {}, seconds = 6) {
    await ready; v.run(false); const { renderer } = v; if (v.animals.length !== count) await v.show(who.slice(0, count)); v.size(1440, 900, o.ratio ?? 2, false); v.gaze.set(o.animal !== undefined ? { target: v.animals[o.animal], close: o.close } : o); v.sky.season(!!o.aurora, !!o.meteors); v.sky.set(o.night ? 1 : 0); v.sky.forecast(o.weather ?? 0, true);
    const gl = renderer.getContext(), px = new Uint8Array(4), cost: number[] = [], cpu: number[] = [], gaps: number[] = [], draw = () => { const t = performance.now(); v.advance(1 / 60); v.paint(1 / 60); cpu.push(performance.now() - t); }, wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), end = performance.now() + seconds * 500;
    for (let i = 0; i < 10; i++) draw(); wait(); while (performance.now() < end) { const t = performance.now(); for (let i = 0; i < 12; i++) draw(); wait(); cost.push((performance.now() - t) / 12); await new Promise((r) => setTimeout(r)); }
    await new Promise<void>((done) => { setTimeout(done, seconds * 500 + 1500); let was = 0, n = 0; const stop = performance.now() + seconds * 500; renderer.setAnimationLoop((now) => { draw(); if (n++ > 10) gaps.push(now - was); was = now; if (performance.now() > stop) done(); }); }); renderer.setAnimationLoop(null);
    const made = `${renderer.domElement.width}x${renderer.domElement.height}`, i = renderer.info.render, out = { triangles: i.triangles, calls: i.calls, size: made }, mean = (a: number[]) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), p95 = (a: number[]) => +([...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)] ?? NaN).toFixed(1);
    v.size(); v.run(); return { count, seen: v.animals.filter((a) => a.body.root.visible).length, cost: mean(cost), cost95: p95(cost), gap: gaps.length > 60 ? mean(gaps) : 'page not on screen', gap95: gaps.length > 60 ? p95(gaps) : null, cpu: mean(cpu), ...out };
  },
};
Object.assign(window, { valley });
