import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { setBackend } from '../src/ai/client';
import { auditQuestions } from '../src/learn/audit';
import { newCard } from '../src/engine/scheduler';
import type { Item } from '../src/types';

const item = (p: Partial<Item>): Item => ({
  id: 'q', moduleId: 'M', iloIds: ['O1'], type: 'cloze', level: 1, transfer: false, prompt: 'some changes are ____ okay', options: [], correctIndex: 0, distractorWhy: [],
  answer: 'conservative', acceptedAnswers: [], steps: [], explanation: '', rubric: [],
  elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '', source: { chunkId: '', fileName: 'x', locator: { kind: 'page', page: 1 }, quote: 'conservative changes swap in a similar amino acid', chunkHash: '' },
  cacheKey: 'k', model: 'm', createdAt: 1, status: 'active', card: newCard(), seenCount: 2, ...p,
});

describe('quality check of older questions', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  afterEach(() => setBackend(undefined as any));

  it('rewrites lecture-dependent questions to stand alone, retires the unsalvageable, and checks each once', async () => {
    const d = await db();
    await d.put('items', item({ id: 'a' }));
    await d.put('items', item({ id: 'b', prompt: 'They act as the ____ scissors of the toolkit.', answer: 'molecular' }));
    await d.put('items', item({ id: 'c', prompt: 'Restriction enzymes cut DNA at specific ____.', answer: 'sequences', rubric: [{ point: 'Sketch of the cut site', marks: 1 }, { point: 'Sticky ends', marks: 1 }] }));
    await d.put('items', item({ id: 'p', prompt: 'past paper', paper: { id: 'x', label: 'GEN', figs: [] } }));
    let calls = 0;
    setBackend(async () => {
      calls++;
      return {
        questions: [
          { n: 1, action: 'fix', prompt: 'A missense mutation replacing lysine with arginine, which has similar properties, is a ____ change.', answer: '', accepted_answers: [], options: [] },
          { n: 2, action: 'retire', prompt: '', answer: '', accepted_answers: [], options: [] },
        ],
      };
    });
    expect(await auditQuestions('M')).toBe(2);
    const [a, b, c, p] = await Promise.all(['a', 'b', 'c', 'p'].map((id) => d.get('items', id)));
    expect(a!.prompt).toMatch(/lysine with arginine/);
    expect(a!.answer).toBe('conservative');
    expect(a!.seenCount).toBe(2); // its answers still count
    expect(b!.status).toBe('retired');
    expect(c!.prompt).toBe('Restriction enzymes cut DNA at specific ____.');
    expect(c!.rubric.map((r) => r.point)).toEqual(['Sticky ends']); // no drawing box, so no drawing mark
    expect([a, b, c].every((x) => x!.qualityChecked)).toBe(true);
    expect(p!.qualityChecked).toBeUndefined(); // past papers are left alone
    expect(await auditQuestions('M')).toBeNull();
    expect(calls).toBe(1);
  });

  it('a cloze fix without exactly one blank is not applied', async () => {
    const d = await db();
    await d.put('items', item({ id: 'a' }));
    setBackend(async () => ({ questions: [{ n: 1, action: 'fix', prompt: 'No blank here.', answer: '', accepted_answers: [], options: [] }] }));
    expect(await auditQuestions('M')).toBe(0);
    expect((await d.get('items', 'a'))!.prompt).toBe('some changes are ____ okay');
  });
});
