import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { newCard } from '../src/engine/scheduler';
import { selectNext } from '../src/engine/session';
import { lectureOverview } from '../src/learn/overview';
import { reviewable } from '../src/learn/points';
import { fastSections, markRead } from '../src/learn/progress';
import { doneDays, loadTarget, recordHit } from '../src/plan/target';
import { fastPass, fastPassOffered, setExamDate, setFastPass } from '../src/plan/store';
import type { Attempt, Item, LearnSection } from '../src/types';

const DAY = 86_400_000;
const T = Date.UTC(2026, 11, 20);
// (a lecture begun under the old rule, which fast pass shortens the most)
const item = (o: Partial<Item>): Item => ({ id: 'a', moduleId: 'LIFE50011', lectureId: 'LIFE50011-L1', sectionId: 'S', iloIds: ['O1'], type: 'cloze', prompt: 'p', answer: 'x', cacheKey: 'k' + o.id, status: 'active', seenCount: 0, createdAt: T, card: newCard(new Date(T)), source: { chunkId: 'c', quote: '', fileName: 'f', locator: { kind: 'page', page: 1 }, chunkHash: '' }, ...o }) as Item;
const section = (itemIds: string[], o: Partial<LearnSection> = {}): LearnSection => ({
  id: 'S', moduleId: 'LIFE50011', lectureId: 'LIFE50011-L1', iloId: 'O1', order: 0, title: 't', intro: '', points: Array.from({ length: 6 }, (_, k) => ({ text: `step ${k}`, quote: '', chunkId: 'c' })),
  itemIds, chunkIds: [], updatedAt: 1, ...o,
}) as any;
const right = (itemId: string): Attempt => ({ id: 'at-' + itemId, itemId, moduleId: 'LIFE50011', iloIds: ['O1'], sessionId: 's', at: Date.now(), confidence: 3, response: 'r', score: 1, durationMs: 1, mark: {} }) as any;
const map = (items: Item[]) => new Map(items.map((i) => [i.id, i]));
const due = { ...newCard(new Date(T)), state: 2, reps: 1, stability: 2, difficulty: 5, last_review: new Date(Date.now() - 3 * DAY), due: new Date(Date.now() - DAY) } as Item['card'];
const pause = () => new Promise((r) => setTimeout(r, 2)); // settings are ordered by the millisecond

/** Steps 0–2 have a quick question and a written one; steps 3–5 only written ones. */
const lesson = () => [
  item({ id: 'quick', pointIndex: 0 }),
  item({ id: 'written', type: 'short', pointIndex: 1 }),
  item({ id: 'link', type: 'short', kind: 'link', pointIndex: 3 }),
  item({ id: 'only', type: 'short', pointIndex: 4 }),
  item({ id: 'sum', type: 'number', pointIndex: 5 }),
];

async function store(items = lesson(), sec: Partial<LearnSection> = {}) {
  const d = await db();
  await d.put('modules', { id: 'LIFE50011', short: 'LIFE50011', name: 'LIFE50011', createdAt: 1, iloStatus: 'confirmed' });
  await d.put('ilos', { id: 'O1', moduleId: 'LIFE50011', text: 'x', lecture: 'Lecture 1', order: 0 });
  await d.put('lectures', { id: 'LIFE50011-L1', moduleId: 'LIFE50011', number: 1, title: 'One', fileIds: [], iloIds: ['O1'], updatedAt: 1, userEdited: true });
  await d.put('sections', section(items.map((i) => i.id), sec));
  for (const i of items) await d.put('items', i);
  await setExamDate('LIFE50011', '2099-01-12');
  return d;
}

