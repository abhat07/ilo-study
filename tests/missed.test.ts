import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { newCard } from '../src/engine/scheduler';
import { missedIdeas, nextItem, recordAttempt, startSession } from '../src/engine/session';
import type { Attempt, Item } from '../src/types';

const DAY = 86_400_000;
const mk = (id: string, over: Partial<Item> = {}): Item => ({
  id, moduleId: 'M', iloIds: [id], type: 'cloze', level: 1, transfer: false, prompt: 'p', answer: 'a', cacheKey: id, options: [], status: 'active', seenCount: 1,
  card: { ...newCard(), due: new Date(Date.now() - DAY), last_review: new Date(Date.now() - 4 * DAY), state: 2, stability: 3, difficulty: 5, reps: 2 }, source: { fileName: id }, ...over,
} as unknown as Item);
const att = (n: number, itemId: string, score: number, over: Partial<Attempt> = {}) =>
  ({ id: 't' + n, itemId, moduleId: 'M', iloIds: [], sessionId: 'old', at: Date.now() - 10 * DAY + n, confidence: 3, score, mark: {}, ...over }) as unknown as Attempt;

describe('missed ideas', () => {
  const q = [mk('a', { point: 'st_S_1' })];
  const open = (...as: Attempt[]) => missedIdeas(q, as).has('st_S_1');
  it('under 60% is missed; 50% or better on a later review clears it', () => {
    expect(open(att(1, 'a', 0.6))).toBe(false);
    expect(open(att(1, 'a', 0.59))).toBe(true);
    expect(open(att(1, 'a', 0.59), att(2, 'a', 0.49))).toBe(true);
    expect(open(att(1, 'a', 0.2), att(2, 'a', 0.5))).toBe(false);
  });
  it('a same-day retry or an answer straight after re-reading does not clear it; a disputed mark does not count', () => {
    expect(open(att(1, 'a', 0.2), att(2, 'a', 1, { retry: true }))).toBe(true);
    expect(open(att(1, 'a', 0.2), att(2, 'a', 1, { hinted: true }))).toBe(true);
    expect(open(att(1, 'a', 0.2, { disputed: true }))).toBe(false);
  });
  it('counts answers to the older version a question replaced', () => {
    const items = [mk('old', { point: 'st_S_1', status: 'retired' }), mk('new', { point: 'st_S_1', mergedFrom: ['old'] })];
    expect(missedIdeas(items, [att(1, 'old', 0)]).get('st_S_1')?.itemId).toBe('new');
  });
});

describe('reviews follow the miss', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  const put = async (items: Item[], attempts: Attempt[]) => { const d = await db(); for (const i of items) await d.put('items', i); for (const a of attempts) await d.put('attempts', a); };

  it('does not open a review session for a missed step when Anki owns reviews', async () => {
    await put([mk('other', { point: 'st_S_0', seenCount: 0 }), mk('missed', { point: 'st_S_1', seenCount: 1 }), mk('sibling', { point: 'st_S_1', seenCount: 5 })], [att(1, 'missed', 0.3)]);
    expect(await nextItem(await startSession('M', undefined, true))).toBeNull();
  });

  it('does not open a review session for the longest-waiting step', async () => {
    await put([mk('x', { point: 'st_S_0' }), mk('y', { point: 'st_S_1' }), mk('z', { point: 'st_S_2', seenCount: 0 })], [att(1, 'y', 0.3), att(2, 'x', 0.3)]);
    expect(await nextItem(await startSession('M', undefined, true))).toBeNull();
  });

  for (const review of [true, false]) it(`a retry swaps to another question on the step, is still a retry, and is asked once (${review ? 'review' : 'mixed session'})`, async () => {
    await put([mk('a', { point: 'st_S_1' }), mk('b', { point: 'st_S_1', seenCount: 2 }), mk('c', { point: 'st_S_0', seenCount: 0 }), ...['p', 'q', 'r', 's', 't', 'u'].map((x) => mk(x))], [att(1, 'b', 0.3)]);
    const d = await db();
    const ctx = await startSession('M', undefined, review);
    if (review) {
      expect(await nextItem(ctx)).toBeNull();
      expect(ctx.retry).toHaveLength(0);
      return;
    }
    const asked: string[] = [];
    let due = 0;
    for (let i = await nextItem(ctx); i && asked.length < 30; i = await nextItem(ctx)) {
      asked.push(i.id);
      const a = await recordAttempt(ctx, i, 'r', 3, { by: 'auto', score: i.id === 'a' ? 0.2 : 1 }, 1);
      if (i.id === 'a') due = +(await d.get('items', 'a'))!.card.due;
      if (i.id === 'b') { expect(a.retry).toBe(true); expect(+(await d.get('items', 'a'))!.card.due).toBe(due); }
    }
    expect(asked.filter((x) => 'abc'.includes(x))).toEqual(['a', 'b']);
    expect(ctx.retry).toHaveLength(0);
  });
});
