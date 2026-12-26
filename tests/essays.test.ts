import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { readMark, readEssay } from '../src/learn/essays';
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
  it('marks an empty part zero, guarantees at least 65 when all points are awarded, and rejects a missing part', () => {
    const q = readEssay(base, []) as { parts: { weight: number }[] };
    const out = { parts: q.parts.map(() => ({ points: [{ point: 'x', awarded: true, reasoning: 'x' }, { point: 'y', awarded: true, reasoning: 'y' }], comment: 'x', percent: 40 })), feedback: 'x', gaps: [] };
    const mark = readMark(q as any, ['', 'A detailed answer'], out);
    expect(mark.parts[0].pct).toBe(0); expect(mark.parts[1].pct).toBe(65);
    expect(() => readMark(q as any, [], { ...out, parts: out.parts.slice(0, 1) })).toThrow('The marker missed a part of the essay. Try again.');
  });
  it('reset removes counted tries but keeps written questions', async () => {
    const d = await db(); await d.put('kv', { at: 5 }, 'essay:q:L:0'); await d.put('kv', { at: 5 }, 'essay:try:L:5');
    await enforceReset(10);
    expect(await d.get('kv', 'essay:q:L:0')).toBeTruthy(); expect(await d.get('kv', 'essay:try:L:5')).toBeUndefined();
  });
});
