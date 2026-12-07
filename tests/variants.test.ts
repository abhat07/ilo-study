import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { setBackend } from '../src/ai/client';
import { writeVariants } from '../src/learn/variants';
import { newCard, review } from '../src/engine/scheduler';
import type { Attempt, Item } from '../src/types';

const PASSAGE = 'In PCR the number of copies doubles every cycle, so after n cycles one template gives two to the power n copies.';
const item = (p: Partial<Item>): Item => ({
  id: 'q', moduleId: 'M', iloIds: ['O1'], type: 'number', level: 2, transfer: true, prompt: 'Starting from 3 templates, how many copies after 4 cycles?', options: [], correctIndex: 0, distractorWhy: [],
  answer: '48', acceptedAnswers: [], steps: [], explanation: '3 x 2^4 = 48', rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
  source: { chunkId: 'c1', fileName: 'x', locator: { kind: 'page', page: 1 }, quote: 'the number of copies doubles every cycle', chunkHash: '' },
  cacheKey: 'context|S|1|0', model: 'm', createdAt: 1, status: 'active', card: review(newCard(new Date(1)), 1, 3, new Date(5)), seenCount: 1, ...p,
});
const att = (itemId: string, at: number, score: number): Attempt => ({
  id: itemId + at, itemId, moduleId: 'M', iloIds: ['O1'], sessionId: 's', at, confidence: 3, response: 'r', score, firstExposure: false, transfer: true, level: 2, durationMs: 1, mark: {} as any,
});
const fresh = {
  type: 'number', transfer: true, prompt: 'Starting from 5 templates, how many copies after 3 cycles?', options: [], correct_index: 0, correct_indices: [], option_explanations: [],
  answer: '40', accepted_answers: [], steps: [], explanation: '5 x 2^3 = 40', rubric: [], elaboration_prompt: '', elaboration_answer: '', source_quote: 'the number of copies doubles every cycle', beyond_materials: '',
};

describe('fresh data for data and context questions', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  afterEach(() => setBackend(undefined as any));

  it('once answered right, a new version replaces it, keeping its answers and schedule; wrong or tried ones wait', async () => {
    const d = await db();
    await d.put('chunks', { id: 'c1', moduleId: 'M', text: PASSAGE } as any);
    const q = item({ id: 'q' });
    await d.put('items', q);
    await d.put('items', item({ id: 'w' })); // got it wrong last time
    await d.put('items', item({ id: 'plain', type: 'short', transfer: false, cacheKey: 'learn|S|1|0' })); // not a data question
    await d.put('attempts', att('q', 10, 1));
    await d.put('attempts', att('w', 10, 1));
    await d.put('attempts', att('w', 11, 0));
    await d.put('attempts', att('plain', 10, 1));
    let calls = 0;
    setBackend(async (c: any) => (c.purpose === 'variant check' ? { working: '', correct: true } : (calls++, { question: fresh })));
    expect(await writeVariants('M')).toBe(1);
    expect(calls).toBe(1);
    const all = await d.getAll('items');
    const v = all.find((i) => i.mergedFrom?.includes('q'))!;
    expect(v.prompt).toMatch(/5 templates/);
    expect(v.answer).toBe('40');
    expect(v.seenCount).toBe(1);
    expect(String(v.card.due)).toBe(String(q.card.due));
    expect((await d.get('items', 'q'))!.status).toBe('retired');
    expect(await writeVariants('M')).toBe(0); // the new version hasn't been answered yet
  });

  it("a new version that doesn't check out is not used, and isn't retried until the next right answer", async () => {
    const d = await db();
    await d.put('chunks', { id: 'c1', moduleId: 'M', text: PASSAGE } as any);
    await d.put('items', item({ id: 'q' }));
    await d.put('attempts', att('q', 10, 1));
    let calls = 0;
    setBackend(async () => { calls++; return { question: { ...fresh, source_quote: 'not in the passage at all' } }; });
    expect(await writeVariants('M')).toBe(0);
    expect(await writeVariants('M')).toBe(0);
    expect(calls).toBe(1);
    expect((await d.get('items', 'q'))!.status).toBe('active');
  });

  it('a new version whose answer key the checker gets differently is not used; the original stays', async () => {
    const d = await db();
    await d.put('chunks', { id: 'c1', moduleId: 'M', text: PASSAGE } as any);
    await d.put('items', item({ id: 'q' }));
    await d.put('attempts', att('q', 10, 1));
    setBackend(async (c: any) => (c.purpose === 'variant check' ? { working: '5 x 2^3 = 40, not 30', correct: false } : { question: { ...fresh, answer: '30' } }));
    expect(await writeVariants('M')).toBe(0);
    expect((await d.get('items', 'q'))!.status).toBe('active');
    expect((await d.getAll('items')).length).toBe(1);
  });
});
