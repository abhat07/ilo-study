import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { syncOnce } from '../src/sync/sync';
import { MemoryRemote } from '../src/sync/remote';
import { mockRespond } from '../src/ai/mock';
import { setBackend, type JsonCall } from '../src/ai/client';
import { WRITER_KEY, addRun, describeRun, runsToday, type WriterReport } from '../src/learn/writer';
import { askAround, claudeArgs, parseResult, StopRun } from '../scripts/claudeCode';
import { RefusedError, StuckError } from '../src/ai/client';
import { listGaps } from '../src/learn/gaps';
import { newCard } from '../src/engine/scheduler';
import { run, setupJobs } from '../scripts/writer';
import type { Chunk, Ilo, Module, SourceFile } from '../src/types';

function use(f: IDBFactory) {
  (globalThis as any).indexedDB = f;
  __resetDbForTests();
}
const T0 = new Date('2026-11-20T10:00:00Z').getTime();
const mod: Module = { id: 'TEST50016', short: 'AMB', name: 'Applied Molecular Biology', createdAt: T0, updatedAt: T0, ilosAt: T0, iloStatus: 'confirmed' };
const ilo: Ilo = { id: 'AMB-01', moduleId: mod.id, text: 'Describe the steps of the polymerase chain reaction', lecture: '', order: 1 };
const file: SourceFile = { id: 'f1', moduleId: mod.id, name: 'Lecture_01_PCR.pdf', kind: 'pdf', size: 1, hash: 'h1', uploadedAt: T0, hasIlos: false, status: 'active', version: 1, chunkCount: 2, ocrCount: 0 };
const chunk = (n: number, text: string): Chunk => ({
  id: `Lecture_01_PCR.pdf|p${n}`, moduleId: mod.id, fileId: 'f1', fileName: file.name, locator: { kind: 'page', page: n }, text, hash: 'c' + n,
  ocr: false, iloIds: ['AMB-01'], mappedBy: 'lexical', status: 'active', updatedAt: T0,
});
const fake = (call: JsonCall) => mockRespond({ ...call, user: (call.prefix ? call.prefix + '\n\n' : '') + call.user });

