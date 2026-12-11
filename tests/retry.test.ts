import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { newCard } from '../src/engine/scheduler';
import { nextItem, recordAttempt, startSession } from '../src/engine/session';
import type { Item } from '../src/types';

const mk = (id: string): Item => ({ id, moduleId: 'M', iloIds: [id], type: 'short', level: 2, transfer: false, prompt: 'p', answer: 'a', cacheKey: id, options: [], status: 'active', seenCount: 0, card: newCard(), source: { fileName: id } } as unknown as Item);

describe('in-session retry', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });

  it('a miss under 50% is retried once; the retry leaves the schedule and queues nothing', async () => {
    const d = await db();
    for (const i of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(mk)) await d.put('items', i);
    const ctx = await startSession('M');
    const second = (await nextItem(ctx))!;
    await recordAttempt(ctx, second, 'r', 3, { by: 'ai', score: 0.6 }, 1); // 60%: no in-session retry
    expect(ctx.retry).toHaveLength(0);
    const first = (await nextItem(ctx))!;
    await recordAttempt(ctx, first, 'r', 3, { by: 'ai', score: 0.3 }, 1);
    expect(ctx.retry).toHaveLength(1);
    const due = (await d.get('items', first.id))!.card.due.getTime();
    let served: Item | null = null;
    for (let k = 0; k < 8 && served?.id !== first.id; k++) { // serve others until the retry comes back
      served = await nextItem(ctx);
      if (served && served.id !== first.id) await recordAttempt(ctx, served, 'r', 3, { by: 'ai', score: 1 }, 1);
    }
    expect(served?.id).toBe(first.id);
    const att = await recordAttempt(ctx, served!, 'r', 3, { by: 'ai', score: 0.2 }, 1);
    expect(att.retry).toBe(true);
    expect(ctx.retry).toHaveLength(0);
    expect((await d.get('items', first.id))!.card.due.getTime()).toBe(due);
  });
});
