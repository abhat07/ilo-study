import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { setBackend } from '../src/ai/client';
import { fold, foldRepeats } from '../src/learn/dedupe';
import { newCard } from '../src/engine/scheduler';
import { mergeSnapshots } from '../src/sync/merge';
import type { Attempt, Item } from '../src/types';

const T0 = 1_800_000_000_000;
const item = (p: Partial<Item>): Item => ({
  id: 'q', moduleId: 'M', iloIds: ['O1'], type: 'short', level: 2, transfer: false, prompt: 'Why is lab E. coli safe?', options: [], correctIndex: 0, distractorWhy: [],
  answer: 'K-12 lacks virulence factors.', acceptedAnswers: [], steps: [], explanation: '', rubric: [{ point: 'No virulence factors', marks: 1 }],
  elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '', source: { chunkId: '', fileName: 'x', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' },
  cacheKey: 'k', model: 'm', createdAt: T0, status: 'active', card: newCard(new Date(T0)), seenCount: 0, ...p,
});
const att = (id: string, itemId: string, at: number): Attempt => ({
  id, itemId, moduleId: 'M', iloIds: ['O1'], sessionId: 's', at, confidence: 3, response: 'r', score: 1, firstExposure: false, transfer: false, level: 2, durationMs: 1, mark: {} as any,
});

describe('repeat questions', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  afterEach(() => setBackend(undefined as any));

  it('keeps the most-answered copy, retires the rest, and takes on their answers', () => {
    const byItem = new Map([['a', [att('1', 'a', T0 + 1)]], ['b', [att('2', 'b', T0 + 2), att('3', 'b', T0 + 3)]]]);
    const [keep, gone] = fold([item({ id: 'a', seenCount: 1 }), item({ id: 'b', seenCount: 2 })], byItem);
    expect(keep.id).toBe('b');
    expect(keep.mergedFrom).toEqual(['a']);
    expect(keep.seenCount).toBe(3);
    expect(keep.card.reps).toBe(3);
    expect(gone).toMatchObject({ id: 'a', status: 'retired' });
  });

  it('sync keeps the folded history instead of rebuilding from one question', () => {
    const [keep] = fold([item({ id: 'a', seenCount: 1 }), item({ id: 'b', seenCount: 1 })], new Map([['a', [att('1', 'a', T0 + 1)]], ['b', [att('2', 'b', T0 + 2)]]]));
    const snap = (items: Item[], attempts: Attempt[]) => ({ app: 'ilo-study', v: 1, at: T0, stores: { items, attempts } }) as any;
    const merged = mergeSnapshots(snap([keep], [att('1', 'a', T0 + 1), att('2', 'b', T0 + 2)]), snap([item({ id: keep.id, seenCount: 1 })], []));
    const k = merged.stores.items.find((i: Item) => i.id === keep.id)!;
    expect(k.seenCount).toBe(2);
    expect(k.mergedFrom).toEqual(keep.mergedFrom);
  });

  it('only folds same-format same-level groups, never past-paper questions, and checks each ILO once', async () => {
    const d = await db();
    await d.put('items', item({ id: 'a' }));
    await d.put('items', item({ id: 'b', prompt: 'Explain why K-12 is safe.' }));
    await d.put('items', item({ id: 'c', type: 'mcq', prompt: 'Which strain is safe?' }));
    await d.put('items', item({ id: 'p', paper: { id: 'x', label: 'GEN 2025 Q1', figs: [] } }));
    let calls = 0;
    setBackend(async (c) => { calls++; expect(c.user).not.toMatch(/GEN 2025/); return { groups: [[1, 2, 3]] }; });
    expect(await foldRepeats('M')).toBe(1);
    expect((await d.get('items', 'b'))!.status).toBe('retired');
    expect((await d.get('items', 'c'))!.status).toBe('active');
    expect((await d.get('items', 'p'))!.status).toBe('active');
    expect(await foldRepeats('M')).toBeNull();
    expect(calls).toBe(1);
  });
});
