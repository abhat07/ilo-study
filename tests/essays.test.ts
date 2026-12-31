import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { disputedMark, readMark, readEssay } from '../src/learn/essays';
import { partPct } from '../src/engine/essay';
import { enforceReset } from '../src/sync/reset';

const base: any = {
  title: '(Demo) Cell signalling', concepts: ['(Demo) signal', '(Demo) response'], intro: '(Demo) A short setup.',
  data: { kind: 'line', title: '(Demo) Response', hypothetical: true, x_label: '(Demo) Time', y_label: '(Demo) Amount', columns: ['(Demo) Time', '(Demo) Control'], rows: [['0', '1'], ['1', '2']] },
  parts: [
    { ask: '(Demo) Describe the result.', weight: 30, points: ['(Demo) identifies the increase', '(Demo) compares the control'], first: '(Demo) quantify it.', model: '(Demo) The response increases.' },
    { ask: '(Demo) Explain one mechanism.', weight: 70, points: ['(Demo) names a regulator', '(Demo) links it to transcription'], first: '(Demo) explain the causal chain.', model: '(Demo) A regulator changes transcription.' },
  ],
};

beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });

describe('lecture essay reading and marking', () => {
  it('rejects invalid weights and malformed data rows', () => {
    expect(readEssay({ ...base, parts: base.parts.map((p: any, i: number) => ({ ...p, weight: i ? 68 : 32 })) }, [])).toBe('the weights must add to 100 in multiples of 5');
    expect(readEssay({ ...base, data: { ...base.data, rows: [['0']] } }, [])).toBe('the data are malformed: every row must be as long as columns, and chart series numeric');
  });
  it('rejects a copied eight-word run and drawing requests', () => {
    const copied = 'Cells exposed to a stress signal show a rapid increase in transcript abundance';
    expect(readEssay({ ...base, parts: base.parts.map((p: any, i: number) => i ? p : { ...p, ask: copied }) }, [copied])).toBe('it repeats wording from a past paper');
    expect(readEssay({ ...base, parts: base.parts.map((p: any, i: number) => i ? p : { ...p, ask: 'Draw a diagram of the pathway' }) }, [])).toBe('it asks for a drawing');
  });
  it('marks an empty part zero, all points as 68, and rejects a missing part', () => {
    const q = readEssay(base, []) as { parts: { weight: number }[] };
    const out = { parts: q.parts.map(() => ({ points: ['x', 'y'].map((point) => ({ point, asked: true, credit: 'full' as const, reasoning: point, line: point, note: '' })), major_error: '', first_class: false, percent: 40, first_gap: '' })), review: 'x' };
    const mark = readMark(q as any, ['', 'A detailed answer'], out);
    expect(mark.parts[0].pct).toBe(0); expect(mark.parts[1].pct).toBe(68);
    expect(() => readMark(q as any, [], { ...out, parts: out.parts.slice(0, 1) })).toThrow('The marker missed a part of the essay. Try again.');
  });
  it('requires 83% of a part points for first-class quality', () => {
    const q = readEssay(base, []) as { parts: { weight: number }[] };
    const make = (full: number, total: number) => Array.from({ length: total }, (_, i) => ({ point: `p${i}`, asked: true, credit: i < full ? 'full' as const : 'none' as const, reasoning: '', line: `p${i}`, note: '' }));
    const mark = readMark(q as any, ['answer', 'answer'], { parts: [
      { points: make(16, 20), major_error: '', first_class: true, percent: 78, first_gap: '' },
      { points: make(17, 20), major_error: '', first_class: true, percent: 78, first_gap: '' },
    ], review: 'x' });
    expect(mark.parts[0].pct).toBe(64); // 80% of points is below the first threshold
    expect(mark.parts[1].pct).toBe(78); // 85% plus first-class quality is a First
  });
  it('a first can miss one half mark on a 3-point part, not a whole point', () => {
    const q = { parts: [{ weight: 50 }, { weight: 50 }] } as any;
    const part = (credits: ('full' | 'half' | 'none')[]) => ({ points: credits.map((credit, i) => ({ point: `p${i}`, asked: true, credit, reasoning: '', line: `p${i}`, note: '' })), major_error: '', first_class: true, percent: 72, first_gap: '' });
    expect(readMark(q, ['a', 'b'], { parts: [part(['full', 'half', 'full']), part(['full', 'none', 'full'])], review: 'x' }).parts.map((p) => p.pct)).toEqual([72, 62]);
  });
  it('a major error below the cap costs 5%', () => expect([partPct(0.5, 'x'), partPct(0.5), partPct(1, 'x')]).toEqual([47, 52, 58]));
  it('a major error caps a full part at a 2:2, blocks a first, and comes back only when the dispute withdraws it', () => {
    const q = { parts: [{ weight: 50 }, { weight: 50 }] } as any;
    const points = [0, 1].map((i) => ({ point: `p${i}`, asked: true, credit: 'full' as const, reasoning: '', line: `p${i}`, note: '' }));
    const part = (major_error: string) => ({ points, major_error, first_class: true, percent: 78, first_gap: '' });
    const mark = readMark(q, ['a', 'b'], { parts: [part('Mixed up X and Y.'), part('')], review: 'x' });
    expect(mark.parts.map((p) => p.pct)).toEqual([58, 78]);
    const reply = { contested: [], first_gap: '', reply: 'r' };
    expect(disputedMark(q, mark, { ...reply, withdrawn: [] }).parts[0].pct).toBe(58);
    const back = disputedMark(q, mark, { ...reply, withdrawn: ['(a)'] });
    expect(back.parts.map((p) => p.pct)).toEqual([68, 78]);
    expect(back.parts[0].error).toBeUndefined();
  });
  it('numbers disputed points across parts and preserves untouched percentages', () => {
    const q = { parts: [{ weight: 50 }, { weight: 50 }] } as any;
    const points = (credits: ('full' | 'half' | 'none')[]) => credits.map((credit, i) => ({ point: `${i}`, credit, awarded: credit === 'full', reasoning: '', line: `${i}` }));
    const mark = { pct: 30, feedback: 'review', parts: [{ pct: 30, points: points(['full', 'none']) }, { pct: 30, points: points(['half', 'none']) }] };
    const next = disputedMark(q, mark as any, { contested: [{ n: 3, asked: true, credit: 'full', reasoning: 'raised', line: 'raised', note: '' }], withdrawn: [], first_gap: '', reply: 'Accepted.' });
    expect(next.parts[0].pct).toBe(30);
    expect(next.parts[1].pct).toBe(52);
    expect(next.reply).toBe('Accepted.');
  });
  it('reset removes counted tries but keeps written questions', async () => {
    const d = await db(); await d.put('kv', { at: 5 }, 'essay:q:L:0'); await d.put('kv', { at: 5 }, 'essay:try:L:5');
    await enforceReset(10);
    expect(await d.get('kv', 'essay:q:L:0')).toBeTruthy(); expect(await d.get('kv', 'essay:try:L:5')).toBeUndefined();
  });
});
