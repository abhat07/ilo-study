/**
 * Lesson scenes as data. A scene names a family (a set of 3D parts already checked by eye) and, for each stage, which of the
 * family's states to move to. It never holds positions, sizes or cameras, and never repeats the step's words: a stage only
 * says which clause of the step it ends at, so a scene can't add or change a fact in the text.
 */
import { CATALOGUE, type FamilyId } from './catalogue';

export type Value = number | string;
export interface Stage {
  /** the last clause (0-based) this stage shows */
  to: number;
  /** states to move to, one after another */
  set?: Record<string, Value>;
  /** labels to show */
  show?: string[];
}
export interface Scene {
  f: FamilyId;
  /** where things are before the first stage */
  start?: Record<string, Value>;
  /** label wording that replaces the family's own, e.g. p1: "UvrA". Must be words from the lesson. */
  names?: Record<string, string>;
  stages: Stage[];
}

/** The step's text cut where a reader would pause. Joined together the clauses are exactly the text. */
export function clauses(text: string): string[] {
  const out: string[] = [];
  for (const sentence of text.match(/[\s\S]+?(?:[.!?](?=\s+[A-Z0-9“"(])\s+|$)/g) ?? [text]) {
    const parts = sentence.split(/(?<=[,;:]\s)(?=(?:and|but|so|because|which|while|whereas|where|then|when|leaving|releasing|restoring|although|as)\b)/);
    for (const p of parts) if (out.length && (p.trim().length < 18 || (parts.indexOf(p) > 0 && out[out.length - 1].trim().length < 18))) out[out.length - 1] += p; else out.push(p);
  }
  return out;
}

const numbersIn = (s: string) => s.match(/\d+(?:\.\d+)?/g) ?? [];

/** What is wrong with a scene for this step, or null. Everything a computer writes goes through this before it is saved or drawn. */
export function sceneProblem(scene: unknown, text: string): string | null {
  const s = scene as Scene, cat = CATALOGUE[s?.f];
  if (!cat) return 'unknown family';
  if (!Array.isArray(s.stages) || !s.stages.length || s.stages.length > 5) return 'needs 1 to 5 stages';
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
  const n = clauses(text).length;
  let last = -1;
  for (const g of s.stages) {
    if (!Number.isInteger(g.to) || g.to <= last || g.to >= n) return 'stages must end at later clauses';
    last = g.to;
    const bad = badSet(g.set);
    if (bad) return bad;
    if (g.show?.some((id) => !cat.labels[id])) return 'unknown label';
    if ((g.show?.length ?? 0) > 4) return 'too many labels';
  }
  if (last !== n - 1) return 'the last stage must end at the last clause';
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

const MOVE = 1.5, STEP = 1.05;
export const stageLength = (g: Stage) => Math.max(2, 0.4 + (Object.keys(g.set ?? {}).length - 1) * STEP + MOVE);
const smooth = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

/** Every part's state `t` seconds into stage `n`. Changes happen in the order written, overlapping slightly. */
export function stateAt(scene: Scene, n: number, t: number): Record<string, number> {
  const start = Object.fromEntries(Object.entries(CATALOGUE[scene.f].keys).map(([k, x]) => [k, x.from ?? (Array.isArray(x.is) ? x.is[0] : 0)]));
  const st = numbers(scene.f, { ...start, ...scene.start });
  for (let i = 0; i <= n; i++) {
    Object.entries(scene.stages[i].set ?? {}).forEach(([k, v], j) => {
      const x = i < n ? 1 : smooth((t - 0.3 - j * STEP) / MOVE);
      for (const [q, to] of Object.entries(numbers(scene.f, { [k]: v }))) st[q] += (to - st[q]) * x;
    });
  }
  return st;
}
