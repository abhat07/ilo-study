import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { setBackend } from '../src/ai/client';
import { dueKeys, groupPoints, sharePointCards } from '../src/learn/points';
import { newCard, review } from '../src/engine/scheduler';
import { selectNext } from '../src/engine/session';
import { reviewCounts } from '../src/plan/target';
import type { Attempt, Item } from '../src/types';

const T0 = 1_800_000_000_000;
const DAY = 86_400_000;
const item = (p: Partial<Item>): Item => ({
  id: 'q', moduleId: 'M', iloIds: ['O1'], type: 'short', level: 2, transfer: false, prompt: 'Why is lab E. coli safe?', options: [], correctIndex: 0, distractorWhy: [],
  answer: 'K-12 lacks virulence factors.', acceptedAnswers: [], steps: [], explanation: '', rubric: [{ point: 'No virulence factors', marks: 1 }],
  elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '', source: { chunkId: '', fileName: 'x', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' },
  cacheKey: 'k', model: 'm', createdAt: T0, status: 'active', card: newCard(new Date(T0)), seenCount: 0, ...p,
});
const att = (id: string, itemId: string, at: number): Attempt => ({
  id, itemId, moduleId: 'M', iloIds: ['O1'], sessionId: 's', at, confidence: 3, response: 'r', score: 1, firstExposure: false, transfer: false, level: 2, durationMs: 1, mark: {} as any,
});
const answered = (at: number) => review(newCard(new Date(at)), 1, 3, new Date(at));

describe('reviewing by point', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  afterEach(() => setBackend(undefined as any));

  it('the writer groups an ILO by point; a group gets one schedule from all its answers', async () => {
    const d = await db();
    await d.put('items', item({ id: 'a', seenCount: 1, card: answered(T0 + 1) }));
    await d.put('items', item({ id: 'b', seenCount: 1, card: answered(T0 + 2), type: 'mcq' }));
    await d.put('items', item({ id: 'c', prompt: 'Something else' }));
    await d.put('attempts', att('1', 'a', T0 + 1));
    await d.put('attempts', att('2', 'b', T0 + DAY)); // another day: a quick answer doesn't count on the day of a written one
    let calls = 0;
    setBackend(async () => { calls++; return { groups: [[1, 2]] }; });
    expect(await groupPoints('M')).toBe(2);
    const [a, b, c] = await Promise.all(['a', 'b', 'c'].map((id) => d.get('items', id)));
    expect(a!.point).toBe('pt_a');
    expect(b!.point).toBe('pt_a');
    expect(c!.point).toBeUndefined();
    expect(a!.card.reps).toBe(2); // both answers
    expect(String(a!.card.due)).toBe(String(b!.card.due));
    expect([a, b, c].every((x) => x!.pointChecked)).toBe(true);
    expect(await groupPoints('M')).toBeNull();
    expect(calls).toBe(1);
  });

  it('a due point is one review, and you get its least-answered question', () => {
    const due = { ...newCard(new Date(T0 - 30 * DAY)), state: 2, due: new Date(T0 - DAY), last_review: new Date(T0 - 10 * DAY), stability: 5 } as any;
    const qs = [
      item({ id: 'a', point: 'pt_a', seenCount: 3, card: due }),
      item({ id: 'b', point: 'pt_a', seenCount: 1, card: due }),
      item({ id: 'c', point: 'pt_a', seenCount: 0, card: due }),
    ];
    expect(dueKeys(qs, new Date(T0)).size).toBe(1);
    expect(reviewCounts(qs, [], T0).dueNow).toBe(1);
    expect(selectNext(qs, { served: [], retry: [] }, {}, (i) => i.id, new Date(T0))?.id).toBe('c');
    // once one is asked this session, the point is done for the session
    expect(selectNext(qs, { served: ['c'], retry: [] }, {}, (i) => i.id, new Date(T0))).toBeNull();
  });

  it('after a sync, questions on one point that disagree get one schedule again', () => {
    const qs = [item({ id: 'a', point: 'pt_a', seenCount: 1, card: answered(T0 + 1) }), item({ id: 'b', point: 'pt_a', seenCount: 0 })];
    const byItem = new Map([['a', [att('1', 'a', T0 + 1)]]]);
    const [a, b] = sharePointCards(qs, byItem);
    expect(String(a.card.due)).toBe(String(b.card.due));
    expect(b.card.reps).toBe(1);
  });
});

import { markCore } from '../src/learn/core';
import { lowLectures, pickTargets } from '../src/engine/generate';