describe('write-ahead on a computer', () => {
  beforeEach(() => { setupJobs.on = true; });

  it('writes the missing lesson with the given backend and syncs it to the other devices', async () => {
    const remote = new MemoryRemote();
    const phone = new IDBFactory();
    use(phone);
    const d = await db();
    await d.put('modules', mod);
    await d.put('ilos', ilo);
    await d.put('files', file);
    await d.put('chunks', chunk(1, 'The polymerase chain reaction copies a chosen stretch of DNA many millions of times in a tube. Each cycle starts with denaturation, where heating to about 95 degrees separates the two DNA strands.'));
    await d.put('chunks', chunk(2, 'During annealing the temperature drops so that the short primers can bind to their matching sequences on each strand. In extension the Taq polymerase adds nucleotides to the end of each primer to make new strands.'));
    await syncOnce(remote, 'phone');

    use(new IDBFactory()); // the computer starts with an empty throwaway database
    const calls: string[] = [];
    const r = await run({ remote, device: 'Mac (Claude Code)', backend: async (c) => { calls.push(c.purpose); return fake(c); }, log: () => {} });
    expect(r.error).toBeUndefined();
    expect(r.sections).toBe(1);
    expect(r.lectures).toBe(1);
    expect(calls).toContain('lesson section');
    expect(r.predictions).toBe(1);
    expect(calls).toContain('prediction');
    expect(r.briefing).toBeUndefined(); // the briefing card is off screen, so the computer no longer writes it

    use(phone);
    await syncOnce(remote, 'phone');
    const secs = await (await db()).getAll('sections');
    expect(secs).toHaveLength(1);
    expect(secs[0].points.length).toBeGreaterThan(0);
    const rep = (await (await db()).get('kv', WRITER_KEY)) as WriterReport;
    expect(rep.device).toBe('Mac (Claude Code)');
    expect(rep.sections).toBe(1);
    // no computer briefing; the phone has the lecture's prediction
    const { todaysBriefing } = await import('../src/learn/briefing');
    expect((await todaysBriefing()).byComputer).toBe(false);
    const { predictionFor } = await import('../src/learn/predict');
    expect((await predictionFor(secs[0].lectureId))?.questions.length).toBe(1);
    const { simpleFor } = await import('../src/learn/simple');
    expect((await simpleFor(secs[0]))?.points).toHaveLength(secs[0].points.length);

    // a second run has nothing to write
    use(new IDBFactory());
    const r2 = await run({ remote, device: 'Mac (Claude Code)', backend: async (c) => fake(c), log: () => {} });
    expect(describeRun(r2)).toBe('nothing new');
    setBackend(null);
    // every run is in today's log, the idle one too; the summary of the last run that wrote something stays
    use(phone);
    await syncOnce(remote, 'phone');
    const runs = (await runsToday())!;
    expect(runs).toHaveLength(2);
    expect(runs[1].lines[0]).toMatch(/^Wrote 1 lecture \(1 lesson section\)/);
    expect(runs.flatMap((x) => x.lines).some((l) => l.endsWith('…'))).toBe(false);
    expect(runs[0].lines.some((l) => l.startsWith('Wrote'))).toBe(false);
    expect(((await (await db()).get('kv', WRITER_KEY)) as WriterReport).sections).toBe(1);
  });

  it('leaves out the jobs the student dropped', async () => {
    setupJobs.on = false;
    const remote = new MemoryRemote();
    use(new IDBFactory());
    const d = await db();
    await d.put('modules', mod);
    await d.put('ilos', ilo);
    await d.put('files', file);
    await d.put('chunks', chunk(1, 'The polymerase chain reaction copies a chosen stretch of DNA many millions of times in a tube using repeated heating cycles.'));
    await syncOnce(remote, 'phone');
    use(new IDBFactory());
    const asked: string[] = [];
    const r = await run({ remote, device: 'Mac', backend: async (c) => { asked.push(c.purpose); return fake(c); }, log: () => {} });
    expect(r.error).toBeUndefined();
    expect(asked).toEqual(expect.arrayContaining(['question hints', 'essay question'])); // the kept jobs still run
    expect([r.sections, r.predictions, r.simple, r.context, r.evidence, r.links, r.papers]).toEqual([0, 0, 0, 0, 0, 0, 0]);
    for (const p of ['lesson section', 'prediction']) expect(asked).not.toContain(p);
    setBackend(null);
  });

  it('a lessons-only run asks for nothing else, and says so once every step has been looked at', async () => {
    const remote = new MemoryRemote();
    use(new IDBFactory());
    const d = await db();
    await d.put('modules', mod);
    await d.put('ilos', ilo);
    await d.put('files', file);
    await d.put('chunks', chunk(1, 'The polymerase chain reaction copies a chosen stretch of DNA.'));
    await d.put('lectures', { id: 'X', moduleId: mod.id, number: 1, title: 'PCR', iloIds: [ilo.id] } as any);
    await d.put('sections', { id: 'X|A', moduleId: mod.id, lectureId: 'X', iloId: ilo.id, order: 0, title: 'S', intro: '', points: [{ text: 'PCR copies DNA.', quote: '', chunkId: 'c' }], visual: { kind: 'none', title: '', columns: [], items: [] }, chunkIds: [], itemIds: [], updatedAt: 1, v: 3 } as any);
    await syncOnce(remote, 'phone');
    const go = async (scenes: object[]) => {
      use(new IDBFactory());
      const asked: string[] = [];
      const r = await run({ remote, device: 'Mac', lessonsOnly: true, backend: async (c) => { asked.push(c.purpose); return { scenes, wrong: [] }; }, log: () => {} });
      return { asked: [...new Set(asked)], done: r.lessonsDone, error: r.error };
    };
    expect(await go([])).toEqual({ asked: ['lesson scenes'], done: false, error: undefined }); // nothing came back: try again
    expect((await go([{ step: 1, family: 'none', start: [], names: [], stages: [] }])).done).toBe(true);
    expect(await go([])).toEqual({ asked: [], done: true, error: undefined });
    setBackend(null);
  });

  it('writes nothing for a module whose exam has come', async () => {
    const remote = new MemoryRemote();
    use(new IDBFactory());
    const d = await db();
    await d.put('modules', mod);
    await d.put('ilos', ilo);
    await d.put('files', file);
    await d.put('chunks', chunk(1, 'The polymerase chain reaction copies a chosen stretch of DNA many millions of times in a tube using repeated heating cycles.'));
    await d.put('kv', { moduleId: mod.id, date: '2026-01-12', at: 1 }, `plan:exam:${mod.id}:1`);
    await syncOnce(remote, 'phone');
    use(new IDBFactory());
    const asked: string[] = [];
    const r = await run({ remote, device: 'Mac', backend: async (c) => { asked.push(c.purpose); return fake(c); }, log: () => {} });
    expect(r.error).toBeUndefined();
    expect(asked).toEqual([]);
    setBackend(null);
  });

  it('stops at the Claude usage limit and reports why', async () => {
    const remote = new MemoryRemote();
    use(new IDBFactory());
    const d = await db();
    await d.put('modules', mod);
    await d.put('ilos', ilo);
    await d.put('files', file);
    await d.put('chunks', chunk(1, 'The polymerase chain reaction copies a chosen stretch of DNA many millions of times in a tube using repeated heating cycles.'));
    await syncOnce(remote, 'phone');
    use(new IDBFactory());
    const r = await run({ remote, device: 'Mac', backend: async () => { throw new StopRun('Claude Code: usage limit reached'); }, log: () => {} });
    expect(r.error).toContain('usage limit');
    setBackend(null);
  });

  it('skips a job whose request gets no reply, leaves its questions unchecked and carries on; three stop the run', async () => {
    setupJobs.on = false;
    const go = async (stuckOn: (c: JsonCall) => boolean) => {
      const remote = new MemoryRemote();
      use(new IDBFactory());
      const d = await db();
      await d.put('modules', mod);
      await d.put('ilos', ilo);
      await d.put('files', file);
      await d.put('chunks', chunk(1, 'The polymerase chain reaction copies a chosen stretch of DNA many millions of times in a tube using repeated heating cycles.'));
      await d.put('items', { id: 'q', moduleId: mod.id, iloIds: ['AMB-01'], type: 'cloze', prompt: 'PCR copies ____.', answer: 'DNA', acceptedAnswers: [], options: [], distractorWhy: [], steps: [], rubric: [], explanation: '', level: 1, cacheKey: 'k', status: 'active', seenCount: 0, createdAt: T0, card: newCard(new Date(T0)), source: { chunkId: chunk(1, '').id, quote: 'copies a chosen stretch of DNA', fileName: file.name, locator: { kind: 'page', page: 1 }, chunkHash: 'c1' } } as any);
      await syncOnce(remote, 'phone');
      use(new IDBFactory());
      const asked: string[] = [];
      const r = await run({ remote, device: 'Mac', backend: async (c) => { asked.push(c.purpose); if (stuckOn(c)) throw new StuckError('took longer than 15 minutes.'); return fake(c); }, log: () => {} });
      setBackend(null);
      return { r, asked, q: await (await db()).get('items', 'q') };
    };
    const one = await go((c) => c.purpose === 'question audit');
    expect(one.r.error).toBeUndefined();
    expect(one.q!.qualityChecked).toBeFalsy(); // nobody looked at it: next run
    expect(one.asked).toContain('question hints'); // the last job still ran
    const all = await go(() => true);
    expect(all.asked).toHaveLength(3);
    expect(all.r.error).toContain('3 requests got no reply');
  });

  it('tries a refused section once more, then on Sonnet, then carries on with the rest of the lecture and logs it', async () => {
    const remote = new MemoryRemote();
    use(new IDBFactory());
    const d = await db();
    await d.put('modules', mod);
    for (const n of [1, 2, 3, 4]) await d.put('ilos', { ...ilo, id: `AMB-0${n}`, order: n });
    await d.put('files', file);
    await d.put('chunks', { ...chunk(1, 'The polymerase chain reaction copies a chosen stretch of DNA many millions of times in a tube. Each cycle starts with denaturation, where heating to about 95 degrees separates the two DNA strands.'), iloIds: ['AMB-01', 'AMB-02', 'AMB-03', 'AMB-04'] });
    await syncOnce(remote, 'phone');
    use(new IDBFactory());
    const tries: Record<string, string[]> = {};
    const lines: string[] = [];
    const r = await run({
      remote, device: 'Mac', log: (m) => lines.push(m),
      backend: async (c) => {
        const id = c.purpose === 'lesson section' && c.user.match(/^ILO (AMB-\d+):/m)?.[1];
        if (id) {
          (tries[id] ??= []).push(c.tier);
          // AMB-01 is always refused, AMB-02 only the first time, AMB-04 by Haiku only
          if (id === 'AMB-01' || (id === 'AMB-02' && tries[id].length === 1) || (id === 'AMB-04' && c.tier === 'BULK')) throw new RefusedError("Claude Code: can't help with this");
        }
        return fake(c);
      },
    });
    expect(r.error).toBeUndefined();
    expect(tries).toEqual({ 'AMB-01': ['BULK', 'BULK', 'MARK', 'MARK'], 'AMB-02': ['BULK', 'BULK'], 'AMB-03': ['BULK'], 'AMB-04': ['BULK', 'BULK', 'MARK'] });
    expect((await (await db()).getAll('sections')).map((s) => s.iloId).sort()).toEqual(['AMB-02', 'AMB-03', 'AMB-04']);
    expect(lines.filter((l) => l.includes(' not written: '))).toEqual([expect.stringContaining('AMB-01')]);
    expect(Object.keys(await listGaps())).toEqual(['lesson|AMB-01']);
    setBackend(null);
  });
});

