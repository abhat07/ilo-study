import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { setBackend } from '../src/ai/client';
import { newCard } from '../src/engine/scheduler';
import { syncOnce } from '../src/sync/sync';
import { MemoryRemote } from '../src/sync/remote';
import { RefusedError } from '../src/ai/client';
import { listGaps } from '../src/learn/gaps';
import { DRY_PREFIX, examProblem, writeExamStock, type ExamOut } from '../src/learn/examStock';

const PASSAGE = 'Taq polymerase adds a single adenine to the 3 prime end of each strand, which is why TA cloning works with its products.';
const q = (over: Partial<ExamOut> = {}): ExamOut => ({
  prompt: 'Which TWO of the following statements about Taq polymerase are correct?', options: ['adds an adenine', 'has no proofreading', 'needs no primer', 'reads RNA well', 'works best at 37'],
  right: [0, 1], why: ['a', 'b', 'c', 'd', 'e'], step: 0, passage_id: 'p1', source_quote: 'adds a single adenine to the 3 prime end of each strand', explanation: 'x', transfer: false, ...over,
});

describe('exam questions for MCQ practice', () => {
  beforeEach(async () => {
    (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); vi.spyOn(console, 'warn').mockImplementation(() => {});
    const d = await db();
    await d.put('modules', { id: 'M', name: 'Mod', short: 'M' } as any);
    await d.put('files', { id: 'f', moduleId: 'M', name: 'a.pdf', kind: 'pdf', status: 'active' } as any);
    await d.put('chunks', { id: 'c', moduleId: 'M', fileId: 'f', fileName: 'a.pdf', locator: { kind: 'page', page: 1 }, text: PASSAGE, status: 'active', iloIds: ['I'], hash: 'h' } as any);
    await d.put('lectures', { id: 'L', moduleId: 'M', number: 1, title: 'PCR', fileIds: ['f'], iloIds: ['I'] } as any);
    await d.put('sections', { id: 'S', moduleId: 'M', lectureId: 'L', iloId: 'I', points: Array.from({ length: 6 }, (_, k) => ({ text: 'step ' + k, label: 'l' + k, chunkId: 'c' })), itemIds: [], readTo: 1 } as any);
    await d.put('items', { id: 'seen', moduleId: 'M', iloIds: ['I'], type: 'cloze', status: 'active', seenCount: 1, sectionId: 'S', pointIndex: 0, cacheKey: 'learn|S', card: newCard(), options: [], prompt: 'p' } as any);
  });
  afterEach(() => { setBackend(undefined as any); vi.restoreAllMocks(); });

  it('keeps only those whose key a blind second reading agrees with, held out of review', async () => {
    const asked: string[] = [];
    const v = (n: number, over = {}) => ({ n, working: '', right: [1, 0], clear: true, giveaway: false, easy: false, repeat: false, ...over });
    setBackend(async (c: any) => {
      asked.push(c.user);
      if (asked.length > 2) return { questions: [] };
      return c.purpose === 'exam questions'
        ? { questions: [q(), q({ prompt: 'B: which TWO?' }), q({ prompt: 'C: which TWO?' }), q({ prompt: 'D: which TWO?' }), q({ prompt: 'E: which TWO?', step: 5 }), q({ prompt: 'F: which TWO?' }), q({ prompt: 'G: which TWO?' })] }
        : { questions: [v(1), v(2, { right: [0, 2] }), v(3, { clear: false }), v(4, { giveaway: true }), v(5, { repeat: true }), v(6, { easy: true })] };
    });
    expect(await writeExamStock('M')).toBe(1);
    expect(asked).toHaveLength(2); // only one was usable, so it doesn't spend another batch on the lecture this run
    const made = (await (await db()).getAll('items')).filter((i) => i.id !== 'seen');
    expect(made).toMatchObject([{ status: 'exam', type: 'multi', correctIndices: [0, 1], point: 'st_S_0', lectureId: 'L', seenCount: 0 }]);
    expect(asked[0]).toContain('step 2'); expect(asked[0]).not.toContain('step 3'); // only the subtopic you've answered
    expect(asked[1]).not.toMatch(/right|\[0,1\]/); // the checker never sees the key
  });

  it('leaves a used-up lecture alone while a full paper is left, until more of it is learned', async () => {
    let d = await db();
    const ask = vi.fn(async () => ({ questions: [] }));
    for (let i = 0; i < 20; i++) await d.put('items', { id: 'x' + i, moduleId: 'M', lectureId: 'L', iloIds: ['I'], type: 'mcq', status: 'exam', seenCount: 0, point: 'st_S_0', cacheKey: 'exam|' + i, card: newCard(), options: [], prompt: 'x' + i } as any);
    // a sync works out what's been seen from the answers
    await d.put('attempts', { id: 'a', itemId: 'seen', moduleId: 'M', iloIds: ['I'], sessionId: 's', at: 1, confidence: 3, score: 1, response: 'x', firstExposure: true, transfer: false, level: 1, durationMs: 1, mark: { by: 'auto', score: 1, reasoning: '' } } as any);
    setBackend(ask);
    await writeExamStock('M');
    const remote = new MemoryRemote();
    await syncOnce(remote, 'Mac');
    (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); // each run starts from an empty database and the synced copy
    await syncOnce(remote, 'Mac');
    await writeExamStock('M');
    expect(ask).toHaveBeenCalledTimes(1); // the second run remembers
    d = await db();
    expect((await d.get('items', 'seen'))!.seenCount).toBe(1);
    await d.put('sections', { ...(await d.get('sections', 'S'))!, readTo: 5 });
    await d.put('items', { ...(await d.get('items', 'seen'))!, id: 'seen2', pointIndex: 4 });
    await writeExamStock('M');
    expect(ask).toHaveBeenCalledTimes(2);
    await d.delete('items', 'x0'); // under a full paper: tried again
    await writeExamStock('M');
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it("writes nothing on a lecture you haven't started, though review has touched its subtopic", async () => {
    const d = await db(), seen = (await d.get('items', 'seen'))!;
    await d.put('items', { ...seen, sectionId: undefined, pointIndex: undefined, point: 'st_S_0' });
    await d.put('sections', { ...(await d.get('sections', 'S'))!, readTo: undefined });
    const ask = vi.fn(async () => ({ questions: [] }));
    setBackend(ask);
    expect(await writeExamStock('M')).toBe(0);
    expect(ask).not.toHaveBeenCalled();
  });

  it('a declined check is listed, never recorded as a used-up lecture', async () => {
    setBackend(async (c: any) => { if (c.purpose === 'exam check') throw new RefusedError('declined'); return { questions: [q()] }; });
    expect(await writeExamStock('M')).toBe(0);
    expect(Object.keys(await listGaps())).toEqual(['exam|L']);
    expect((await (await db()).getAllKeys('kv')).filter((k) => String(k).startsWith(DRY_PREFIX))).toEqual([]);
  });

  it('rejects a broken question', () => {
    expect(examProblem(q(), PASSAGE)).toBeNull();
    expect(examProblem(q({ right: [0] }), PASSAGE)).toMatch(/different number/);
    expect(examProblem(q({ options: ['a', 'b', 'c', 'd'] }), PASSAGE)).toMatch(/5 different/);
    expect(examProblem(q({ options: ['adds one adenine to every 3 prime end', 'cannot proofread the strand it makes', 'no primer', 'reads RNA', 'at 37'] }), PASSAGE)).toMatch(/longer/);
    const reasons = { options: ['adds A, so it fits', 'adds T, so it fits', 'needs no primer', 'reads RNA only', 'stops at 37 °C'] };
    expect(examProblem(q(reasons), PASSAGE)).toMatch(/explain themselves/);
    expect(examProblem(q({ ...reasons, prompt: 'Which TWO give the result and the reason for it?' }), PASSAGE)).toBeNull();
    expect(examProblem(q({ source_quote: 'never said in the lecture at all by anyone' }), PASSAGE)).toMatch(/quote/);
  });
});
