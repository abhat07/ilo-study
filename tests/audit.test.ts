import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { RefusedError, setBackend } from '../src/ai/client';
import { auditQuestions, auditRubrics } from '../src/learn/audit';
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

it("the check never swaps a choice question's options or answer", async () => {
  (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests();
  const d = await db();
  await d.put('items', item({ id: 'm', type: 'mcq', options: ['right', 'x', 'y', 'z'], answer: 'right' }));
  setBackend(async () => ({ questions: [{ n: 1, action: 'fix', prompt: 'New?', answer: 'x', accepted_answers: [], options: ['x', 'right', 'y', 'z'] }] }));
  expect(await auditQuestions('M')).toBe(1);
  expect(await d.get('items', 'm')).toMatchObject({ prompt: 'New?', options: ['right', 'x', 'y', 'z'], answer: 'right' });
  setBackend(undefined as any);
});

describe('marking point check', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  afterEach(() => setBackend(undefined as any));

  const pts = (...p: string[]) => p.map((point) => ({ point, marks: 1 }));
  it('checks a question with an old "consider" line once more, without that line: the student no longer sees it', async () => {
    await (await db()).put('items', item({ id: 'a', type: 'short', rubricChecked: true, guide: 'Consider both.', rubric: pts('Cleaves X-gal', 'Must be a tetramer') }));
    const sent: string[] = [];
    setBackend(async (c) => {
      sent.push(c.user);
      return { questions: c.tier === 'BULK' ? [{ n: 1, drop: [2] }] : [] };
    });
    await auditRubrics('M');
    expect(sent).toHaveLength(2);
    expect(sent.join()).not.toContain('Consider both.');
    expect((await (await db()).get('items', 'a'))!.guide).toBeUndefined();
    expect(await auditRubrics('M')).toBeNull();
  });

  /** The first check suggests; the second answers for each suggested point. */
  const checks = (drop: number[], second: { point: number; asked_by?: string; remove?: boolean }[] | Error, extra = {}) => {
    const tiers: string[] = [];
    setBackend(async (c) => {
      tiers.push(c.tier);
      if (c.tier === 'BULK') return { questions: [{ n: 1, drop, ...extra }] };
      if (second instanceof Error) throw second;
      return { questions: second.map((p) => ({ n: 1, asked_by: '', remove: true, ...p })) };
    });
    return tiers;
  };
  const points = async (id = 'a') => (await (await db()).get('items', id))!.rubric.map((p) => p.point);

  it('drops a point only when both checks agree, once per question', async () => {
    await (await db()).put('items', item({ id: 'a', type: 'short', qualityChecked: true, rubric: pts('Cleaves X-gal', 'Releases a blue product', 'Must be a tetramer') }));
    const tiers = checks([3, 3, 99], [{ point: 3 }, { point: 1 }]); // point 1 was never suggested
    expect(await auditRubrics('M')).toBe(1);
    expect(await points()).toEqual(['Cleaves X-gal', 'Releases a blue product']);
    expect(await auditRubrics('M')).toBeNull();
    expect(tiers).toEqual(['BULK', 'MARK']);
  });

  // the three wrong corrections of 23-24 December 2026, with what the first check answered then
  describe('real corrections that made a question worse', () => {
    it('keeps a point that answers a part of the question (exonuclease)', async () => {
      const rubric = pts('Acts on the ends of the chain, not at internal positions', "Removes nucleotides from both 5' and 3' ends of both strands", 'Shortens the molecule progressively, with no internal cut');
      await (await db()).put('items', item({ id: 'a', type: 'short', prompt: 'Describe how an exonuclease acts on a linear double-stranded DNA molecule, and state which parts of the molecule it removes.', rubric }));
      checks([2], [{ point: 2, asked_by: 'state which parts of the molecule it removes', remove: true }]);
      expect(await auditRubrics('M')).toBe(0);
      expect(await points()).toHaveLength(3);
    });
    it('never guts a mark scheme, even if both checks would (transposon)', async () => {
      const rubric = pts('The transposon disrupts the starch branching enzyme gene, altering starch structure', 'The amino acid substitution alters the gibberellin enzyme, reducing growth hormone activity', 'In both cases an altered gene product changes a pathway that sets a visible trait');
      await (await db()).put('items', item({ id: 'a', type: 'short', prompt: 'Explain how an insertion of a transposable element into a gene and a single amino acid substitution in an enzyme can each disrupt a protein.', rubric }));
      checks([1, 2], [{ point: 1 }, { point: 2 }]);
      expect(await auditRubrics('M')).toBe(0);
      expect(await points()).toHaveLength(3);
    });
    it('never rewords a question to ask for a remembered detail (GWAS)', async () => {
      const prompt = 'Explain how a GWAS of Crohn\'s disease can identify disease-associated loci.';
      await (await db()).put('items', item({ id: 'a', type: 'short', prompt, rubric: pts('Eight loci were identified', 'Four were new') }));
      checks([], [], { prompt: `${prompt} State how many loci were associated.` });
      expect(await auditRubrics('M')).toBe(0);
      expect((await (await db()).get('items', 'a'))!.prompt).toBe(prompt);
    });
  });

  it('keeps every point when the second check is unsure, says nothing or declines', async () => {
    for (const second of [[{ point: 2, remove: false }], [], new RefusedError('declined')]) {
      await (await db()).put('items', item({ id: 'a', type: 'short', rubric: pts('one', 'two') }));
      checks([2], second);
      expect(await auditRubrics('M')).toBe(0);
      expect(await points()).toEqual(['one', 'two']);
    }
  });

  it('splits an evidence card into one fact per point before checking them', async () => {
    const d = await db();
    await d.put('items', item({ id: 'a', type: 'short', evidence: true, rubric: pts('Names the right evidence: Smith et al. (2001) X. Y', 'What was done: T. H. Morgan crossed E. coli hosts. Colonies were counted.', 'What it found and showed: It worked. Linear DNA would not amplify.') }));
    checks([5], [{ point: 5, asked_by: '', remove: true }]);
    expect(await auditRubrics('M')).toBe(1);
    expect(await points()).toEqual(['Names the right evidence: Smith et al. (2001) X. Y', 'What was done: T. H. Morgan crossed E. coli hosts.', 'What was done: Colonies were counted.', 'What it found and showed: It worked.']);
    expect(await auditRubrics('M')).toBeNull();
  });

  it('leaves paper and non-short items untouched and checks answered items first', async () => {
    const d = await db();
    const points = [{ point: 'State the result', marks: 1 }];
    await d.put('items', item({ id: 'a-new', type: 'short', prompt: 'NEW question', seenCount: 0, rubric: points }));
    await d.put('items', item({ id: 'answered', type: 'short', prompt: 'ANSWERED question', seenCount: 2, rubric: points }));
    await d.put('items', item({ id: 'paper', type: 'short', paper: { id: 'p', label: 'GEN', figs: [] }, rubric: points }));
    await d.put('items', item({ id: 'mcq', type: 'mcq', rubric: points }));
    let firstQuestion = '';
    setBackend(async (request: any) => { firstQuestion = request.user; return { questions: [] }; });
    expect(await auditRubrics('M')).toBe(0);
    expect(firstQuestion.indexOf('QUESTION: ANSWERED question')).toBeLessThan(firstQuestion.indexOf('QUESTION: NEW question'));
    expect((await d.get('items', 'paper'))!.rubricChecked).toBeUndefined();
    expect((await d.get('items', 'mcq'))!.rubricChecked).toBeUndefined();
  });
});
