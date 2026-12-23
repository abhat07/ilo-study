import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { setBackend } from '../src/ai/client';
import { auditQuestions, auditRubrics } from '../src/learn/audit';
import { dataText } from '../src/engine/itemText';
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
    await d.put('items', item({ id: 'c', prompt: 'Restriction enzymes cut DNA at specific ____.', answer: 'sequences', rubric: [{ point: 'Sticky ends', marks: 1 }] }));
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
    expect(c!.rubric.map((r) => r.point)).toEqual(['Sticky ends']);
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

describe('marking point check', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  afterEach(() => setBackend(undefined as any));

  it('checks quality-checked short items, drops only valid points, and checks each once', async () => {
    const d = await db();
    const points = [{ point: 'State the result', marks: 1 }, { point: 'Explain the cause', marks: 1 }, { point: 'Give the consequence', marks: 1 }];
    await d.put('items', item({ id: 'a', type: 'short', qualityChecked: true, rubric: points }));
    setBackend(async () => ({ questions: [{ n: 1, drop: [2, 2, 99], prompt: 'Ignored rewrite' }] }));
    expect(await auditRubrics('M')).toBe(1);
    const a = (await d.get('items', 'a'))!;
    expect(a.rubric.map((p) => p.point)).toEqual(['State the result', 'Give the consequence']);
    expect(a.prompt).toBe('some changes are ____ okay');
    expect(a.rubricChecked).toBe(true);
    expect(await auditRubrics('M')).toBeNull();
  });

  it('ignores drops that empty the rubric and applies a valid rewording', async () => {
    const d = await db();
    await d.put('items', item({ id: 'a', type: 'short', rubric: [{ point: 'State the cause', marks: 1 }, { point: 'Explain the effect', marks: 1 }] }));
    setBackend(async () => ({ questions: [
      { n: 1, drop: [1, 2, 80], prompt: 'Explain the cause and effect.' },
    ] }));
    expect(await auditRubrics('M')).toBe(1);
    const a = (await d.get('items', 'a'))!;
    expect(a.rubric).toHaveLength(2);
    expect(a.prompt).toBe('Explain the cause and effect.');
    expect(a.guide).toBeUndefined();
  });

  it('a rewording that copies in the data shown with the question loses the copy', async () => {
    const d = await db();
    const data = { kind: 'table', title: 'Indels', hypothetical: true, columns: ['Site', 'Count'], rows: [['A', '3']], xLabel: '', yLabel: '' } as any;
    await d.put('items', item({ id: 'a', type: 'short', data, rubric: [{ point: 'State the cause', marks: 1 }] }));
    setBackend(async () => ({ questions: [{ n: 1, drop: [], prompt: `Explain the cause.\n\n${dataText(data)}` }] }));
    await auditRubrics('M');
    expect((await d.get('items', 'a'))!.prompt).toBe('Explain the cause.');
  });

  it('leaves paper, evidence and non-short items untouched and checks answered items first', async () => {
    const d = await db();
    const points = [{ point: 'State the result', marks: 1 }];
    await d.put('items', item({ id: 'a-new', type: 'short', prompt: 'NEW question', seenCount: 0, rubric: points }));
    await d.put('items', item({ id: 'answered', type: 'short', prompt: 'ANSWERED question', seenCount: 2, rubric: points }));
    await d.put('items', item({ id: 'paper', type: 'short', paper: { id: 'p', label: 'GEN', figs: [] }, rubric: points }));
    await d.put('items', item({ id: 'evidence', type: 'short', evidence: true, rubric: points }));
    await d.put('items', item({ id: 'mcq', type: 'mcq', rubric: points }));
    let firstQuestion = '';
    setBackend(async (request: any) => { firstQuestion = request.user; return { questions: [] }; });
    expect(await auditRubrics('M')).toBe(0);
    expect(firstQuestion.indexOf('QUESTION: ANSWERED question')).toBeLessThan(firstQuestion.indexOf('QUESTION: NEW question'));
    expect((await d.get('items', 'paper'))!.rubricChecked).toBeUndefined();
    expect((await d.get('items', 'evidence'))!.rubricChecked).toBeUndefined();
    expect((await d.get('items', 'mcq'))!.rubricChecked).toBeUndefined();
  });
});