describe('core concepts and fair extras', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  afterEach(() => setBackend(undefined as any));

  const ilo = (id: string, order: number) => ({ id, moduleId: 'M', text: 'Explain ' + id, lecture: 'L1', order });
  const chunk = (id: string, ilos: string[]) => ({ id, moduleId: 'M', fileId: 'f', fileName: 'x', locator: { kind: 'page', page: 1 }, text: 'x'.repeat(200), hash: id + 'h'.repeat(30), iloIds: ilos, status: 'active' }) as any;

  it('the writer marks core concepts once; their questions come back sooner', async () => {
    const d = await db();
    await d.put('ilos', ilo('O1', 1));
    await d.put('ilos', ilo('O2', 2));
    await d.put('items', item({ id: 'a', iloIds: ['O1'] }));
    await d.put('items', item({ id: 'b', iloIds: ['O2'] }));
    let calls = 0;
    setBackend(async () => { calls++; return { core: ['O1', 'nonsense'] }; });
    expect(await markCore('M')).toBe(1);
    expect((await d.get('items', 'a'))!.core).toBe(true);
    expect((await d.get('items', 'b'))!.core).toBeUndefined();
    await d.put('items', item({ id: 'c', iloIds: ['O1'] })); // written later
    expect(await markCore('M')).toBe(1);
    expect(calls).toBe(1); // nothing changed in the module, so it isn't asked again
    const plain = review(answered(T0), 1, 3, new Date(T0 + DAY));
    const core = review(answered(T0), 1, 3, new Date(T0 + DAY), false, true);
    expect(+core.due).toBeLessThan(+plain.due);
  });

  it('extras stop at a fair share per ILO (one per idea, at least 3), doubled and deeper for a core concept', async () => {
    const d = await db();
    await d.put('ilos', ilo('O1', 1));
    await d.put('chunks', chunk('c1', ['O1']));
    const extras = [1, 2, 3].map((n) => item({ id: 'x' + n, iloIds: ['O1'], level: 1, seenCount: 1, cacheKey: `h${n}|O1|L1` }));
    for (const x of extras) await d.put('items', x);
    expect(await pickTargets('M', 4)).toEqual([]); // 3 extras, no lesson yet: at its share
    for (const x of extras) await d.put('items', { ...x, core: true });
    const t = await pickTargets('M', 4);
    expect(t.length).toBe(1);
    expect(t[0].level).toBe(2); // one level deeper
  });

  it('only a lecture with fewer than 2 unseen questions gets more, on its own ILOs', async () => {
    const d = await db();
    for (const n of [1, 2]) {
      await d.put('ilos', ilo('O' + n, n));
      await d.put('chunks', chunk('c' + n, ['O' + n]));
      await d.put('lectures', { id: 'L' + n, moduleId: 'M', number: n, title: '', fileIds: [], iloIds: ['O' + n], updatedAt: 1 });
    }
    await d.put('lectures', { id: 'L0', moduleId: 'M', number: 0, title: 'Other material', fileIds: [], iloIds: [], updatedAt: 1 });
    await d.put('items', item({ id: 'a', iloIds: ['O1'], lectureId: 'L1', seenCount: 0 }));
    await d.put('items', item({ id: 'b', iloIds: ['O1'], lectureId: 'L1', seenCount: 3 }));
    for (const id of ['c', 'e']) await d.put('items', item({ id, iloIds: ['O2'], lectureId: 'L2', seenCount: 0 }));
    const low = await lowLectures('M');
    expect(low.map((l) => l.id)).toEqual(['L1']);
    expect((await pickTargets('M', 4, low[0].iloIds)).map((t) => t.ilo.id)).toEqual(['O1']);
    await d.put('items', item({ id: 'f', iloIds: ['O1'], seenCount: 0 })); // an extra on its ILO has no lecture of its own
    expect(await lowLectures('M')).toEqual([]);
  });
});

import { movedLinkBack, pointOf } from '../src/learn/points';
import { liveItems } from '../src/learn/progress';

