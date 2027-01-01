import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { setBackend } from '../src/ai/client';
import { newCard } from '../src/engine/scheduler';
import { lectureRepeats, REPEAT_REASON } from '../src/learn/repeats';
import { lectureMinutes, nextLessonStep, readToOf, sectionState } from '../src/learn/progress';
import { mergeSection, mergeSnapshots } from '../src/sync/merge';
import type { Item, LearnSection } from '../src/types';

const T0 = 1_800_000_000_000;
const q = (id: string, sectionId: string, pointIndex: number, p: Partial<Item> = {}): Item => ({
  id, sectionId, pointIndex, kind: 'point', lectureId: 'L', moduleId: 'M', iloIds: ['O'], type: 'short', level: 2, transfer: false, prompt: id, options: [], correctIndex: 0, distractorWhy: [],
  answer: 'a', acceptedAnswers: [], steps: [], explanation: '', rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
  source: { chunkId: '', fileName: 'x', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' },
  cacheKey: 'learn|' + id, model: 'm', createdAt: T0, status: 'active', card: newCard(new Date(T0)), seenCount: 0, ...p,
});
const sec = (id: string, texts: string[], itemIds: string[], p: Partial<LearnSection> = {}): LearnSection => ({
  id, moduleId: 'M', lectureId: 'L', iloId: id, order: 0, title: id, intro: '', points: texts.map((text) => ({ text, quote: '', chunkId: 'c' })),
  visual: { kind: 'none', title: '', columns: [], items: [] }, chunkIds: [], itemIds, updatedAt: T0, v: 3, ...p,
});
const map = (xs: Item[]) => new Map(xs.map((i) => [i.id, i]));

/** Answers the two checks: which numbers repeat, and what the second check says about each. */
type Check = { n: number; missing: string; covered_by: number[] };
const judge = (steps: Check[], questions: Check[] = []) => setBackend(async (call: any) => {
  const list = call.purpose === 'step repeats' ? steps : questions;
  return (call.schema.properties.repeats ? { repeats: list.map(({ n, covered_by }) => ({ n, covered_by })) } : { checks: list }) as any;
});
const hidden = (r: { sections: LearnSection[] }) => r.sections.map((s) => s.points.map((p) => !!p.repeatOf));

describe('hiding repeats', () => {
  afterEach(() => setBackend(undefined as any));
  // steps 1 2 | 3 4 5
  const A = () => sec('A', ['ligase needs phosphate', 'phosphatase removes it'], ['a0', 'a1']);
  const B = (p: Partial<LearnSection> = {}) => sec('B', ['ligase needs phosphate again', 'phosphatase again', 'kinase adds it'], ['b0', 'b1', 'b2'], { order: 1, ...p });
  const items = (over: Partial<Record<string, Partial<Item>>> = {}) => map([['a0', 'A', 0], ['a1', 'A', 1], ['b0', 'B', 0], ['b1', 'B', 1], ['b2', 'B', 2]].map(([id, s, k]) => q(id as string, s as string, k as number, over[id as string])));

  it('hides a confirmed repeat without moving, rewording or deleting any step', async () => {
    judge([{ n: 3, missing: '', covered_by: [1] }]);
    const r = await lectureRepeats([A(), B()], items(), String);
    expect(hidden(r)).toEqual([[false, false], [true, false, false]]);
    expect(r.sections[1].points.map((p) => p.text)).toEqual(B().points.map((p) => p.text));
  });

  it('keeps a step when the second check finds anything missing, or it is covered only by a later or hidden step', async () => {
    judge([{ n: 3, missing: 'one phosphate is enough', covered_by: [1] }, { n: 4, missing: '', covered_by: [3] }, { n: 5, missing: '', covered_by: [] }]);
    expect(hidden(await lectureRepeats([A(), B()], items(), String))).toEqual([[false, false], [false, false, false]]);
  });

  it('keeps a question that needs two earlier ones to cover it, and a step that needs three', async () => {
    judge([{ n: 5, missing: '', covered_by: [1, 2, 3] }], [{ n: 5, missing: '', covered_by: [1, 2] }]);
    const r = await lectureRepeats([A(), B()], items(), String);
    expect(hidden(r)[1]).toEqual([false, false, false]);
    expect(r.items).toEqual([]);
  });

  it('keeps a step with a number or name no earlier step gives, whatever the checks say', async () => {
    judge([{ n: 3, missing: '', covered_by: [1] }]);
    const b = B();
    b.points[0].text = 'ligase needs phosphate, and Tn10 has 31-bp repeats';
    expect(hidden(await lectureRepeats([A(), b], items(), String))[1]).toEqual([false, false, false]);
  });

  it('never hides what you have read or answered, or a stressed step whose cover is not stressed', async () => {
    const all = [3, 4, 5].map((n) => ({ n, missing: '', covered_by: [1] }));
    judge(all, all);
    const b = B({ readTo: 1 });
    b.points[2].stressed = true;
    const r = await lectureRepeats([A(), b], items({ b1: { seenCount: 1 } }), String);
    expect(hidden(r)[1]).toEqual([false, false, false]);
    expect(r.items.map((i) => i.id)).not.toContain('b1');
  });

  it('never empties a section, and every step you are taught keeps a question', async () => {
    const all = [3, 4, 5].map((n) => ({ n, missing: '', covered_by: [1] }));
    judge(all, all);
    const r = await lectureRepeats([A(), B()], items(), String);
    expect(hidden(r)[1]).toEqual([false, true, true]);
    expect(r.items.map((i) => i.id).sort()).toEqual(['b1', 'b2']); // b0 belongs to the step still shown
  });

  it('keeps data, new-scenario, end-of-section and differently-formatted questions', async () => {
    const all = [3, 4, 5].map((n) => ({ n, missing: '', covered_by: [1] }));
    judge([], all);
    const extra = map([...items({ b0: { transfer: true }, b1: { type: 'mcq' }, b2: { pointIndex: -1, kind: 'link' } }).values()]);
    expect((await lectureRepeats([A(), B()], extra, String)).items).toEqual([]);
  });

  it('a new check starts clean: a question hidden before comes back unless it is still a repeat', async () => {
    judge([]);
    const r = await lectureRepeats([A(), B()], items({ b0: { status: 'retired', flagReason: REPEAT_REASON } }), String);
    expect(r.items).toMatchObject([{ id: 'b0', status: 'active', flagReason: undefined }]);
  });
});

describe('lessons with hidden steps', () => {
  const hide = (s: LearnSection, ...ks: number[]) => ({ ...s, points: s.points.map((p, k) => (ks.includes(k) ? { ...p, repeatOf: 'st_A_0' } : p)) });
  const next = (s: LearnSection, items = map([])) => nextLessonStep({ section: s, items, latest: new Map(), askedThisSitting: [], reviewPool: [] });

  it('skips them first, in the middle and last, and the section still finishes', () => {
    const s = hide(sec('B', ['0', '1', '2', '3'], []), 0, 2, 3);
    expect(readToOf(s)).toBe(0); // not started just because its first step is hidden
    expect(next(s)).toEqual({ kind: 'read', index: 1 });
    expect(next({ ...s, readTo: 2 })).toBeNull();
    expect(sectionState({ ...s, readTo: 2 }, map([]), new Map()).done).toBe(true);
  });

  it('still asks a question that was kept on a hidden step', () => {
    const s = { ...hide(sec('B', ['0', '1', '2'], ['b1']), 1), readTo: 1 };
    expect(next(s, map([q('b1', 'B', 1, { type: 'mcq' })]))).toMatchObject({ kind: 'item', item: { id: 'b1' } });
  });

  it('takes them out of the time estimate', () => {
    const s = sec('B', Array(12).fill('word '.repeat(40)), []);
    const mins = (x: LearnSection) => lectureMinutes({ id: 'L', iloIds: ['B'] } as any, [x], map([]), new Map()).total;
    expect(mins(hide(s, 1, 2, 3, 4, 5, 6))).toBeLessThan(mins(s));
  });
});

describe('syncing hidden repeats', () => {
  const plain = sec('B', ['0', '1', '2'], []);
  const checked = { ...plain, repeats: { at: T0 + 5, sig: 's' }, points: plain.points.map((p, k) => (k ? { ...p, repeatOf: 'st_A_0' } : p)) };
  const flags = (s: LearnSection) => s.points.map((p) => !!p.repeatOf);

  it('survives reading on another device, and a step read there stays shown', () => {
    const reading = { ...plain, readTo: 2, updatedAt: T0 + 99 };
    for (const m of [mergeSection(reading, checked), mergeSection(checked, reading)]) {
      expect(m.readTo).toBe(2);
      expect(flags(m)).toEqual([false, false, true]);
      expect(flags(mergeSection(m, checked))).toEqual([false, false, true]); // and settles there
    }
  });

  it('is dropped when the lesson itself was rewritten', () => {
    expect(flags(mergeSection(checked, { ...sec('B', ['new', '1', '2'], []), updatedAt: T0 + 99 }))).toEqual([false, false, false]);
  });

  it('a question answered while it was being hidden stays in your reviews', () => {
    const snap = (items: Item[], attempts: any[] = []) => ({ app: 'ilo-study', v: 1, at: T0, stores: { items, attempts } }) as any;
    const a = { id: 't', itemId: 'b1', moduleId: 'M', iloIds: ['O'], sessionId: 's', at: T0, confidence: 3, response: 'r', score: 1, level: 2, durationMs: 1, mark: {} };
    const m = mergeSnapshots(snap([q('b1', 'B', 1, { status: 'retired', flagReason: REPEAT_REASON, editedAt: T0 + 9 })]), snap([q('b1', 'B', 1, { seenCount: 1 })], [a]));
    expect(m.stores.items[0]).toMatchObject({ status: 'active', seenCount: 1 });
  });
});
