/**
 * Lesson scenes as data. A scene names a family (a set of 3D parts already checked by eye) and, for each stage, which of the
 * family's states to move to. It never holds positions, sizes or cameras, and its only words are labels and short captions.
 */
import { CATALOGUE, type FamilyId } from './catalogue';

export type Value = number | string;
export interface Stage {
  /** states to move to, one after another */
  set?: Record<string, Value>;
  /** labels to show */
  show?: string[];
  /** a few words under the picture while this happens: "wrong base cut off" */
  say?: string;
}
/** Scenes chosen under today's rules carry this. The Mac looks again at any that don't: they were made to loop, in parts. */
export const RULES = 3;
export interface Scene {
  r?: number;
  f: FamilyId;
  /** where things are before the first stage */
  start?: Record<string, Value>;
  /** label wording that replaces the family's own, e.g. p1: "UvrA". Must be words from the lesson. */
  names?: Record<string, string>;
  stages: Stage[];
  /** turns slowly by itself: a model of what the step is about, not a diagram of what happens */
  spin?: true;
}

/** The step's sentences, each shown on its own line. */
export const sentences = (text: string) => text.match(/[\s\S]+?(?:[.!?](?=\s+[A-Z0-9“"(])\s+|$)/g) ?? [text];

const numbersIn = (s: string) => s.match(/\d+(?:\.\d+)?/g) ?? [];

/** What is wrong with a scene for this step, or null. Everything a computer writes goes through this before it is saved or drawn. */
export function sceneProblem(scene: unknown, text: string): string | null {
  const s = scene as Scene, cat = CATALOGUE[s?.f];
  if (!cat) return 'unknown family';
  if (!Array.isArray(s.stages) || !s.stages.length || s.stages.length > 6) return 'needs 1 to 6 stages';
  const badSet = (set: Record<string, Value> | undefined) => {
    for (const [k, v] of Object.entries(set ?? {})) {
      const key = cat.keys[k];
      if (!key) return `unknown state ${k}`;
      if (Array.isArray(key.is) ? !key.is.includes(String(v)) : typeof v !== 'number' || !(v >= 0 && v <= key.is)) return `${k} can't be ${v}`;
    }
    return null;
  };
  const start = badSet(s.start);
  if (start) return start;
  for (const g of s.stages) {
    const bad = badSet(g.set);
    if (bad) return bad;
    if (g.show?.some((id) => !cat.labels[id])) return 'unknown label';
    if ((g.show?.length ?? 0) > 4) return 'too many labels';
    if (g.say && (g.say.length > 64 || numbersIn(g.say).some((x) => !text.includes(x)))) return 'a caption is too long or has a number the step lacks';
  }
  for (const [k, name] of Object.entries(s.names ?? {})) {
    if (!cat.labels[k]) return `unknown name ${k}`;
    if (typeof name !== 'string' || !name.trim() || name.length > 34) return 'name too long';
    // “gene 1” and “gene 2” are only names; anything bigger has to come from the step
    if (numbersIn(name).some((x) => !/^[1-4]$/.test(x) && !text.includes(x))) return `a number in “${name}” isn't in the step`;
  }
  return null;
}

/** States as plain numbers: a choice such as lesion "dimer" becomes lesion.dimer = 1 and the others 0. */
export function numbers(f: FamilyId, set: Record<string, Value>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(set)) {
    const is = CATALOGUE[f].keys[k].is;
    if (Array.isArray(is)) for (const o of is) out[`${k}.${o}`] = o === String(v) ? 1 : 0; else out[k] = Number(v);
  }
  return out;
}

/**
 * The scene as it is shown. A graph has everything on it from the start, and moves only if something already there changes.
 * Results, trees and charts of fixed amounts are pictures: they stay still on their last state.
 */
export function tidy(scene: Scene): Scene {
  const start: Record<string, Value> = { ...scene.start };
  let stages = scene.stages.map((g) => ({ ...g, set: { ...g.set } as Record<string, Value> }));
  if (scene.f === 'chart') start.grow = 1;
  const given = scene.f === 'chart' ? () => true : scene.f === 'lab' ? (k: string) => ['kind', 'sizes', 'run', 'spots', 'grown', 'dots'].includes(k) : () => false;
  for (const g of stages) for (const [k, x] of Object.entries(g.set)) if (given(k) && (k === 'grow' || !start[k])) { start[k] ??= x; delete g.set[k]; }
  const now: Record<string, Value> = { ...start };
  for (const g of stages) for (const [k, x] of Object.entries(g.set)) { const key = CATALOGUE[scene.f].keys[k]; if ((now[k] ?? key.from ?? (Array.isArray(key.is) ? key.is[0] : 0)) === x) delete g.set[k]; else now[k] = x; }
  if (CATALOGUE[scene.f].still || !stages.some((g) => Object.keys(g.set).length)) {
    const last = stages[stages.length - 1], seen = [...new Set([...(last.show ?? []), ...stages.flatMap((g) => g.show ?? [])])];
    return { ...scene, start: now, stages: [{ set: {}, show: scene.f === 'chart' ? seen : last.show?.length ? last.show : seen.slice(0, 3), say: stages.length === 1 ? last.say : undefined }] };
  }
  return { ...scene, start, stages };
}
export const moves = (s: Scene) => s.stages.some((g) => Object.keys(g.set ?? {}).length > 0);

/** Each change finishes before the next begins, then there is a moment to read the caption. Bases are added one at a time. */
const MOVE = 1.5, PAUSE = 1, LEAD = 0.2;
const secs = (k: string, x: Value, from: number, to: number) => (k === 'added' ? Math.max(1, Math.abs(to - from)) * 1.3 : x === 'off' || x === 'none' ? 0.6 : MOVE);
const smooth = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
function timing(scene: Scene) {
  let added = Number(scene.start?.added ?? 0);
  return scene.stages.map((g) => { let at = LEAD; const turns = Object.entries(g.set ?? {}).map(([k, x]) => { const len = secs(k, x, added, Number(x)); if (k === 'added') added = Number(x); const turn = { k, x, at, len }; at += len; return turn; }); return { turns, len: at + PAUSE }; });
}
export const stageLengths = (scene: Scene) => timing(scene).map((g) => g.len);

/** Every part's state `t` seconds into stage `n`. Changes happen in the order written. */
export function stateAt(scene: Scene, n: number, t: number): Record<string, number> {
  const start = Object.fromEntries(Object.entries(CATALOGUE[scene.f].keys).map(([k, x]) => [k, x.from ?? (Array.isArray(x.is) ? x.is[0] : 0)]));
  const st = numbers(scene.f, { ...start, ...scene.start });
  timing(scene).slice(0, n + 1).forEach(({ turns }, i) => {
    for (const { k, x, at, len } of turns) {
      const p = i < n ? 1 : k === 'added' ? Math.min(1, Math.max(0, (t - at) / len)) : smooth((t - at) / len);
      for (const [q, to] of Object.entries(numbers(scene.f, { [k]: x }))) st[q] += (to - st[q]) * p;
    }
  });
  return st;
}
