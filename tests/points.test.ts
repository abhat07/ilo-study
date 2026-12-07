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
    await d.put('attempts', att('2', 'b', T0 + 2));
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
