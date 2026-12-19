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

  it('asks everything due today and nothing else, past 24 questions and 15 minutes', async () => {
    const due = Array.from({ length: 40 }, (_, k) => mk('d' + k));
    const laterToday = mk('later'); laterToday.card.due = endOfToday();
    const tomorrow = mk('tmrw'); tomorrow.card.due = new Date(endOfToday().getTime() + 1);
    await put(...due, laterToday, tomorrow, mk('new', { seenCount: 0, card: newCard() }));
    const ctx = await startSession('M', undefined, true);
    ctx.record.startedAt -= 3 * 3600_000;
    expect(await reviewLeft(ctx)).toBe(41);
    const asked = await run(ctx, () => 1);
    expect([...asked].sort()).toEqual([...due.map((i) => i.id), 'later'].sort());
    expect(await reviewLeft(ctx)).toBe(0);
  });

  it('a miss comes back until it is 50% or better; retries leave the schedule alone', async () => {
    await put(...Array.from({ length: 8 }, (_, k) => mk('d' + k)));
    const ctx = await startSession('M', undefined, true);
    const asked = await run(ctx, (id, n) => (id === 'd3' && n < 3 ? 0.2 : 0.6));
    expect(asked.filter((x) => x === 'd3')).toHaveLength(3);
    expect(asked).toHaveLength(10); // 60% is good enough: the others are asked once
    const tries = ((await (await db()).getAll('attempts')) as Attempt[]).filter((a) => a.itemId === 'd3').sort((a, b) => a.at - b.at);
    expect(tries.map((a) => !!a.retry)).toEqual([false, true, true]);
    expect((await (await db()).get('items', 'd3'))!.card.reps).toBe(3); // one review, not three
  });

  it('a subtopic is asked once, through a question you have not seen when it has one', async () => {
    await put(mk('seen', { point: 'st_S_0' }), mk('seen2', { point: 'st_S_1' }), mk('fresh', { point: 'st_S_2', seenCount: 0, card: newCard() }));
    const ctx = await startSession('M', undefined, true);
    expect(await run(ctx, () => 1)).toEqual(['fresh']);
    expect(await reviewLeft(ctx)).toBe(0);
  });

  it('gives up for the day after 3 tries, even when it is the only question', async () => {
    await put(mk('only'));
    const ctx = await startSession('M', undefined, true);
    expect(await run(ctx, () => 0)).toEqual(['only', 'only', 'only']);
    expect(isDue((await (await db()).get('items', 'only'))!.card, endOfToday())).toBe(false);
  });

  it('a third miss in a row brings one fix-it round, a different question on the point, and a check tomorrow', async () => {
    const d = await db();
    await put(mk('a', { point: 'pt' }), mk('b', { point: 'pt', seenCount: 0 }), mk('c', { point: 'pt', seenCount: 0 }));
    for (const n of [5, 4]) await d.put('attempts', { id: 'old' + n, itemId: 'a', moduleId: 'M', iloIds: ['a'], at: Date.now() - n * DAY, score: 0 } as unknown as Attempt);
    const ctx = await startSession('M', undefined, true);
    const first = (await nextItem(ctx))!;
    expect(ctx.fix).toBeUndefined();
    await answer(ctx, first, 0);
    const second = (await nextItem(ctx))!;
    expect(ctx.fix).toBe(second.id);
    expect(second.id).not.toBe(first.id);
    const att = await answer(ctx, second, 1);
    expect(att.hinted).toBe(true);
    const card = (await d.get('items', 'a'))!.card;
    expect(isDue(card, new Date())).toBe(false);
    expect(isDue(card, new Date(endOfToday().getTime() + DAY))).toBe(true);
    expect(await nextItem(ctx)).toBeNull();
  });
});
