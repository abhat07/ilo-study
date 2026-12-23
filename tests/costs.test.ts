import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { saveConfirmedIlos } from '../src/ingest/pipeline';
import { monthKey, reserveSpend, setBackend } from '../src/ai/client';
import { earlyMark, markShortAI, markShortFast, remarkShortAI } from '../src/engine/marking';
import { newCard } from '../src/engine/scheduler';
import type { Chunk, Item, Module } from '../src/types';

const mod: Module = { id: 'M', short: 'AMB', name: 'Test', createdAt: 1, updatedAt: 1, iloStatus: 'confirmed' };
const chunk = (id: string): Chunk => ({
  id, moduleId: 'M', fileId: 'f', fileName: 'L1.pdf', locator: { kind: 'page', page: 1 }, text: 'x'.repeat(100), hash: id,
  ocr: false, iloIds: ['AMB-01'], mappedBy: 'ai', status: 'active', updatedAt: 1,
});

beforeEach(async () => {
  (globalThis as any).indexedDB = new IDBFactory();
  __resetDbForTests();
  const d = await db();
  await d.put('modules', mod);
  await d.put('chunks', chunk('c1'));
  await d.put('chunks', chunk('c2'));
});

const mapped = async () => (await (await db()).getAll('chunks')).map((c) => c.mappedBy);

describe('matching passages to ILOs is only paid for when the ILOs change', () => {
  const list = [{ text: 'Describe PCR', lecture: 'L1' }, { text: 'Explain Taq', lecture: 'L1' }];
  it('keeps the matching when the same list is confirmed again, reordered or relabelled', async () => {
    await saveConfirmedIlos('M', list);
    const d = await db();
    for (const c of await d.getAll('chunks')) await d.put('chunks', { ...c, mappedBy: 'ai' });
    await saveConfirmedIlos('M', [{ ...list[1], lecture: 'Lecture 1' }, list[0]]);
    expect(await mapped()).toEqual(['ai', 'ai']);
  });
  it('re-matches when an ILO is added or reworded', async () => {
    await saveConfirmedIlos('M', list);
    const d = await db();
    for (const c of await d.getAll('chunks')) await d.put('chunks', { ...c, mappedBy: 'ai' });
    await saveConfirmedIlos('M', [...list, { text: 'Compare cloning vectors', lecture: '' }]);
    expect(await mapped()).toEqual(['none', 'none']);
  });
});

/** The fake model (demo mode) and an online browser, with this test's own storage. */
function fakeBrowser(store: Record<string, string>) {
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = String(v)), removeItem: (k: string) => void delete store[k],
  });
  vi.stubGlobal('navigator', { onLine: true });
}

