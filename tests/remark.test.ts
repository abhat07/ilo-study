import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '../src/db';
import { newCard } from '../src/engine/scheduler';
import { applyRemark, disputeMark, recordAttempt, startSession } from '../src/engine/session';
import { groupCard, mendRemarked } from '../src/learn/points';
import type { Item } from '../src/types';

const ago = (days: number) => new Date(Date.now() - days * 86400000);
const card = () => ({ ...newCard(ago(10)), state: 2, stability: 10, difficulty: 5, reps: 3, last_review: ago(10), due: ago(1) });
const add = async (id: string, type = 'short', more = {}) => {
  const d = await db();
  await d.put('modules', { id: 'M', name: 'M', short: 'M', createdAt: 0 } as any);
  const q = { id, moduleId: 'M', iloIds: ['I'], type, status: 'active', prompt: 'p', options: [], answer: 'a', cacheKey: id, rubric: [], level: 1, transfer: false, seenCount: 0, card: newCard(ago(20)), createdAt: +ago(20), source: {}, ...more } as unknown as Item;
  await d.put('items', q);
  return q;
};
const mark = (score: number) => ({ by: 'ai' as const, score });
const cardOf = async (id: string) => (await (await db()).get('items', id))!.card;
const memory = (c: Item['card']) => ({ s: c.stability.toFixed(4), d: c.difficulty.toFixed(4), reps: c.reps });

it('a changed mark sets the same schedule as if it had been the first mark, for the whole point', async () => {
  // a multiple-choice sibling with the most answers holds the point's schedule
  for (const p of ['x', 'y']) { await add(p, 'mcq', { point: 'pt_' + p, seenCount: 3, card: card() }); await add(p + '1', 'short', { point: 'pt_' + p, card: card() }); }
  const ctx = await startSession('M'), d = await db();
  const a = await recordAttempt(ctx, (await d.get('items', 'x1'))!, 'r', 3, mark(0), 1);
  expect(ctx.retry).toHaveLength(1);
  const missed = memory(await cardOf('x'));
  await recordAttempt(await startSession('M'), (await d.get('items', 'y1'))!, 'r', 3, mark(1), 1);
  const up = await applyRemark(a, mark(1));
  expect(up).toMatchObject({ score: 1, firstScore: 0 });
  expect(memory(await cardOf('x'))).not.toEqual(missed);
  expect(memory(await cardOf('x'))).toEqual(memory(await cardOf('y')));
  expect(await cardOf('x1')).toEqual(await cardOf('x'));
  expect(ctx.retry).toHaveLength(0); // not asked again this session
  await applyRemark(up, mark(0));
  expect(memory(await cardOf('x'))).toEqual(missed); // and down again
});

it('a mark with the same grade, or on a same-session retry, leaves the date alone', async () => {
  const q = await add('g'), ctx = await startSession('M');
  const a = await recordAttempt(ctx, q, 'r', 3, mark(0.25), 1), was = await cardOf('g');
  await applyRemark(a, mark(0.4));
  expect(await cardOf('g')).toEqual(was);
  const again = await recordAttempt(ctx, (await (await db()).get('items', 'g'))!, 'r', 3, mark(0), 1);
  expect(again.retry).toBe(true);
  await applyRemark(again, mark(1));
  expect(await cardOf('g')).toEqual(was);
});

it('a disputed miss on any question counts as half right, and still does when the schedule is rebuilt', async () => {
  const d = await db();
  for (const type of ['cloze', 'mcq', 'multi', 'order', 'number', 'short']) {
    const a = await recordAttempt(await startSession('M'), await add('d_' + type, type), 'r', 3, mark(0), 1);
    await recordAttempt(await startSession('M'), await add('h_' + type, type), 'r', 3, mark(0.5), 1);
    await disputeMark(a, 'why');
    expect(memory(await cardOf('d_' + type))).toEqual(memory(await cardOf('h_' + type)));
    const q = (await d.get('items', 'd_' + type))!;
    expect(memory(groupCard([q], new Map([[q.id, await d.getAllFromIndex('attempts', 'byItem', q.id)]])))).toEqual(memory(q.card));
  }
});

it('a re-mark after the point has been answered again counts every answer', async () => {
  const d = await db(), q = await add('later');
  const a = await recordAttempt(await startSession('M'), q, 'r', 3, mark(0), 1);
  await recordAttempt(await startSession('M'), (await d.get('items', 'later'))!, 'r', 3, mark(1), 1);
  await applyRemark(a, mark(1));
  const now = (await d.get('items', 'later'))!;
  expect(now.card.reps).toBe(2);
  expect(memory(now.card)).toEqual(memory(groupCard([now], new Map([['later', await d.getAllFromIndex('attempts', 'byItem', 'later')]]))));
});

it('on start, dates left by an old mark are put right once, and other schedules are not touched', async () => {
  const d = await db();
  for (const id of ['old', 'other']) {
    const q = await add(id);
    const a = await recordAttempt(await startSession('M'), q, 'r', 3, mark(0), 1);
    const stale = await cardOf(id);
    await d.put('attempts', { ...a, score: 1, mark: mark(1), disputed: false, markedAt: Date.now() });
    await d.put('disputes', { id: 'dp_' + id, attemptId: a.id, itemId: id, moduleId: 'M', at: Date.now(), reason: '', originalScore: 0, status: 'accepted' });
    await d.put('items', { ...q, seenCount: 1, card: id === 'old' ? stale : { ...stale, stability: 9 } });
  }
  expect(await mendRemarked()).toBe(1);
  expect((await cardOf('old')).stability).toBeGreaterThan(2);
  expect((await cardOf('other')).stability).toBe(9);
  expect(await mendRemarked()).toBe(0);
});
