import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { covered, reviewable } from '../src/learn/points';
import { markRead } from '../src/learn/progress';
import { db } from '../src/db';
import type { Item } from '../src/types';

const q = (p: Partial<Item>) => ({ seenCount: 0, iloIds: [], ...p }) as Item;

describe('review only asks new questions from lectures you have started', () => {
  const sections = [{ id: 'L1|a', lectureId: 'L1' }, { id: 'L5|e', lectureId: 'L5' }];
  const lectures = [{ id: 'L1', iloIds: ['a'] }, { id: 'L5', iloIds: ['e'] }];
  const ok = covered(sections, lectures, new Set(['L1|a']));
  it('keeps new questions from a started lecture', () => expect(ok(q({ lectureId: 'L1' }))).toBe(true));
  it('drops new questions from a lecture not started', () => expect(ok(q({ lectureId: 'L5' }))).toBe(false));
  it('holds questions answered early, before their lecture', () => expect(ok(q({ lectureId: 'L5', seenCount: 2 }))).toBe(false));
  it('with no lecture, goes by its ILOs', () => {
    expect(ok(q({ iloIds: ['a'] }))).toBe(true);
    expect(ok(q({ iloIds: ['a', 'e'] }))).toBe(false);
  });
});

it("a started lecture's other sections stay out of review until you open them, even if already answered", async () => {
  const d = await db();
  await d.put('lectures', { id: 'L4', moduleId: 'M', iloIds: ['a', 'b'] } as any);
  for (const [id, readTo] of [['L4|a', 1], ['L4|b', undefined]] as const) await d.put('sections', { id, moduleId: 'M', lectureId: 'L4', iloId: id.slice(3), points: [{ text: 't' }, { text: 'u' }], itemIds: [], readTo } as any);
  const joined = q({ id: 'j', moduleId: 'M', iloIds: ['b'], point: 'st_L4|b_1', seenCount: 1, cacheKey: '' });
  const leaked = q({ id: 'k', moduleId: 'M', iloIds: ['b'], lectureId: 'L4', sectionId: 'L4|b', pointIndex: 0, seenCount: 1, cacheKey: '' });
  const read = q({ id: 'r', moduleId: 'M', iloIds: ['a'], lectureId: 'L4', sectionId: 'L4|a', pointIndex: 0, seenCount: 1, cacheKey: '' });
  for (const i of [joined, leaked, read]) await d.put('items', i);
  const asked = async () => [joined, leaked, read].filter(await reviewable()).map((i) => i.id);
  expect(await asked()).toEqual(['r']);
  await markRead('L4|b', 0);
  expect(await asked()).toEqual(['j', 'k', 'r']);
});
