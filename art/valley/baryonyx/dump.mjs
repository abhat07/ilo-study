// node dump.mjs rigged.glb out.json case [fps]   play a movement case and write every joint's world transform, for the bend test and slide measurements
import { readFileSync, writeFileSync } from 'node:fs';
import { Walker, GAIT } from '../../../src/valley/walk.ts';
const [, , glb, out, name, fps = '30'] = process.argv, b = readFileSync(glb), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
const sk = j.skins[0].joints, par = new Map(); j.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => par.set(c, i)));
const joints = []; sk.forEach((n, i) => { const p = par.has(n) ? sk.indexOf(par.get(n)) : -1, t = j.nodes[n].translation; joints.push({ name: j.nodes[n].name, parent: p, pos: p < 0 ? t : t.map((v, k) => v + joints[p].pos[k]) }); });
export const CASES = {
  walk: [9, () => ({ speed: 1.3, turn: 0 })], slow: [9, () => ({ speed: 0.6, turn: 0 })],
  turn: [12, (t) => ({ speed: 1.1, turn: t < 6 ? 0.35 : -0.35 })], spot: [9, () => ({ speed: 0, turn: 0.4 })],
  bend: [6.5, (t) => ({ speed: 1.5, turn: 0, lookYaw: Math.sin(t * 2.6) * 1.25, lookPitch: Math.sin(t * 1.9) * 0.5, jaw: t % 2 < 1 ? 0.3 : -0.03 })], // past anything the walk does
  blink: [0.4, () => ({ speed: 0, turn: 0 })],
  stop: [14, (t) => ({ speed: t < 5 ? 1.3 : t < 9.5 ? 0 : 1.3, turn: 0 })], idle: [12, () => ({ speed: 0, turn: 0 })],
};
const [T, f] = CASES[name], hard = name === 'bend', w = new Walker(joints, 1, hard ? { ...GAIT, speed: 1.5, stride: 2.36, crouch: 0.06, track: 0.1, yaw: GAIT.yaw * 1.3, roll: GAIT.roll * 1.5 } : GAIT), dt = 1 / +fps, fr = [];
for (let i = 0; i <= T * fps; i++) { const t = i * dt; w.step(dt, f(t)); if (name === 'blink') { w.blink = 0.26 * (1 - (i % 13) / 24); w.pose({ speed: 0, turn: 0 }); } if (hard) { const a = Math.sin(t * 2.1) * 0.075; for (let k = 1; k < 11; k++) { const n = w.names['tail' + k], q = w.q[n], c = Math.cos(a), s = Math.sin(a); w.q[n] = [q[0] * c + q[2] * s, q[1] * c + q[3] * s, q[2] * c - q[0] * s, q[3] * c - q[1] * s]; } w.fk(); } fr.push({ t, x: w.x, z: w.z, h: w.h, v: w.speed, ph: w.phase, over: w.over, plant: w.feet.map((k) => (k.swing ? 0 : 1)), u: w.feet.map((k) => k.u), toe: w.feet.map((k) => k.toe), q: w.wq.map((q) => [...q]), p: w.wp.map((p) => [...p]), s: w.s.map((s) => [...s]) }); }
writeFileSync(out, JSON.stringify({ names: joints.map((k) => k.name), rest: joints.map((k) => k.pos), fps: +fps, frames: fr }));
