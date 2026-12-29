import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { endOfToday, isDue, newCard } from '../src/engine/scheduler';
import { nextItem, recordAttempt, reviewLeft, startSession, type SessionCtx } from '../src/engine/session';
import type { Attempt, Item } from '../src/types';

const DAY = 86_400_000;
const mk = (id: string, over: Partial<Item> = {}): Item => ({
  id, moduleId: 'M', iloIds: [id], type: 'cloze', level: 1, transfer: false, prompt: 'p', answer: 'a', cacheKey: id, options: [], status: 'active', seenCount: 1,
  card: { ...newCard(), due: new Date(Date.now() - DAY), last_review: new Date(Date.now() - 4 * DAY), state: 2, stability: 3, difficulty: 5, reps: 2 }, source: { fileName: id }, ...over,
} as unknown as Item);
const put = async (...items: Item[]) => { const d = await db(); for (const i of items) await d.put('items', i); };
const answer = (ctx: SessionCtx, i: Item, score: number) => recordAttempt(ctx, i, 'r', 3, { by: 'auto', score }, 1);
/** Run the whole review, scoring by `score(id, nth time asked)`. */
async function run(ctx: SessionCtx, score: (id: string, n: number) => number) {
  const asked: string[] = [];
  for (let i = await nextItem(ctx); i; i = await nextItem(ctx)) {
    asked.push(i.id);
    if (asked.length > 500) throw new Error('never ends');
    await answer(ctx, i, score(i.id, asked.filter((x) => x === i!.id).length));
  }
  return asked;
}

describe('module review', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });

  it('does not serve an ILO spaced review with Anki enabled', async () => {
    const due = Array.from({ length: 40 }, (_, k) => mk('d' + k));
    const laterToday = mk('later'); laterToday.card.due = endOfToday();
    const tomorrow = mk('tmrw'); tomorrow.card.due = new Date(endOfToday().getTime() + 1);
    await put(...due, laterToday, tomorrow, mk('new', { seenCount: 0, card: newCard() }));
    const ctx = await startSession('M', undefined, true);
    ctx.record.startedAt -= 3 * 3600_000;
    expect(await reviewLeft(ctx)).toBe(0);
    const asked = await run(ctx, () => 1);
    expect(asked).toEqual([]);
    expect(await reviewLeft(ctx)).toBe(0);
  });

  it('does not retry a miss in an ILO review session', async () => {
    await put(...Array.from({ length: 8 }, (_, k) => mk('d' + k)));
    const ctx = await startSession('M', undefined, true);
    expect(await nextItem(ctx)).toBeNull();
    expect(await reviewLeft(ctx)).toBe(0);
    expect((await (await db()).get('items', 'd3'))!.card.reps).toBe(2); // stored FSRS state is untouched
  });

  it('does not ask a subtopic in an ILO review session', async () => {
    await put(mk('seen', { point: 'st_S_0' }), mk('seen2', { point: 'st_S_1' }), mk('fresh', { point: 'st_S_2', seenCount: 0, card: newCard() }));
    const ctx = await startSession('M', undefined, true);
    expect(await run(ctx, () => 1)).toEqual([]);
    expect(await reviewLeft(ctx)).toBe(0);
  });

  it('leaves a due schedule untouched when the ILO review route is closed', async () => {
    await put(mk('only'));
    const ctx = await startSession('M', undefined, true);
    expect(await run(ctx, () => 0)).toEqual([]);
    expect(isDue((await (await db()).get('items', 'only'))!.card, endOfToday())).toBe(true); // the schedule was not changed
  });

  it('does not start a fix-it round from a closed ILO review route', async () => {
    const d = await db();
    await put(mk('a', { point: 'pt' }), mk('b', { point: 'pt', seenCount: 0 }), mk('c', { point: 'pt', seenCount: 0 }));
    for (const n of [5, 4]) await d.put('attempts', { id: 'old' + n, itemId: 'a', moduleId: 'M', iloIds: ['a'], at: Date.now() - n * DAY, score: 0 } as unknown as Attempt);
    const ctx = await startSession('M', undefined, true);
    expect(await nextItem(ctx)).toBeNull();
    expect(await reviewLeft(ctx)).toBe(0);
    expect((await d.get('items', 'a'))!.card.reps).toBe(2);
    expect(await nextItem(ctx)).toBeNull();
  });
});
