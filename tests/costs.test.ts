import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { saveConfirmedIlos } from '../src/ingest/pipeline';
import { monthKey, reserveSpend, setBackend } from '../src/ai/client';
import { applyDispute, earlyMark, isFiller, noCode, markFrom, markShortAI, markShortFast, remarkShortAI } from '../src/engine/marking';
import { coveragePct } from '../src/engine/essay';
import { markLineParts } from '../src/ui/MarkPoints';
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
    explanation: '', rubric: [{ point: 'survives 95 C denaturation', marks: 1 }, { point: 'avoids replacing enzyme each cycle', marks: 1 }], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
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
  const out = (confidence: string, got: number) => ({ points: [0, 1].map((i) => ({ point: `p${i}`, asked: true, credit: i < got ? 'full' as const : 'none' as const, reasoning: 'r', line: `p${i}`, note: '' })), first_class: false, exam_percent: 0, confidence: confidence as 'high' | 'low' | 'medium', first_gaps: [], model_answer: '' });
  afterEach(() => setBackend(undefined as any));
  it('a confident cheap mark is the only call', async () => {
    const calls: string[] = [];
    setBackend(async (c) => { calls.push(c.tier); return out('high', 1); });
    expect((await markShortAI(q, 'Taq is heat stable')).score).toBe(0.5);
    expect(calls).toEqual(['BULK']);
  });
  it('a question worth 3 or more marks goes straight to the stronger marker, once', async () => {
    const calls: string[] = [];
    setBackend(async (c) => { calls.push(c.tier); return out('low', 1); });
    const r = await markShortFast({ ...q, rubric: [{ point: 'a', marks: 2 }, { point: 'b', marks: 1 }] }, 'Taq is heat stable');
    expect(r.check).toBeUndefined();
    expect(calls).toEqual(['MARK']);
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
    expect(seen[1]).toMatch(/QUICKER MARKER was unsure and decided/);
    const again = await markShortFast(q, 'taq is from a hot spring');
    expect(again.mark.score).toBe(1);
    expect(again.check).toBeUndefined();
  });
  it('reads the marks and feedback from a reply still streaming, once the feedback is finished', () => {
    const full = JSON.stringify({ points: [{ point: 'p', asked: true, credit: 'full', reasoning: 'r', line: 'p', note: '' }], first_class: false, exam_percent: 0, confidence: 'high', tip: 't', first_gaps: ['a'], model_answer: 'm' });
    const cut = full.indexOf(',"first_gaps"');
    expect(earlyMark(full.slice(0, cut))).toBeNull(); // feedback may still be going
    expect(earlyMark(full.slice(0, cut + 20))).toMatchObject({ first_class: false, tip: 't', points: [{ credit: 'full' }] });
    expect(earlyMark(full.slice(0, full.indexOf('"first_gaps"')))).toBeNull();
  });
  it('a dispute is re-marked by the stronger marker, with the reason', async () => {
    const seen: string[] = [];
    setBackend(async (c) => { seen.push(`${c.tier}|${c.user.includes('says it') ? 'reason' : ''}`); return { contested: [1, 2].map((n) => ({ n, asked: true, credit: 'full' as const, reasoning: 'It is implied.', line: 'Restored.', note: '' })), withdrawn: [], first_gap: '', reply: 'Accepted.' }; });
    expect((await remarkShortAI(q, 'Taq', 'says it in other words', markFrom(out('high', 0)))).score).toBe(1);
    expect(seen).toEqual(['MARK|reason']);
  });
  it('a dispute that raises the mark drops the old tip, which may correct what was just credited; one that changes nothing keeps it', async () => {
    const mark = markFrom({ ...out('high', 0), tip: 'Old tip.' });
    const reply = (ns: number[], tip: string) => setBackend(async () => ({ contested: ns.map((n) => ({ n, asked: true, credit: 'full' as const, reasoning: 'r', line: 'l', note: '' })), withdrawn: [], first_gap: '', tip, reply: 'r' }));
    reply([1], ''); expect((await remarkShortAI(q, 'Taq', 'why', mark)).tip).toBeUndefined();
    reply([1], 'New tip.'); expect((await remarkShortAI(q, 'Taq', 'why', mark)).tip).toBe('New tip.');
    reply([], ''); expect((await remarkShortAI(q, 'Taq', 'why', mark)).tip).toBe('Old tip.');
  });
});
});