describe('Claude Code calls', () => {
  const call: JsonCall = { purpose: 'lesson section', tier: 'BULK', system: 'SYS', user: 'U', schema: { type: 'object' }, maxTokens: 1, expectedOutputTokens: 1, effort: 'medium' };
  it('uses Haiku at the call’s effort with no tools', () => {
    const a = claudeArgs(call);
    expect(a[a.indexOf('--model') + 1]).toBe('claude-haiku-5-5');
    expect(a[a.indexOf('--effort') + 1]).toBe('medium');
    expect(a[a.indexOf('--tools') + 1]).toBe('');
    expect(a[a.indexOf('--system-prompt') + 1]).toBe('SYS');
  });
  it('hands a declined request to the next model, and any other failure straight back', async () => {
    const asked: string[] = [];
    const declinedBy = (...models: string[]) => askAround(async (c, model) => {
      const a = claudeArgs(c, model), m = a[a.indexOf('--model') + 1];
      asked.push(m);
      if (models.includes(m)) throw new RefusedError('declined');
      return m;
    });
    expect(await declinedBy('claude-sonnet-5-6')({ ...call, tier: 'MARK' })).toBe('claude-sonnet-5-5');
    expect(await declinedBy('claude-haiku-5-5', 'claude-sonnet-5-6')(call)).toBe('claude-sonnet-5-5');
    expect(asked).toEqual(['claude-sonnet-5-6', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-sonnet-5-5']);
    let n = 0;
    await expect(askAround(async () => { n++; throw new StopRun('limit'); })(call)).rejects.toThrow(StopRun);
    expect(n).toBe(1);
  });
  it('reads the structured reply, and turns the usage limit into a stop', () => {
    expect(parseResult(JSON.stringify({ type: 'result', is_error: false, result: '', structured_output: { a: 1 } }))).toEqual({ a: 1 });
    // a safety refusal is its own error, so the run can skip that request and carry on
    expect(() => parseResult(JSON.stringify({ is_error: true, result: "API Error: Haiku 5.5 can't help with this. Start a new session to continue.\n\nLearn more: https://www.anthropic.com/legal/aup" }))).toThrow(RefusedError);
    expect(parseResult(JSON.stringify({ type: 'result', is_error: false, result: '{"b":2}' }))).toEqual({ b: 2 });
    expect(() => parseResult(JSON.stringify({ is_error: true, result: "You've hit your usage limit" }))).toThrow(StopRun);
    expect(() => parseResult(JSON.stringify({ is_error: true, result: "API Error: Claude's safeguards flagged this message and stopped the reply" }))).toThrow(RefusedError);
    expect(() => parseResult(JSON.stringify({ result: 'Here is the JSON: {' }))).toThrow(RefusedError);
    expect(() => parseResult(JSON.stringify({ is_error: true, subtype: 'error_max_structured_output_retries' }))).toThrow(RefusedError);
    expect(() => parseResult('garbage')).toThrow(/unreadable/);
  });

  it("keeps only the latest day's runs, newest first", async () => {
    use(new IDBFactory());
    const day = (d: number, h: number) => new Date(2026, 11, d, h).getTime();
    expect(await runsToday(day(24, 9))).toBeUndefined();
    await addRun({ at: day(23, 22), lines: ['old'] });
    expect(await runsToday(day(24, 9))).toEqual([]);
    await addRun({ at: day(24, 10), lines: ['a'] });
    await addRun({ at: day(24, 12), lines: [], error: 'usage limit' });
    expect((await runsToday(day(24, 13)))!.map((r) => r.at)).toEqual([day(24, 12), day(24, 10)]);
  });

  it('describes a run', () => {
    expect(describeRun({ lectures: 2, sections: 7, questions: 0 })).toBe('2 lectures (7 lesson sections)');
    expect(describeRun({ lectures: 0, sections: 0, questions: 0 })).toBe('nothing new');
  });
});
