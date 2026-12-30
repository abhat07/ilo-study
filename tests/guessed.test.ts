import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '../src/db';
import { gradeFor, newCard } from '../src/engine/scheduler';
import { recordAttempt, startSession } from '../src/engine/session';
import type { Item } from '../src/types';

it('a right guess comes back sooner than a right Submit; a miss counts the same either way', async () => {
  const d = await db();
  await d.put('modules', { id: 'M', name: 'M', short: 'M', createdAt: 0 } as any);
  const days = async (id: string, confidence: 2 | 3) => {
    // a card with some history, so the gap between the two is wider than the schedule's random spread
    const card = { ...newCard(new Date(Date.now() - 10 * 86400000)), state: 2, stability: 10, difficulty: 5, reps: 3, last_review: new Date(Date.now() - 10 * 86400000) };
    const it = { id, moduleId: 'M', iloIds: ['I'], type: 'mcq', status: 'active', prompt: 'p', options: ['a', 'b'], answer: 'a', cacheKey: id, rubric: [], level: 1, transfer: false, seenCount: 3, card, createdAt: 0, source: {} } as unknown as Item;
    await d.put('items', it);
    const a = await recordAttempt(await startSession('M'), it, 'a', confidence, { by: 'auto', score: 1 }, 1);
    expect(a).toMatchObject({ unrated: true, confidence });
    return (new Date((await d.get('items', id))!.card.due).getTime() - Date.now()) / 86400000;
  };
  expect(await days('guess', 2)).toBeLessThan(await days('submit', 3));
  expect(gradeFor(0, 2)).toBe(gradeFor(0, 3));
});