const point = (credit: 'full' | 'half' | 'none', asked = true) => ({ point: credit, asked, credit, reasoning: '', line: credit, note: '' });
const out = (points: ReturnType<typeof point>[], first_class = false) => ({ points, first_class, exam_percent: 76, confidence: 'high' as const, first_gaps: ['gap'], model_answer: 'Model' });

describe('department coverage bands', () => {
  it('maps no credit and the stated shares to the department bands', () => {
    expect([0, 1 / 3, 1 / 2, 2 / 3, 1].map(coveragePct)).toEqual([0, 42, 52, 62, 68]);
  });
});

describe('mark point line parsing', () => {
  it('underlines paired double asterisks and strips unmatched markers', () => {
    expect(markLineParts('The **missing step** matters')).toEqual([{ text: 'The ' }, { fix: 'missing step' }, { text: ' matters' }]);
    expect(markLineParts('Unbalanced **marker')).toEqual([{ text: 'Unbalanced marker' }]);
    expect(markLineParts('A * stray')).toEqual([{ text: 'A  stray' }]);
    expect(markLineParts('***odd***')).toEqual([{ fix: 'odd' }]);
  });
});

describe('markFrom', () => {
  it('cuts empty quotes, brackets and doubled stops left after a sentence, and keeps real endings', () => {
    for (const end of ["; ''", '; ""', " ''", '](', ", '", '.', '</note>']) expect(noCode(`No functional protein is made.${end}`), end).toBe('No functional protein is made.');
    expect(noCode("','")).toBe('');
    for (const ok of ["Say 'sticky ends'.", "Name the 5' end", 'It **stops here.**', "Write 'it is cut.'", '(Both copies.)', 'And so on...', 'α']) expect(noCode(ok)).toBe(ok);
  });
  it("cuts a stray code call off the marker's text and leaves ordinary writing alone", () => {
    const [bad, ok] = [{ ...point('full'), note: "Say no product forms without liver extract.'.replace('','')" }, { ...point('full'), note: "The strain's His- (e.g. TA98) reverts; join(s) at 5' ends." }];
    expect(markFrom(out([bad, ok])).points!.map((p) => p.note)).toEqual(['Say no product forms without liver extract.', ok.note]);
  });
  it('ignores unasked points, sums half credit and limits first gaps to full marks on 3+ points', () => {
    const m = markFrom(out([point('full'), point('half'), point('none', false)]));
    expect(m).toMatchObject({ marks: { got: 1.5, of: 2 }, points: [{ credit: 'full' }, { credit: 'half' }] });
    expect(markFrom(out([point('full'), point('full'), point('full')])).firstGaps).toEqual(['gap']);
    expect(markFrom(out([point('full'), point('half'), point('full')])).firstGaps).toBeUndefined();
    expect(markFrom(out([point('full'), point('full')])).firstGaps).toBeUndefined();
  });
  it('gives a tip whenever the mark shown is under 100%, and none at 100%', () => {
    const tipOf = (points: ReturnType<typeof point>[], first = false, exam_percent = 76) => markFrom({ ...out(points, first), exam_percent, tip: ' Link A to B. ' }).tip;
    expect(tipOf([point('full'), point('half')])).toBe('Link A to B.');
    expect(tipOf([point('full'), point('full'), point('full')])).toBe('Link A to B.'); // every point made is 68%
    expect(tipOf([point('full'), point('full'), point('full')], true)).toBe('Link A to B.');
    expect(tipOf([point('full'), point('full'), point('full')], true, 100)).toBeUndefined();
    expect(tipOf([point('full'), point('full')])).toBeUndefined();
    expect(markFrom(out([point('none')])).tip).toBeUndefined(); // a mark saved before tips
  });
});