describe('the monthly spending limit', () => {
  beforeEach(() => fakeBrowser({ 'ilo.demo': '1', 'ilo.capGBP': '1' }));
  afterEach(() => vi.unstubAllGlobals());

  it('counts what was spent and what is in flight, and refuses a call that would go over', async () => {
    await (await db()).put('spend', {
      id: 'sp1', at: Date.now(), month: monthKey(), model: 'm', purpose: 'p', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costGBP: 0.9,
    });
    await expect(reserveSpend(0.11)).rejects.toMatchObject({ reason: 'cap-reached' });
    const release = await reserveSpend(0.05); // £0.95 with this call in flight
    await expect(reserveSpend(0.06)).rejects.toMatchObject({ reason: 'cap-reached' });
    release();
    (await reserveSpend(0.06))();
  });

  it('serialises simultaneous reservations so separate tabs cannot exceed the cap', async () => {
    const results = await Promise.allSettled([reserveSpend(0.6), reserveSpend(0.6)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
  });
});

describe('marking a written answer', () => {
  beforeEach(() => fakeBrowser({ 'ilo.demo': '1' }));
  afterEach(() => vi.unstubAllGlobals());

  const q: Item = {
    id: 'q1', moduleId: 'M', iloIds: ['AMB-01'], type: 'short', level: 2, transfer: false, prompt: 'Why does PCR need a heat-stable polymerase?',
    options: [], correctIndex: 0, distractorWhy: [], answer: 'Denaturation at 95 C would destroy a normal polymerase.', acceptedAnswers: [], steps: [],
    explanation: '', rubric: [{ point: 'survives 95 C denaturation', marks: 1 }], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
    source: { chunkId: 'c1', fileName: 'L1.pdf', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: 'c1' },
    cacheKey: 'k', model: 'm', createdAt: 1, status: 'active', card: newCard(new Date(1)), seenCount: 0,
  };

  it('pays once for the same answer, even retyped with other spacing and capitals', async () => {
    const first = await markShortAI(q, 'Taq survives the 95 C denaturation step');
    const again = await markShortAI(q, '  taq survives  the 95 c DENATURATION step ');
    expect(again).toEqual(first);
    expect(await (await db()).count('spend')).toBe(1);
    await markShortAI(q, 'Because it is from a hot spring bacterium');
    expect(await (await db()).count('spend')).toBe(2);
    await markShortAI({ ...q, rubric: [{ point: 'edited', marks: 1 }] }, 'Taq survives the 95 C denaturation step');
    expect(await (await db()).count('spend')).toBe(3); // the question changed: marked again
  });

  describe('cheaper marking: Haiku first, Sonnet only when needed', () => {
  const out = (confidence: string, got: number) => ({ marks_available: 2, marks_awarded: got, points: [], overall_reasoning: '', confidence, feedback: '' });
  afterEach(() => setBackend(undefined as any));
  it('a confident cheap mark is the only call', async () => {
    const calls: string[] = [];
    setBackend(async (c) => { calls.push(c.tier); return out('high', 1); });
    expect((await markShortAI(q, 'Taq is heat stable')).score).toBe(0.5);
    expect(calls).toEqual(['BULK']);
  });
  it('an unsure cheap mark is checked by the stronger marker, whose mark counts', async () => {
    const calls: string[] = [];
    setBackend(async (c) => { calls.push(c.tier); return c.tier === 'BULK' ? out('low', 0) : out('high', 2); });
    expect((await markShortAI(q, 'Taq comes from Thermus aquaticus')).score).toBe(1);
    expect(calls).toEqual(['BULK', 'MARK']);
  });
  it("an unsure mark shows at once; the stronger marker's check follows and is what a retyped answer gets", async () => {
    const seen: string[] = [];
    setBackend(async (c) => { seen.push(c.user); return c.tier === 'BULK' ? out('low', 0) : { ...out('high', 2), change_reason: 'It missed that you named the source.' }; });
    const r = await markShortFast(q, 'Taq is from a hot spring');
    expect(r.mark.score).toBe(0);
    expect((await r.check)?.score).toBe(1);
    expect((await r.check)?.changeReason).toBe('It missed that you named the source.');
    expect(seen[1]).toMatch(/QUICKER MARKER was unsure and gave 0 of 2/);
    const again = await markShortFast(q, 'taq is from a hot spring');
    expect(again.mark.score).toBe(1);
    expect(again.check).toBeUndefined();
  });
  it('reads the marks and feedback from a reply still streaming, once the feedback is finished', () => {
    const full = JSON.stringify({ points: [{ point: 'p', awarded: true, reasoning: 'r' }], marks_available: 4, marks_awarded: 3, exam_class: '2:1', exam_percent: 64, overall_reasoning: 'x', confidence: 'high', feedback: 'Says "first_gaps": no, then more.', first_gaps: ['a'], model_answer: 'm' });
    const cut = full.indexOf(',"first_gaps"');
    expect(earlyMark(full.slice(0, cut))).toBeNull(); // feedback may still be going
    expect(earlyMark(full.slice(0, cut + 20))).toMatchObject({ marks_awarded: 3, exam_class: '2:1', feedback: 'Says "first_gaps": no, then more.' });
    expect(earlyMark(full.slice(0, full.indexOf('"feedback"') + 25))).toBeNull();
  });
  it('a dispute is re-marked by the stronger marker, with the reason', async () => {
    const seen: string[] = [];
    setBackend(async (c) => { seen.push(`${c.tier}|${c.user.includes('says it') ? 'reason' : ''}`); return out('high', 2); });
    expect((await remarkShortAI(q, 'Taq', 'says it in other words')).score).toBe(1);
    expect(seen).toEqual(['MARK|reason']);
  });
});
});

import { examMark, markFrom } from '../src/engine/marking';
describe('exam marks for 3+ mark written answers', () => {
  const out = (cls: string, pct: number) => ({ marks_available: 4, marks_awarded: 4, points: [], overall_reasoning: '', confidence: 'high', feedback: '', exam_class: cls, exam_percent: pct }) as any;
  it('every point but not first-class stays at most 69%', () => {
    expect(examMark(out('2:1', 95), 4, 1).exam).toEqual({ cls: '2:1', pct: 69 });
  });
  it('only a first can reach 70-100%, and 100% only if the marker gives it', () => {
    expect(examMark(out('first', 100), 4, 1).exam).toEqual({ cls: 'first', pct: 100 });
    expect(examMark(out('first', 50), 4, 1).exam).toEqual({ cls: 'first', pct: 70 });
  });
  it('a lower class cannot pass the share of marks earned', () => {
    expect(examMark(out('2:2', 59), 4, 0.5).exam).toEqual({ cls: '2:2', pct: 50 });
  });
  it('1-2 mark questions, or marks saved before this existed, have no exam mark', () => {
    expect(examMark(out('2:1', 65), 2, 1)).toEqual({});
    expect(examMark({ ...out('', 0) }, 4, 1)).toEqual({});
  });
});

describe('points the question never asked for', () => {
  const pt = (asked: boolean | undefined, awarded: boolean) => ({ point: 'p', asked, awarded, reasoning: '' });
  const out = (points: ReturnType<typeof pt>[], got: number, of: number) => ({ marks_available: of, marks_awarded: got, points, overall_reasoning: '', confidence: 'high', feedback: '', exam_class: '2:2', exam_percent: 55 }) as any;
  it('cannot lose marks, lower the class or show as missed', () => {
    const m = markFrom(out([pt(true, true), pt(true, true), pt(true, true), pt(false, false)], 2.5, 4));
    expect(m).toMatchObject({ score: 1, marks: { got: 3, of: 3 }, exam: { cls: '2:1', pct: 65 } });
    expect(m.points).toHaveLength(3);
  });
  it('a missed point that was asked for still costs marks, and a correct extra can make up for it', () => {
    expect(markFrom(out([pt(true, true), pt(true, false), pt(true, false)], 1, 3))).toMatchObject({ score: 0.33, exam: { cls: '2:2', pct: 50 } });
    expect(markFrom(out([pt(true, true), pt(true, false), pt(false, true)], 2, 2)).score).toBe(1);
  });
  it('marks saved before this existed are unchanged', () => {
    expect(markFrom(out([pt(undefined, true), pt(undefined, false)], 2.5, 4))).toMatchObject({ score: 0.63, points: [{}, {}] });
  });
});

describe('the model answer shown after marking', () => {
  const base = { marks_awarded: 3, points: [], overall_reasoning: '', confidence: 'high', feedback: '', model_answer: 'A first-class answer.' } as any;
  it('is the 100% answer for 3+ mark questions, and the stored one otherwise', () => {
    expect(markFrom({ ...base, marks_available: 3 }).modelAnswer).toBe('A first-class answer.');
    expect(markFrom({ ...base, marks_available: 2 }).modelAnswer).toBeUndefined();
    expect(markFrom({ ...base, marks_available: 4, model_answer: '' }).modelAnswer).toBeUndefined();
  });
});
