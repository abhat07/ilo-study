import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { RefusedError, setBackend } from '../src/ai/client';
import { __resetDbForTests, db } from '../src/db';
import { newCard } from '../src/engine/scheduler';
import { foldNext, lectureFolds, pickNext, settleFolds } from '../src/learn/fold';
import { hideRepeats, signature } from '../src/learn/repeats';
import { lessonSections } from '../src/learn/progress';
import { mergeSection, mergeSnapshots } from '../src/sync/merge';
import type { Item, LearnSection } from '../src/types';

const T0 = 1_800_000_000_000;
const q = (id: string, sectionId: string, pointIndex: number, p: Partial<Item> = {}): Item => ({
  id, sectionId, pointIndex, kind: 'point', lectureId: 'L', moduleId: 'M', iloIds: ['O'], type: 'mcq', level: 2, transfer: false, prompt: id, options: [], correctIndex: 0, distractorWhy: [],
  answer: 'a', acceptedAnswers: [], steps: [], explanation: '', rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
  source: { chunkId: '', fileName: 'x', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' },
  cacheKey: 'learn|' + id, model: 'm', createdAt: T0, status: 'active', card: newCard(new Date(T0)), seenCount: 0, ...p,
});
const sec = (id: string, texts: string[], itemIds: string[] = [], p: Partial<LearnSection> = {}): LearnSection => ({
  id, moduleId: 'M', lectureId: 'L', iloId: id, order: 0, title: id, intro: '', points: texts.map((text) => ({ text, quote: 'q ' + text, chunkId: 'c' })),
  visual: { kind: 'none', title: '', columns: [], items: [] }, chunkIds: [], itemIds, updatedAt: T0, v: 3, repeats: { at: T0, sig: 's' }, ...p,
});
const map = (xs: Item[]) => new Map(xs.map((i) => [i.id, i]));
const A = (p: Partial<LearnSection> = {}) => sec('A', ['LINEs copy themselves.', 'Pol I proofreads.'], [], p);
const B = (p: Partial<LearnSection> = {}) => sec('B', ['LINEs copy themselves with help from ORF2.', 'Something else.'], [], { order: 1, ...p });
const MERGED = 'LINEs copy themselves, with help from ORF2.';
const FACTS = [{ step: 1, fact: 'copy' }, { step: 3, fact: 'ORF2' }];
const good = [{ id: 1, where: 'LINEs copy themselves', changed: '' }, { id: 2, where: 'with help from ORF2', changed: '' }];

/** Replies in turn to the merge requests and to the checks. */
const reply = (merges: any[][], checks: any[][], facts = FACTS) => setBackend(async (call: any) => {
  const has = call.schema.properties;
  return (has.merges ? { merges: merges.shift() ?? [] } : has.checks ? { checks: checks.shift() ?? [] } : { facts }) as any;
});
const texts = (r: { sections: LearnSection[] }) => r.sections.map((s) => s.points.map((p) => (p.repeatOf ? null : p.text)));
const UNTOUCHED = [['LINEs copy themselves.', 'Pol I proofreads.'], ['LINEs copy themselves with help from ORF2.', 'Something else.']];

describe('merging repeated steps', () => {
  afterEach(() => setBackend(undefined as any));

  it('puts every fact in the first step and hides the other, keeping positions, first wording and sources', async () => {
    reply([[{ steps: [3, 1], label: 'LINEs', text: MERGED }]], [[{ merge: 1, facts: good, wrong: '' }]]);
    const r = await lectureFolds([A(), B()], map([]), String);
    expect(texts(r)).toEqual([[MERGED, 'Pol I proofreads.'], [null, 'Something else.']]);
    expect(r.sections[0].points[0].merged).toEqual({ was: 'LINEs copy themselves.', from: ['st_B_0'], sources: [{ chunkId: 'c', quote: 'q LINEs copy themselves with help from ORF2.' }] });
    expect(r.sections[1].points[0]).toMatchObject({ repeatOf: 'fold:st_A_0', text: 'LINEs copy themselves with help from ORF2.' });
  });

  it.each([
    ['a fact the check could not find', MERGED, [good[0], { id: 2, where: '', changed: '' }], ''],
    ['a quote that is not really in the merged step', MERGED, [good[0], { id: 2, where: 'ORF2 is essential', changed: '' }], ''],
    ['a fact the check passed over', MERGED, [good[0]], ''],
    ['a fact that changed', MERGED, [good[0], { ...good[1], changed: 'no longer says ORF2 does it' }], ''],
    ['a lost name the check did not notice', 'LINEs copy themselves with help.', [good[0], { id: 2, where: 'with help', changed: '' }], ''],
    ['something the lecture never said', MERGED, good, 'says it is fast'],
    ['no check at all', MERGED, null, ''],
  ])('leaves the steps alone for %s', async (_, text, facts, wrong) => {
    const m = { steps: [1, 3], label: 'LINEs', text }, c = facts ? [{ merge: 1, facts, wrong }] : [];
    reply([[m], [m]], [c, c]);
    expect(texts(await lectureFolds([A(), B()], map([]), String))).toEqual(UNTOUCHED);
  });

  it('reads a name or range the same with either dash', async () => {
    reply([[{ steps: [1, 3], label: 'x', text: 'XPF-ERCC1 cuts 10–20 kb and 5 kb.' }]], [[{ merge: 1, facts: [{ id: 1, where: '10-20 kb', changed: '' }, { id: 2, where: 'XPF–ERCC1 cuts', changed: '' }], wrong: '' }]]);
    const r = await lectureFolds([sec('A', ['It cuts 10-20 kb.', 'y']), sec('B', ['The XPF–ERCC1 cuts 5 kb.', 'z'])], map([]), String);
    expect(r.merges).toBe(1);
  });

  it('uses a rewrite that puts a lost fact back', async () => {
    reply([[{ steps: [1, 3], label: 'x', text: 'LINEs copy themselves.' }], [{ steps: [1, 3], label: 'x', text: MERGED }]], [[{ merge: 1, facts: [good[0]], wrong: '' }], [{ merge: 1, facts: good, wrong: '' }]]);
    expect(texts(await lectureFolds([A(), B()], map([]), String))[0][0]).toBe(MERGED);
  });

  it('never touches a step you have read or answered, or empties a section', async () => {
    const m = [{ steps: [1, 3], label: 'x', text: MERGED }], c = [{ merge: 1, facts: good, wrong: '' }];
    reply([m], [c]);
    expect(texts(await lectureFolds([A({ readTo: 1 }), B()], map([]), String))).toEqual(UNTOUCHED);
    reply([m], [c]);
    expect(texts(await lectureFolds([A(), B({ itemIds: ['b0'] })], map([q('b0', 'B', 0, { seenCount: 1 })]), String))).toEqual(UNTOUCHED);
    reply([m], [c]);
    const one = sec('B', ['LINEs copy themselves with help from ORF2.']);
    expect(texts(await lectureFolds([A(), one], map([]), String))[1]).toEqual(['LINEs copy themselves with help from ORF2.']);
  });
});

describe('syncing merged steps', () => {
  const at = T0 + 5, repeats = { at, sig: 's2', folded: true as const };
  const fA = (): LearnSection => { const s = A({ repeats }); s.points[0] = { ...s.points[0], text: MERGED, merged: { was: s.points[0].text, from: ['st_B_0'], sources: [] } }; return s; };
  const fB = (): LearnSection => { const s = B({ repeats }); s.points[0] = { ...s.points[0], repeatOf: 'fold:st_A_0' }; return s; };
  const sync = (x: LearnSection[], y: LearnSection[]) => texts({ sections: mergeSnapshots({ app: 'ilo-study', v: 1, at: T0, stores: { sections: x } } as any, { app: 'ilo-study', v: 1, at: T0, stores: { sections: y } } as any).stores.sections });

  it('reaches a device that has not read them, even one used since', () => {
    const phone = [A({ updatedAt: T0 + 99 }), B({ updatedAt: T0 + 99, readTo: 0 })];
    for (const r of [sync(phone, [fA(), fB()]), sync([fA(), fB()], phone)]) expect(r).toEqual([[MERGED, 'Pol I proofreads.'], [null, 'Something else.']]);
  });

  it('a step read in its old words meanwhile brings back the step that had been merged into it, and stays that way', () => {
    const phone = [A({ readTo: 1, updatedAt: T0 + 99 }), B()];
    for (const [x, y] of [[phone, [fA(), fB()]], [[fA(), fB()], phone]]) {
      expect(sync(x, y)).toEqual(UNTOUCHED);
      const m = settleFolds(x.map((s, i) => mergeSection(s, y[i])));
      expect(sync(m, [fA(), fB()])).toEqual(UNTOUCHED);
      expect(sync([fA(), fB()], m)).toEqual(UNTOUCHED);
    }
  });
});

describe('questions after merging', () => {
  it('asks in proportion to the steps left, keeps every shown step tested and never drops an answered question', () => {
    const s = sec('B', ['0', '1', '2', '3'], ['a0', 'b0', 'a1', 'b1', 'a2', 'b2', 'a3', 'e1', 'e2']);
    s.points[1] = { ...s.points[1], repeatOf: 'fold:st_A_0' };
    s.points[2] = { ...s.points[2], repeatOf: 'fold:st_A_0' };
    const items = [q('a0', 'B', 0), q('b0', 'B', 0), q('a1', 'B', 1), q('b1', 'B', 1), q('a2', 'B', 2), q('b2', 'B', 2, { seenCount: 1 }), q('a3', 'B', 3), q('e1', 'B', -1, { kind: 'link' }), q('e2', 'B', -1, { kind: 'link' })];
    expect(lessonSections([s], map(items))[0].itemIds).toEqual(['a0', 'b2', 'a3', 'e1']);
    const plain = { ...s, points: s.points.map((p) => ({ ...p, repeatOf: undefined })) };
    expect(lessonSections([plain], map(items))[0].itemIds).toHaveLength(9);
  });

  it('keeps the most examinable questions once they are chosen, but still one per subtopic and never drops an answered one', () => {
    const s = sec('B', ['0', '1', '2', '3'], ['a0', 'b0', 'a1', 'b1', 'a2', 'b2', 'a3', 'e1', 'e2'], { repeats: { at: T0, sig: 's', folded: true, ask: ['b1', 'e2', 'b0', 'a0', 'a1', 'a2', 'e1'] } });
    s.points[1] = { ...s.points[1], repeatOf: 'fold:st_A_0' };
    s.points[2] = { ...s.points[2], repeatOf: 'fold:st_A_0' };
    const items = [q('a0', 'B', 0), q('b0', 'B', 0), q('a1', 'B', 1), q('b1', 'B', 1), q('a2', 'B', 2), q('b2', 'B', 2, { seenCount: 1 }), q('a3', 'B', 3), q('e1', 'B', -1, { kind: 'link' }), q('e2', 'B', -1, { kind: 'link' })];
    const ids = lessonSections([s], map(items))[0].itemIds;
    expect(ids).toEqual(['b1', 'b2', 'a3', 'e2']);
    // the choice doesn't shift as you answer, and finishing it finishes the section
    for (let n = 1; n <= ids.length; n++) for (const done of [ids.slice(0, n), ids.slice(-n)])
      expect(lessonSections([s], map(items.map((i) => (done.includes(i.id) ? { ...i, seenCount: 1 } : i))))[0].itemIds).toEqual(ids);
  });
});

describe('the most examinable questions', () => {
  const repeats = { at: T0, sig: 's', folded: true as const };
  it('decide which written question a subtopic asks, over a more demanding one, unless one is answered', () => {
    const s = sec('B', ['0', '1'], ['hard', 'best'], { repeats: { ...repeats, ask: ['best', 'hard'] }, lectureId: 'LIFE50011-L1' });
    const w = (id: string, p: Partial<Item> = {}) => q(id, 'B', 0, { type: 'short', ...p });
    const ids = (x: LearnSection, items: Item[]) => lessonSections([x], map(items))[0].itemIds;
    expect(ids(s, [w('hard', { level: 3 }), w('best', { level: 1 })])).toEqual(['best']);
    expect(ids(s, [w('hard', { level: 3, seenCount: 1 }), w('best', { level: 1 })])).toEqual(['hard']);
    expect(ids({ ...s, repeats }, [w('hard', { level: 3 }), w('best', { level: 1 })])).toEqual(['hard']);
  });
  it('add nothing to a section already finished, even where a subtopic has fewer questions than steps', () => {
    const s = sec('B', ['0', '1', '2', '3', '4', '5'], ['a', 'b', 'c', 'd', 'e'], { repeats });
    for (const k of [3, 4]) s.points[k] = { ...s.points[k], repeatOf: 'fold:st_A_0' };
    const items = [q('a', 'B', 0), q('b', 'B', 3), q('c', 'B', 4), q('d', 'B', 5), q('e', 'B', 5)];
    const ids = lessonSections([s], map(items))[0].itemIds;
    expect(ids).toHaveLength(3); // the one on 0-2, and 2 of the 4 on 3-5
    const done = map(items.map((i) => (ids.includes(i.id) ? { ...i, seenCount: 1 } : i)));
    expect(lessonSections([{ ...s, repeats: { ...repeats, ask: ['e', 'd', 'c', 'b', 'a'] } }], done)[0].itemIds).toEqual(ids);
  });
});

describe('choosing the next lecture', () => {
  afterEach(() => setBackend(undefined as any));
  /** Lecture n: sections nA and nB. */
  const seed = async (read: Record<number, number>) => {
    (globalThis as any).indexedDB = new IDBFactory();
    __resetDbForTests();
    const d = await db();
    for (const n of [1, 2, 3]) {
      const secs = [A({ id: `${n}A`, iloId: `${n}A`, lectureId: `L${n}`, readTo: read[n] }), B({ id: `${n}B`, iloId: `${n}B`, lectureId: `L${n}` })];
      const sig = await signature(secs);
      for (const s of secs) await d.put('sections', { ...s, repeats: { at: T0, sig } });
      await d.put('lectures', { id: `L${n}`, moduleId: 'M', number: n, title: '', iloIds: [`${n}A`, `${n}B`], fileIds: [], updatedAt: T0 } as any);
    }
    return d;
  };
  const answer = (over: (call: any) => any = () => undefined) => setBackend(async (call: any) => {
    const has = call.schema.properties;
    return over(call) ?? (has.merges ? { merges: [{ steps: [1, 3], label: 'x', text: MERGED }] } : has.checks ? { checks: [{ merge: 1, facts: good, wrong: '' }] } : has.facts ? { facts: FACTS } : { steps: [], repeats: [] });
  });

  it('chooses the questions of a merged lecture once, and leaves it for next time when the reply is unusable', async () => {
    const d = await seed({});
    for (const id of ['i1', 'i2']) await d.put('items', q(id, '1A', 0));
    await d.put('sections', { ...(await d.get('sections', '1A'))!, itemIds: ['i1', 'i2'] });
    answer();
    expect((await foldNext('M'))?.lecture.id).toBe('L1');
    expect(await pickNext('M')).toBeNull(); // no order came back
    expect((await d.get('sections', '1A'))!.repeats!.ask).toBeUndefined();
    answer((c) => (c.schema.properties.questions ? { questions: [2, 9, 1, 2] } : undefined));
    expect((await pickNext('M'))?.id).toBe('L1');
    expect((await d.get('sections', '1A'))!.repeats).toMatchObject({ folded: true, ask: ['i2', 'i1'] });
    expect(await pickNext('M')).toBeNull();
    // and it reaches a device that has the merge but not the choice
    const [x, y] = [(await d.get('sections', '1A'))!, { ...(await d.get('sections', '1A'))!, updatedAt: T0 + 9e9 }];
    y.repeats = { at: x.repeats!.at - 1, sig: x.repeats!.sig, folded: true };
    for (const m of [mergeSection(x, y), mergeSection(y, x)]) expect(m.repeats!.ask).toEqual(['i2', 'i1']);
  });

  it('leaves a lecture you have read to the end alone, whatever it still lacks', async () => {
    const d = await seed({});
    answer((c) => (c.schema.properties.questions ? { questions: [1, 2] } : undefined));
    for (const id of ['i1', 'i2']) await d.put('items', q(id, '1A', 0));
    await d.put('sections', { ...(await d.get('sections', '1A'))!, itemIds: ['i1', 'i2'] });
    expect((await foldNext('M'))?.lecture.id).toBe('L1');
    const read = async (on: boolean) => { for (const id of ['1A', '1B']) { const s = (await d.get('sections', id))!; await d.put('sections', { ...s, readTo: on ? s.points.length : 0, repeats: { ...s.repeats!, sig: 'old' } }); } };
    await read(true);
    expect(await pickNext('M')).toBeNull();
    const first = (await hideRepeats('M'))?.lecture.id;
    expect(first).not.toBe('L1');
    await read(false);
    expect((await pickNext('M'))?.id).toBe('L1');
  });

  it('starts from the last one you have started, then goes on, then back, once each, and the repeat check leaves the result alone', async () => {
    const d = await seed({ 2: 1 });
    answer((c) => (c.user.includes('READ ') ? { merges: [], facts: [], checks: [] } : undefined));
    const order: (number | undefined)[] = [];
    for (let i = 0; i < 4; i++) order.push((await foldNext('M'))?.lecture.number);
    expect(order).toEqual([2, 3, 1, undefined]);
    expect(await hideRepeats('M')).toBeNull();
    expect((await d.get('sections', '3A'))!.points[0].text).toBe(MERGED);
    expect((await d.get('sections', '3B'))!.points[0].repeatOf).toBe('fold:st_3A_0');
  });

  it('a declined lecture is left as it was, to try next time, and the next one still goes ahead', async () => {
    const d = await seed({});
    let first = true;
    answer(() => { if (first) { first = false; throw new RefusedError('no'); } });
    const tried = new Set<string>();
    await expect(foldNext('M', tried)).rejects.toThrow(RefusedError);
    expect((await d.get('sections', '1A'))!.repeats!.folded).toBeUndefined();
    expect((await foldNext('M', tried))!.lecture.number).toBe(2);
  });
});