describe('fast pass', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); fastPassOffered.on = true; });

  it('stays off while it is hidden, even if it was left switched on', async () => {
    await setFastPass(true);
    expect(await fastPass()).toBe(true);
    fastPassOffered.on = false;
    expect(await fastPass()).toBe(false);
  });

  it('keeps the quick questions, and one written question where a subtopic has no quick one', () => {
    const items = [...lesson(), ...(['mcq', 'multi', 'order'] as const).map((type) => item({ id: type, type, pointIndex: -1 }))];
    const ids = items.map((i) => i.id);
    const fast = (list: Item[], order = ids) => fastSections([section(order)], map(list))[0].itemIds;
    expect(fast(items)).toEqual(['quick', 'only', 'mcq', 'multi', 'order']);
    // the same whatever has been answered, and in whatever order a sync left the questions
    expect(fast(items.map((i) => ({ ...i, seenCount: 3 })))).toEqual(fast(items));
    expect(new Set(fast(items, [...ids].reverse()))).toEqual(new Set(fast(items)));
    // no ordinary written question: the earliest step's
    expect(fast(items.filter((i) => i.id !== 'only'))).toContain('link');
  });

  it('keeps the written question you have already answered, and asks none once a new version replaced it', () => {
    const a = item({ id: 'a', type: 'short', pointIndex: 1, point: 'sg_x' }), b = item({ id: 'b', type: 'short', pointIndex: 2, point: 'sg_x', seenCount: 1 });
    const fast = (list: Item[]) => fastSections([section(list.map((i) => i.id))], map(list))[0].itemIds;
    expect(fast([a, { ...b, seenCount: 0 }])).toEqual(['a']);
    expect(fast([a, b])).toEqual(['b']);
    expect(fast([a, { ...b, cacheKey: 'variant|b' }])).toEqual([]);
  });

  it('holds back an end-of-section written question, whether or not it has joined a subtopic', () => {
    const fast = (o: Partial<Item>) => fastSections([section(['quick', 'end'])], map([item({ id: 'quick', pointIndex: 0 }), item({ id: 'end', type: 'short', pointIndex: -1, ...o })]))[0].itemIds;
    expect(fast({})).toEqual(['quick']);
    expect(fast({ point: 'st_S_1' })).toEqual(['quick']);
    expect(fast({ point: 'st_S_4' })).toEqual(['quick', 'end']); // the only question on steps 3–5
  });

  it('finishes a lecture on its quick questions, and reopens it when turned off', async () => {
    const d = await store(lesson(), { readTo: 6, seenAt: 1 });
    for (const id of ['quick', 'only']) await d.put('attempts', right(id));
    const row = async () => (await lectureOverview('LIFE50011'))[0];
    const full = await row();
    expect(full.st.done).toBe(false);
    await setFastPass(true);
    const quick = await row();
    expect(quick.st.done).toBe(true);
    expect(quick.mins.total).toBeLessThan(full.mins.total);
    await pause();
    await setFastPass(false);
    expect(await fastPass()).toBe(false);
    expect((await row()).st.done).toBe(false);
  });

  it('a held-back question joins review once its subtopic is answered and its step read', async () => {
    const d = await store(lesson(), { readTo: 1 });
    const ok = async (id = 'written') => (await reviewable())((await d.get('items', id))!);
    await setFastPass(true);
    expect(await ok()).toBe(false);
    await d.put('items', item({ id: 'quick', pointIndex: 0, seenCount: 1, card: due }));
    expect(await ok()).toBe(false); // step 1 not read yet
    await markRead('S', 1);
    expect(await ok()).toBe(true);
    await markRead('S', 5);
    expect(await ok('sum')).toBe(false); // read, but nothing on steps 3–5 answered
    expect(await ok('only')).toBe(false); // part of the lesson: asked there first
    await pause();
    await setFastPass(false);
    expect(await ok()).toBe(false);
  });

  it('a due subtopic asks its quick question, not its unseen written one', async () => {
    const items = lesson().slice(0, 2).map((i) => ({ ...i, card: due, seenCount: i.id === 'quick' ? 1 : 0 }));
    await store(items, { readTo: 3 });
    const next = async () => selectNext(items.filter(await reviewable()), { served: [], retry: [], review: true }, {}, (i) => i.id)?.id;
    expect(await next()).toBe('quick');
    await setFastPass(true);
    expect(await next()).toBe('quick');
  });

  it('switching mid-day is not progress, and work after it still counts', async () => {
    const d = await store(lesson(), { readTo: 6, seenAt: 1 });
    await d.put('attempts', right('quick'));
    const today = async () => { const t = (await loadTarget())!; await recordHit(t); return t.modules[0]; };
    expect((await today()).doneToday).toBe(0);
    await setFastPass(true);
    const on = await today();
    expect(on.progress).toBeGreaterThan(0.4); // the ring did move
    expect(on.doneToday).toBe(0);
    await d.put('attempts', right('only'));
    expect((await today()).doneToday).toBeCloseTo(1 - on.progress);
    await pause();
    await setFastPass(false);
    expect((await today()).doneToday).toBe(0);
    expect((await doneDays()).size).toBe(0);
  });

  it('reading a step keeps every question on the stored section', async () => {
    const d = await store();
    await markRead('S', 2);
    expect(await d.get('sections', 'S')).toMatchObject({ readTo: 3, itemIds: lesson().map((i) => i.id) });
    await d.put('sections', section(['written'], { id: 'E', points: [] })); // no steps
    await markRead('E', 0);
    const e = (await d.get('sections', 'E'))!;
    expect(e.seenAt).toBeGreaterThan(0);
    expect(e.itemIds).toEqual(['written']);
    await markRead('gone', 0); // deleted meanwhile: not brought back
    expect(await d.get('sections', 'gone')).toBeUndefined();
  });
});