describe('a marker reply that goes wrong partway', () => {
  const rubric = [1, 2, 3].map((n) => ({ point: `r${n}`, marks: 1 }));
  const item = { id: 'whole', moduleId: 'M', type: 'short', prompt: 'Explain a, b and c.', options: [], answer: 'a b c', rubric, iloIds: [], source: { chunkId: 'none', quote: 'q' } } as any;
  const three = out([point('full'), point('full'), point('full')]);
  const broken = [out([point('full')]), out([{ ...point('full'), note: 'ok as is.</note>' }, point('full'), point('full')])];
  afterEach(() => setBackend(undefined as any));
  it('is asked again, never shown early, and never saved', async () => {
    for (const [i, bad] of broken.entries()) {
      const replies = [bad, three], early: number[] = [];
      setBackend(async (c) => { const r = replies.shift()!; c.onText?.(JSON.stringify(r)); return r; });
      const r = await markShortFast({ ...item, id: `whole${i}` }, 'a, b and c', undefined, undefined, (m) => early.push(m.marks!.of));
      expect(r.mark.marks).toEqual({ got: 3, of: 3 });
      expect(early).toEqual([3]);
    }
  });
  it('gets a second look when most of the mark scheme was left out as not asked for', async () => {
    const tiers: string[] = [];
    setBackend(async (c) => { tiers.push(c.tier); return c.tier === 'BULK' ? out([point('none', false), point('none', false)]) : out([point('full'), point('full')]); });
    expect((await markShortAI({ ...item, id: 'whole8', rubric: rubric.slice(0, 2) }, 'a and b')).marks).toEqual({ got: 2, of: 2 });
    expect(tiers).toEqual(['BULK', 'MARK']);
  });
  it('fails rather than giving a mark if it happens twice', async () => {
    setBackend(async () => broken[0]);
    await expect(markShortFast({ ...item, id: 'whole9' }, 'a, b and c')).rejects.toThrow(/incomplete/);
  });
});

describe('bracketed notes', () => {
  it('keeps the note on half and full credit, never on a miss', () => {
    const noted = (['full', 'half', 'none'] as const).map((c) => ({ ...point(c), note: `${c} note` }));
    expect(markFrom(out(noted)).points!.map((p) => p.note)).toEqual(['full note', 'half note', undefined]);
    const miss = [{ ...markFrom(out([point('none')])).points![0] }];
    expect(applyDispute(miss, [{ n: 1, asked: true, credit: 'half', reasoning: '', line: 'x', note: 'still needs y' }])[0].note).toBe('still needs y');
  });
});

describe('applyDispute', () => {
  it('raises contested credit only, leaves uncontested points alone and ignores a lowering contested decision', () => {
    const pts = [point('half'), point('full'), point('none')].map(({ asked, ...p }) => ({ ...p, awarded: p.credit === 'full' }));
    const next = applyDispute(pts, [
      { n: 1, asked: true, credit: 'full', reasoning: 'raised', line: 'raised', note: '' },
      { n: 2, asked: true, credit: 'none', reasoning: 'lower', line: 'lower', note: '' },
    ]);
    expect(next.map((p) => p.credit)).toEqual(['full', 'full', 'none']);
    expect(next[2]).toBe(pts[2]);
  });
  it('drops an unasked point unless dropping it would lower the share', () => {
    const pts = [point('full'), point('none'), point('full')].map(({ asked, ...p }) => ({ ...p, awarded: p.credit === 'full' }));
    expect(applyDispute(pts, [{ n: 2, asked: false, credit: 'none', reasoning: '', line: '', note: '' }])).toHaveLength(2);
    const one = [point('full'), point('none')].map(({ asked, ...p }) => ({ ...p, awarded: p.credit === 'full' }));
    expect(applyDispute(one, [{ n: 1, asked: false, credit: 'full', reasoning: '', line: '', note: '' }])).toHaveLength(2);
  });
});

describe('filler notes on full-mark points', () => {
  it('spots a note that says nothing and keeps one that helps', () => {
    for (const note of ['Ok.', 'OK', 'Good.', 'Correct!', 'Well explained.', 'Nothing to add.', 'None', 'N/A', 'Empty.']) expect(isFiller(note), note).toBe(true);
    for (const note of ['Say why: the repeat is copied twice.', 'Correct term: slipped mispairing.', 'Add "microsatellite".', 'Right strand, not left.', '3 bp', '']) expect(isFiller(note), note).toBe(false);
  });
});
