// node dump.mjs rigged.glb out.json case [fps]   play a movement case and write every joint's world transform, for the bend test and slide measurements
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [, , glb, out, name, fps = '30'] = process.argv, b = readFileSync(glb), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
const sk = j.skins[0].joints, par = new Map(); j.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => par.set(c, i)));
const joints = []; sk.forEach((n, i) => { const p = par.has(n) ? sk.indexOf(par.get(n)) : -1, t = j.nodes[n].translation; joints.push({ name: j.nodes[n].name, parent: p, pos: p < 0 ? t : t.map((v, k) => v + joints[p].pos[k]) }); });
const { CASES, make, after } = await import(pathToFileURL(resolve('cases.mjs')).href); // run from the animal's own folder
const [T, f] = CASES[name], w = make(joints, name), dt = 1 / +fps, fr = [];
for (let i = 0; i <= T * fps; i++) { const t = i * dt; w.step(dt, f(t)); after(w, name, t, i); fr.push({ t, x: w.x, z: w.z, h: w.h, v: w.speed, ph: w.phase, over: w.over, plant: w.feet.map((k) => (k.swing ? 0 : 1)), u: w.feet.map((k) => k.u), toe: w.feet.map((k) => k.toe), q: w.wq.map((q) => [...q]), p: w.wp.map((p) => [...p]), s: w.s.map((s) => [...s]) }); }
writeFileSync(out, JSON.stringify({ names: joints.map((k) => k.name), rest: joints.map((k) => k.pos), fps: +fps, frames: fr }));
