// Test page for the valley (art/valley/scene/index.html): the scene the app opens, with everyone in it, and tools for pictures and timing. Not part of the app: nothing in src/ imports it.
// ?bend: only the bend's ten animals, for the approved pictures and speed readings. ?herd=N: the first N. ?still: as with "reduce motion".
import { save } from './animals';
import { HABITS } from './habits';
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
/** What an animal is doing, in words. */
const doing = (m: Valley['animals'][number]) => { const d = m.doing, h = d.watching(v.herd.time); return h && !d.busy ? (h.still ? 'holds still and watches' : 'watches') : d.hurry > v.herd.time && m.walker.speed > 0.4 ? 'hurries on' : d.rest ? (d.rest.asleep ? 'sleeps' : 'rests') : d.now?.habit.name ?? (d.game ? 'plays' : d.trip ? 'goes to the water' : m.walker.speed > 0.05 ? (m.y ? 'swims or flies' : 'walks') : '-'); };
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
  /** Asks one animal for an act by name (its own if left out) and takes `count` pictures of it, `every` seconds apart from `from` seconds in, on one sheet. `only`: the kinds that live there meanwhile, so that it loads quickly. `far`, `turn`: the camera; `place` keeps it on a fixed spot instead. */
  async act(kind: string, name: string | undefined, path: string, o: { count?: number; every?: number; from?: number; across?: number; w?: number; h?: number; close?: number; turn?: number; only?: string[]; nth?: number; place?: { x: number; z: number; far: number } } = {}) {
    await ready; v.run(false); await v.show(homesFor((k) => ((o.only ?? [kind]).includes(k) ? 99 : 0))); const a = v.animals.filter((m) => m.kind === kind)[o.nth ?? 0], every = o.every ?? 0.5, count = o.count ?? 12, across = o.across ?? 4, w = o.w ?? 480, h = o.h ?? 300;
    v.gaze.set(o.place ?? { target: a, turn: o.turn, close: o.close }); while (v.herd.time < 16) v.herd.step(1 / 60); v.herd.watched = a; const want = name ?? HABITS[kind][0].name; let t = 0; const on = () => (want === 'visit' ? !!a.doing.trip : a.doing.now?.habit.name === want), tick = () => { if (!on() && want !== 'visit') { v.herd.perform(a, want); } v.herd.step(1 / 60); t += 1 / 60; };
    if (a.route >= 0) for (let i = 0; i < 9000 && (Math.abs(Math.sin(a.walker.h)) > 0.45 || a.doing.now); i++) v.herd.step(1 / 60); // side on
    if (want === 'visit') a.doing.tripped = -99; while (!on() && t < 400) tick(); if (!on()) return `${kind} never did "${want}"`; const waited = t; for (let i = 0; i < (o.from ?? 0) * 60; i++) v.herd.step(1 / 60);
    const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = w * across; c.height = h * Math.ceil(count / across); v.size(w, h, 2, false);
    for (let i = 0; i < count; i++) { if (i) for (let k = 0; k < Math.round(every * 60); k++) v.advance(1 / 60); v.gaze.set(o.place ?? { target: a, turn: o.turn, close: o.close }); v.advance(1e-4); v.river.time.value += every; v.paint(0); g.drawImage(v.renderer.domElement, (i % across) * w, Math.floor(i / across) * h, w, h); }
    await save(c, path); v.size(); return `${kind}: "${want}" after ${waited.toFixed(0)} s, at ${a.walker.x.toFixed(0)}, ${a.walker.z.toFixed(0)}`;
  },
  /** What one animal does all day: `count` pictures over `minutes`, each with its name for what it is doing, on one sheet. Everyone who lives there is out unless `only` says otherwise. */
  async day(kind: string, path: string, o: { minutes?: number; count?: number; across?: number; w?: number; h?: number; close?: number; turn?: number; only?: string[]; nth?: number; from?: number; night?: boolean; place?: { x: number; z: number; far: number } } = {}) {
    await ready; v.run(false); await v.show(homesFor((k) => ((o.only ?? [kind]).includes(k) ? 99 : 0))); const a = v.animals.filter((m) => m.kind === kind)[o.nth ?? 0], watch = v.herd.watch; v.herd.watch = () => {}; /* as if nobody followed it */ const count = o.count ?? 24, across = o.across ?? 6, w = o.w ?? 400, h = o.h ?? 260, gap = ((o.minutes ?? 6.3) * 60) / count;
    v.sky.set(o.night ? 1 : 0); v.herd.night = o.night ? 1 : 0; while (v.herd.time < (o.from ?? 20)) v.herd.step(1 / 60); const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = w * across; c.height = h * Math.ceil(count / across); v.size(w, h, 2, false); g.font = '13px system-ui';
    for (let i = 0; i < count; i++) { for (let k = 0; k < gap * 60; k++) v.herd.step(1 / 60); v.gaze.set(o.place ?? { target: a, turn: o.turn, close: o.close }); v.advance(1e-4); v.river.time.value += gap; v.paint(0); const x = (i % across) * w, y = Math.floor(i / across) * h; g.drawImage(v.renderer.domElement, x, y, w, h); g.fillStyle = '#000a'; g.fillRect(x, y + h - 20, w, 20); g.fillStyle = '#fff'; g.fillText(`${v.herd.time.toFixed(1)} s  ${doing(a)}`, x + 6, y + h - 6); }
    await save(c, path); v.herd.watch = watch; v.sky.set(0); v.size();
  },
  /** One of the scenes in scenes.ts, from its start: a picture every `every` seconds. `who`: which of its cast to look at; or a fixed `place`. */
  async scene(name: string, path: string, o: { count?: number; every?: number; across?: number; w?: number; h?: number; close?: number; turn?: number; who?: number; night?: boolean; from?: number; after?: number; only?: string[]; /** looks at the middle of the first two from this far */ mid?: number; place?: { x: number; z: number; far: number } } = {}) {
    await ready; v.run(false); await v.show(homesFor((k) => (!o.only || o.only.includes(k) ? 99 : 0))); const watch = v.herd.watch, d = v.herd.drama, count = o.count ?? 24, across = o.across ?? 6, w = o.w ?? 400, h = o.h ?? 260; v.herd.watch = () => {}; v.sky.set(o.night ? 1 : 0); v.herd.night = o.night ? 1 : 0;
    while (v.herd.time < (o.from ?? 16)) { d.off = true; v.herd.step(1 / 60); } d.off = false; d.want = name; while (!d.now && v.herd.time < 1500) v.herd.step(1 / 60); const cast = d.now!.cast, a = cast[o.who ?? 0] as Valley['animals'][number]; for (let k = 0; k < (o.after ?? 0) * 60; k++) v.herd.step(1 / 60);
    const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = w * across; c.height = h * Math.ceil(count / across); v.size(w, h, 2, false); g.font = '13px system-ui'; const began = d.now?.began ?? 0;
    for (let i = 0; i < count; i++) { for (let k = 0; k < (o.every ?? 4) * 60; k++) v.herd.step(1 / 60); v.gaze.set(o.mid ? { x: (cast[0].walker.x + cast[1].walker.x) / 2, z: (cast[0].walker.z + cast[1].walker.z) / 2, far: o.mid } : o.place ?? { target: a, turn: o.turn, close: o.close }); v.advance(1e-4); v.paint(0); const x = (i % across) * w, y = Math.floor(i / across) * h; g.drawImage(v.renderer.domElement, x, y, w, h); g.fillStyle = '#000a'; g.fillRect(x, y + h - 20, w, 20); g.fillStyle = '#fff'; g.fillText(`${(v.herd.time - began).toFixed(0)} s  ${doing(a)}${cast[1] ? ` / ${doing(cast[1] as Valley['animals'][number])}` : ''}`, x + 6, y + h - 6); }
    await save(c, path); v.herd.watch = watch; v.sky.set(0); v.size(); return { began, log: d.log };
  },
  /** At 2880 x 1800. `cost`: milliseconds a frame when the graphics chip is kept busy (waiting after every frame lets it slow its clock, and the numbers wander); `mirror` and `shadow`: the same for the frames that draw the water's mirror and those that draw the shadows. `gap`: real time between frames on screen, what the eye sees. */
  async perf(count: number, o: Shot = {}, seconds = 6) {
    await ready; v.run(false); const { renderer } = v; if (v.animals.length !== count) await v.show(who.slice(0, count)); v.size(1440, 900, o.ratio ?? 2, false); v.gaze.set(o.animal !== undefined ? { target: v.animals[o.animal], close: o.close } : o); v.sky.season(!!o.aurora, !!o.meteors); v.sky.set(o.night ? 1 : 0); v.sky.forecast(o.weather ?? 0, true);
    const gl = renderer.getContext(), px = new Uint8Array(4), cost: number[] = [], cpu: number[] = [], gaps: number[] = [], draw = (turn?: boolean) => { const t = performance.now(); v.advance(1 / 60); v.paint(1 / 60, turn); cpu.push(performance.now() - t); }, wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), end = performance.now() + seconds * 500;
    for (let i = 0; i < 10; i++) draw(); wait(); while (performance.now() < end) { const t = performance.now(); for (let i = 0; i < 12; i++) draw(); wait(); cost.push((performance.now() - t) / 12); await new Promise((r) => setTimeout(r)); }
    const apart = [true, false].map((turn) => { const a: number[] = [], stop = performance.now() + seconds * 170; while (performance.now() < stop) { const t = performance.now(); for (let i = 0; i < 12; i++) draw(turn); wait(); a.push((performance.now() - t) / 12); } return a.sort((x, y) => x - y)[a.length >> 1]; }); // the two sorts of frame by themselves
    await new Promise<void>((done) => { setTimeout(done, seconds * 500 + 1500); let was = 0, n = 0; const stop = performance.now() + seconds * 500; renderer.setAnimationLoop((now) => { draw(); if (n++ > 10) gaps.push(now - was); was = now; if (performance.now() > stop) done(); }); }); renderer.setAnimationLoop(null);
    const made = `${renderer.domElement.width}x${renderer.domElement.height}`, i = renderer.info.render, out = { triangles: i.triangles, calls: i.calls, size: made }, mean = (a: number[]) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), p95 = (a: number[]) => +([...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)] ?? NaN).toFixed(1);
    v.size(); v.run(); return { count, seen: v.animals.filter((a) => a.body.root.visible).length, cost: mean(cost), cost95: p95(cost), mirror: +apart[0].toFixed(1), shadow: +apart[1].toFixed(1), gap: gaps.length > 60 ? mean(gaps) : 'page not on screen', gap95: gaps.length > 60 ? p95(gaps) : null, cpu: mean(cpu), ...out };
  },
};
Object.assign(window, { valley });
