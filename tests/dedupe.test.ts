import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { setBackend } from '../src/ai/client';
import { fold, foldRepeats } from '../src/learn/dedupe';
import { newCard } from '../src/engine/scheduler';
import { mergeSnapshots } from '../src/sync/merge';
import { applySnapshot } from '../src/sync/sync';
import { orSkip, RefusedError } from '../src/ai/client';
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

  it("sync keeps the write-ahead computer's edits, and the app's answers and schedule", async () => {
    const answers = [att('1', 'a', T0 + 1), att('2', 'a', T0 + 2), att('3', 'a', T0 + 3)];
    const snap = (items: Item[]) => ({ app: 'ilo-study', v: 1, at: T0, stores: { items, attempts: answers } }) as any;
    const app = item({ id: 'a', seenCount: 3, card: { ...newCard(new Date(T0)), reps: 3 } });
    const writer = item({ id: 'a', seenCount: 2, prompt: 'Rewritten to stand alone.', qualityChecked: true, drawingFree: true, editedAt: T0 + 5 });
    for (const [x, y] of [[app, writer], [writer, app]]) {
      const m = mergeSnapshots(snap([x]), snap([y])).stores.items[0] as Item;
      expect(m.prompt).toBe('Rewritten to stand alone.');
      expect(m.qualityChecked).toBe(true);
      expect(m.drawingFree).toBe(true);
      expect(m.seenCount).toBe(3);
    }
    // the app's copy takes the edit too, keeping its own answers
    const d = await db();
    await d.put('items', item({ id: 'a', seenCount: 3, card: { ...newCard(new Date(T0)), reps: 3 } }));
    await applySnapshot(mergeSnapshots(snap([{ ...writer, seenCount: 3 }]), snap([])));
    const a = (await d.get('items', 'a'))!;
    expect(a.prompt).toBe('Rewritten to stand alone.');
    expect(a.drawingFree).toBe(true);
    expect(a.card.reps).toBe(3);
  });

  it('a batch the model declines counts as looked at, and anything else still fails', async () => {
    expect(await orSkip(Promise.reject(new RefusedError('declined')), { groups: [] })).toEqual({ groups: [] });
    await expect(orSkip(Promise.reject(new Error('network')), { groups: [] })).rejects.toThrow('network');
    const d = await db();
    await d.put('items', item({ id: 'a' }));
    await d.put('items', item({ id: 'b', prompt: 'Explain why K-12 is safe.' }));
    setBackend(async () => { throw new RefusedError('declined'); });
    expect(await foldRepeats('M')).toBe(0);
    expect((await d.get('items', 'a'))!.dupChecked).toBe(true);
  });

  it("a rewritten lesson's questions are never retired as duplicates, and ones retired that way come back", () => {
    const snap = (items: Item[], sections: any[] = []) => ({ app: 'ilo-study', v: 1, at: T0, stores: { items, attempts: [], sections, ilos: [{ id: 'O1', moduleId: 'M' }] } }) as any;
    // the old way: a rewrite reused learn|section|n, so the newer write looked like another device's duplicate
    const first = item({ id: 'old', cacheKey: 'learn|s1|0', createdAt: T0, sectionId: 's1', status: 'retired', flagReason: 'Lesson rewritten' });
    const again = item({ id: 'new', cacheKey: 'learn|s1|0', createdAt: T0 + 5 * 60_000, sectionId: 's1' });
    const section = { id: 's1', moduleId: 'M', lectureId: 'L', iloId: 'O1', order: 0, title: '', intro: '', points: [], itemIds: ['new'], chunkIds: [], updatedAt: T0 };
    const m = mergeSnapshots(snap([first], [section]), snap([again], [section])).stores.items as Item[];
    expect(m.find((i) => i.id === 'new')!.status).toBe('active');
    // one already retired by the old check is restored (it's in a lesson of a live ILO)
    const hit = { ...again, status: 'retired' as const, flagReason: 'Duplicate generated on another device' };
    const r = mergeSnapshots(snap([hit], [section]), snap([hit], [section])).stores.items as Item[];
    expect(r[0]).toMatchObject({ status: 'active', flagReason: undefined });
    // but not one whose lesson's ILO was removed
    const gone = mergeSnapshots(snap([hit], [{ ...section, iloId: 'O9' }]), snap([], [])).stores.items as Item[];
    expect(gone[0].status).toBe('retired');
  });
});
