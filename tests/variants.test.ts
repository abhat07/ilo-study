import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { setBackend, StuckError } from '../src/ai/client';
import { foldRepeats } from '../src/learn/dedupe';
import { writeMissing, writeSiblings, writeVariants } from '../src/learn/variants';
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

describe('a second question for a missed step', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  afterEach(() => setBackend(undefined as any));
  const setup = async (...items: Item[]) => {
    const d = await db();
    await d.put('chunks', { id: 'c1', moduleId: 'M', text: PASSAGE } as any);
    for (const i of items) await d.put('items', i);
    return d;
  };
  const lesson = (id: string, pointIndex: number, p: Partial<Item> = {}) => item({ id, sectionId: 'S', pointIndex, kind: 'point', lectureId: 'L', cacheKey: `learn|S|${pointIndex}|${id}`, ...p });

  it('is added beside the original on its schedule, only for a missed step with one question', async () => {
    const d = await setup(lesson('one', 0), lesson('two', 1), lesson('twoB', 1), lesson('ok', 2));
    for (const [id, s] of [['one', 0.3], ['two', 0.3], ['ok', 0.7]] as const) await d.put('attempts', att(id, 10, s));
    setBackend(async (c: any) => (c.purpose === 'variant check' ? { working: '', correct: true } : { question: fresh }));
    expect(await writeSiblings('M')).toBe(1);
    const made = (await d.getAll('items')).find((i) => i.cacheKey.startsWith('sibling|'))!;
    expect(made).toMatchObject({ point: 'st_S_0', seenCount: 0, status: 'active', answer: '40' });
    expect(made.sectionId).toBeUndefined(); // the finished lesson isn't reopened
    const orig = (await d.get('items', 'one'))!;
    expect(orig.status).toBe('active');
    expect(String(made.card.due)).toBe(String(orig.card.due));
    expect(await writeSiblings('M')).toBe(0); // it has two now
    // the repeat check never sees it, whatever the model says
    const seen: string[] = [];
    setBackend(async (c: any) => { seen.push(c.user); return { groups: [[1, 2, 3, 4, 5]] }; });
    await foldRepeats('M');
    expect(seen.join()).not.toContain('5 templates');
    expect((await d.get('items', made.id))!.status).toBe('active');
  });

  it("one that doesn't check out is not used, and isn't tried again until another miss", async () => {
    const d = await setup(lesson('one', 0));
    await d.put('attempts', att('one', 10, 0.3));
    let calls = 0;
    setBackend(async (c: any) => (c.purpose === 'variant check' ? { working: '', correct: false } : (calls++, { question: fresh })));
    expect(await writeSiblings('M')).toBe(0);
    expect(await writeSiblings('M')).toBe(0);
    expect(calls).toBe(1);
    await d.put('attempts', att('one', Date.now() + 1000, 0.3));
    await writeSiblings('M');
    expect(calls).toBe(2);
  });
});

describe('a written question for every subtopic', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  afterEach(() => setBackend(undefined as any));
  const written = { ...fresh, type: 'short', prompt: 'Explain why copies double.', answer: 'Each strand is a template.', rubric: [{ point: 'both strands', marks: 1 }] };
  const setup = async () => {
    const d = await db();
    const step = (k: number) => ({ text: `step ${k}`, quote: 'the number of copies doubles every cycle', chunkId: 'c1' });
    await d.put('chunks', { id: 'c1', moduleId: 'M', text: PASSAGE } as any);
    await d.put('lectures', { id: 'L', moduleId: 'M', number: 1, iloIds: ['O1'] } as any);
    await d.put('sections', { id: 'S', moduleId: 'M', lectureId: 'L', iloId: 'O1', order: 0, points: [0, 1, 2, 3, 4].map(step), itemIds: ['quick', 'has'] } as any);
    await d.put('items', item({ id: 'quick', type: 'mcq', sectionId: 'S', pointIndex: 0, lectureId: 'L', cacheKey: 'learn|S|1|0' }));
    await d.put('items', item({ id: 'has', type: 'short', sectionId: 'S', pointIndex: 3, lectureId: 'L', seenCount: 0, cacheKey: 'learn|S|1|1' }));
    return d;
  };

  it('is added only where there is none, on the subtopic\'s schedule and outside the lesson', async () => {
    const d = await setup();
    setBackend(async (c: any) => (c.purpose === 'variant check' ? { working: '', correct: true } : { question: written, step: 1 }));
    expect(await writeMissing('M')).toBe(1);
    const made = (await d.getAll('items')).find((i) => i.cacheKey.startsWith('written|'))!;
    expect(made).toMatchObject({ type: 'short', point: 'st_S_1', seenCount: 0, status: 'active', lectureId: 'L' });
    expect(made.sectionId).toBeUndefined();
    expect(String(made.card.due)).toBe(String((await d.get('items', 'quick'))!.card.due));
    expect((await d.get('sections', 'S'))!.itemIds).toEqual(['quick', 'has']);
    expect(await writeMissing('M')).toBe(0);
  });

  it('one that gets no reply is left for next time and the others are still written', async () => {
    const d = await setup();
    await d.delete('items', 'has'); // now both subtopics need one
    let asked = 0;
    setBackend(async (c: any) => {
      if (c.purpose === 'variant check') return { working: '', correct: true };
      if (!asked++) throw new StuckError('no reply');
      return { question: written, step: Number(/STEPS:\n(\d+)/.exec(c.user)![1]) };
    });
    expect(await writeMissing('M')).toBe(1);
    expect(await writeMissing('M')).toBe(1);
  });

  it('a quick question, a step outside the subtopic or a wrong answer key is not used', async () => {
    const d = await setup();
    for (const [question, step, correct] of [[fresh, 1, true], [written, 3, true], [written, 1, false]] as const) {
      setBackend(async (c: any) => (c.purpose === 'variant check' ? { working: '', correct } : { question, step }));
      expect(await writeMissing('M')).toBe(0);
    }
    expect((await d.getAll('items')).length).toBe(2);
  });
});