describe('one schedule per lesson step', () => {
  it("a step's questions are one review; an unanswered one takes its turn on the step's schedule", () => {
    const due = { ...newCard(new Date(T0 - 30 * DAY)), state: 2, due: new Date(T0 - DAY), last_review: new Date(T0 - 10 * DAY), stability: 5 } as any;
    const qs = [
      item({ id: 'p', sectionId: 'S', pointIndex: 2, kind: 'point', seenCount: 2, card: due }),
      item({ id: 'l', sectionId: 'S', pointIndex: 2, kind: 'link', seenCount: 0 }), // never answered: a new card
      item({ id: 'e', sectionId: 'S', pointIndex: -1, kind: 'link', seenCount: 1, card: due }), // end-of-section link: its own
    ];
    expect([...dueKeys(qs, new Date(T0))].sort()).toEqual(['e', 'sg_S_0']);
    // steps 0-2 share a review, step 3 starts the next; a context question stored on step 4 joins steps 3-5
    expect(pointOf(item({ id: 'x', sectionId: 'S', pointIndex: 0 }))).toBe('sg_S_0');
    expect(pointOf(item({ id: 'y', sectionId: 'S', pointIndex: 3 }))).toBe('sg_S_1');
    expect(pointOf(item({ id: 'z', point: 'st_A|B_4' }))).toBe('sg_A|B_1');
    expect(selectNext(qs, { served: ['e'], retry: [] }, {}, (i) => i.id, new Date(T0))?.id).toBe('l');
  });

  it('older lessons keep every 3rd link-back; the rest move to review', () => {
    const old = (k: number) => item({ id: 'l' + k, sectionId: 'S', pointIndex: k, kind: 'link', createdAt: Date.UTC(2026, 11, 1) });
    expect([1, 2, 3, 4, 5, 6].map((k) => movedLinkBack(old(k)))).toEqual([true, true, false, true, true, false]);
    expect(movedLinkBack({ ...old(1), createdAt: Date.UTC(2026, 11, 8) })).toBe(false); // new lessons choose their own
    expect(movedLinkBack({ ...old(-1) })).toBe(false); // end-of-section links stay
    const sec = { itemIds: ['l1', 'l3'] } as any;
    expect(liveItems(sec, new Map([['l1', old(1)], ['l3', old(3)]])).map((i) => i.id)).toEqual(['l3']);
  });
});

import { joinSubtopics } from '../src/learn/points';

describe('questions join a subtopic of their ILO', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });

  it('a context question in mixed review takes turns with the step whose passage and quote it uses', async () => {
    const d = await db();
    const pt = (text: string, chunkId: string) => ({ text, quote: text, chunkId });
    await d.put('sections', { id: 'S', moduleId: 'M', lectureId: 'L', iloId: 'O1', order: 0, title: '', intro: '', visual: { kind: 'none', title: '', columns: [], items: [] }, chunkIds: [], itemIds: [], updatedAt: 1,
      points: [pt('Primers anneal at about 55 degrees', 'c1'), pt('Taq polymerase extends primers at 72 degrees', 'c1'), pt('Gels separate fragments by size', 'c2')] } as any);
    const src = (quote: string, chunkId: string) => ({ chunkId, fileName: 'x', locator: { kind: 'page', page: 1 }, quote, chunkHash: '' }) as any;
    await d.put('items', item({ id: 'a', cacheKey: 'context|S|1|0', source: src('Taq polymerase extends from the primers', 'c1') }));
    await d.put('items', item({ id: 'b', iloIds: ['O2'], source: src('unrelated', 'c9') })); // its ILO has no lesson
    expect(await joinSubtopics('M')).toBe(1);
    expect((await d.get('items', 'a'))!.point).toBe('st_S_1');
    expect((await d.get('items', 'b'))!.point).toBeUndefined();
    expect(await joinSubtopics('M')).toBe(0);
  });

  it('an answered extra shares the subtopic schedule, rebuilt from both histories; past-paper ones stay apart', async () => {
    const d = await db();
    const points = [0, 1, 2, 3].map((k) => ({ text: `Step ${k}`, quote: k === 3 ? 'Restriction enzymes recognise palindromes' : 'other', chunkId: 'c1' }));
    await d.put('sections', { id: 'S', moduleId: 'M', lectureId: 'L', iloId: 'O1', order: 0, title: '', intro: '', visual: { kind: 'none', title: '', columns: [], items: [] }, chunkIds: [], itemIds: [], updatedAt: 1, points } as any);
    await d.put('items', item({ id: 'step', sectionId: 'S', pointIndex: 4, seenCount: 1, card: answered(T0) }));
    await d.put('items', item({ id: 'extra', prompt: 'Which palindromes do restriction enzymes recognise?', point: 'pt_old', seenCount: 1, card: answered(T0 + 9 * DAY) }));
    await d.put('items', item({ id: 'paper', paper: { id: 'p' } as any }));
    await d.put('attempts', att('1', 'step', T0));
    await d.put('attempts', att('2', 'extra', T0 + 9 * DAY));
    expect(await joinSubtopics('M')).toBe(1);
    const [step, extra, paper] = await Promise.all(['step', 'extra', 'paper'].map((id) => d.get('items', id)));
    expect(pointOf(extra!)).toBe(pointOf(step!));
    expect(String(extra!.card.due)).toBe(String(step!.card.due));
    expect(step!.card.reps).toBe(2);
    expect(paper!.point).toBeUndefined();
  });
});
