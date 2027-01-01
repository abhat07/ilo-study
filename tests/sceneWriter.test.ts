import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setBackend } from '../src/ai/client';
import { __resetDbForTests, db, kvGet } from '../src/db';
import { chooseScenes, scenesLeft, scenesNext, toScene } from '../src/scenes/write';
import { sceneFor, sceneKey } from '../src/scenes/store';
import { mergeSnapshots } from '../src/sync/merge';
import type { LearnSection } from '../src/types';

const draft = (step: number, o: object = {}) => ({ step, family: 'dna', start: [{ key: 'lesion', value: 'bulky' }], names: [], stages: [{ to: 0, set: [{ key: 'gap', value: '12' }], show: ['gap'] }], ...o });
const none = (step: number) => ({ step, family: 'none', start: [], names: [], stages: [] });
/** answers the requests for scenes in turn, and the checks in turn */
const reply = (scenes: object[][], wrong: object[][] = []) => { const asked: string[] = []; setBackend(async (c: any) => { asked.push(c.user); return c.schema.properties.scenes ? { scenes: scenes.shift() ?? [] } : { wrong: wrong.shift() ?? [] }; }); return asked; };
const steps = ['The patch is cut out.', 'It was found in 1964.'].map((text) => ({ section: 'Repair', text }));
const sec = (lecture: string, texts: string[], o: Partial<LearnSection> = {}) => ({ id: `${lecture}|O`, moduleId: 'M', lectureId: lecture, iloId: 'O', order: 0, title: 'S', intro: '', points: texts.map((text) => ({ text, quote: '', chunkId: 'c' })), visual: { kind: 'none', title: '', columns: [], items: [] }, chunkIds: [], itemIds: [], updatedAt: 1, v: 3, ...o }) as LearnSection;

describe('choosing scenes on the Mac', () => {
  beforeEach(async () => { (globalThis as any).indexedDB = new IDBFactory(); await __resetDbForTests(); });
  afterEach(() => setBackend(undefined as any));

  it('keeps a sound scene, and "none" as null', async () => {
    reply([[draft(1), none(2)]]);
    const { scenes } = await chooseScenes('L', steps);
    expect(scenes[steps[0].text]).toMatchObject({ f: 'dna', start: { lesion: 'bulky' }, stages: [{ to: 0, set: { gap: 12 } }] });
    expect(scenes[steps[1].text]).toBeNull();
  });
  it('asks again when the check says a scene would mislead, and drops it if the second is no better', async () => {
    const asked = reply([[draft(1), none(2)], [draft(1)]], [[{ step: 1, why: 'wrong strand' }], [{ step: 1, why: 'still wrong' }]]);
    expect((await chooseScenes('L', steps)).scenes[steps[0].text]).toBeNull();
    expect(asked[2]).toContain('PROBLEM: wrong strand');
  });
  it('never keeps a scene with a state that does not exist, and leaves a step the reply missed for next time', async () => {
    const bad = draft(1, { start: [{ key: 'lesion', value: 'purple' }] });
    reply([[bad], [bad]]);
    const { scenes } = await chooseScenes('L', steps);
    expect(scenes).toEqual({ [steps[0].text]: null });
  });
  it('labels every bar and never opens a chart empty', () => {
    const s = toScene({ step: 1, family: 'chart', start: [], names: [{ key: 'a', value: 'Taq' }, { key: 'b', value: 'Pfu' }], stages: [{ to: 0, set: [], show: ['y'] }, { to: 1, set: [{ key: 'a', value: '1' }, { key: 'b', value: '0.3' }], show: [] }] }, 'One is fast. The other is slow and careful.')!;
    expect(s.stages[0]).toMatchObject({ set: { a: 1, b: 0.3 }, show: ['a', 'b'] });
    expect(s.start).toEqual({ grow: 1 });
  });

  it('draws in a trace from the start, and never calls sound DNA damaged', () => {
    expect(toScene({ step: 1, family: 'chart', start: [{ key: 'kind', value: 'trace' }], names: [], stages: [{ to: 0, set: [], show: ['peak'] }] }, 'Each peak is one base.')!.stages[0].set!.grow).toBe(1);
    expect(toScene({ step: 1, family: 'dna', start: [], names: [], stages: [{ to: 0, set: [{ key: 'open', value: '1' }], show: ['top'] }] }, 'The strands part.')!.names!.top).toBe('one strand');
  });

  it('takes the next lecture you will study, waits for later ones to be merged, and stops when all are done', async () => {
    const d = await db(), folded = { at: 1, sig: 's', folded: true as const };
    for (const n of [1, 2, 3, 4, 5, 6]) await d.put('lectures', { id: `L${n}`, moduleId: 'M', number: n, title: `T${n}`, iloIds: ['O'] } as any);
    await d.put('sections', sec('L1', ['Read already here.', 'Read as well here.'], { readTo: 2, seenAt: 1 } as any));
    await d.put('sections', sec('L2', ['Merged step text.', 'Hidden step text.'].map(String), { repeats: folded, points: [{ text: 'Merged step text.', quote: '', chunkId: 'c' }, { text: 'Hidden step text.', quote: '', chunkId: 'c', repeatOf: 'fold:x' }] }));
    await d.put('sections', sec('L5', ['Not merged yet, one.', 'Not merged yet, two.']));
    await d.put('sections', sec('L6', ['Merged, further on.', 'Merged, further on two.'], { repeats: folded }));
    const asked = reply([[draft(1)], [draft(1), none(2)]]);
    expect(await scenesNext('M')).toMatchObject({ lecture: { id: 'L2' }, steps: 1, scenes: 1 });
    expect(asked[0]).not.toContain('Hidden');
    expect(await scenesNext('M')).toMatchObject({ lecture: { id: 'L6' }, steps: 2, scenes: 1 });
    const n = asked.length;
    expect(await scenesNext('M')).toBeNull(); // L5 is still waiting for its merge
    expect(asked).toHaveLength(n); // and finished lectures cost nothing
    const s = (await d.get('sections', 'L2|O'))!;
    expect(await sceneFor(s, 'Merged step text.')).toMatchObject({ f: 'dna' });
    expect(await sceneFor(s, 'Reworded step text.')).toBeNull();
    expect(await kvGet(sceneKey('L6|O'), undefined)).toMatchObject({ steps: { 'Merged, further on two.': null } });
  });

  it('looks again at steps nothing suited once there are new families, and keeps good scenes', async () => {
    const d = await db(), good = toScene(draft(1), 'Has a scene.');
    await d.put('lectures', { id: 'L1', moduleId: 'M', number: 1, title: 'T', iloIds: ['O'] } as any);
    await d.put('sections', sec('L1', ['Has a scene.', 'Had none.', 'Had none either.'], { repeats: { at: 1, sig: 's', folded: true } }));
    await d.put('kv', { upd: 1, steps: { 'Has a scene.': good, 'Had none.': null, 'Had none either.': null } }, sceneKey('L1|O'));
    expect(await scenesLeft('M')).toBe(2);
    reply([[draft(1)]]); // the reply forgets the second step
    expect(await scenesNext('M')).toMatchObject({ steps: 2, scenes: 1 });
    expect(await kvGet(sceneKey('L1|O'), undefined)).toMatchObject({ steps: { 'Has a scene.': good, 'Had none.': { f: 'dna' } } });
    expect(await scenesLeft('M')).toBe(1); // so it is still waiting, not settled by its old answer
    reply([[none(1)]]);
    await scenesNext('M');
    expect(await scenesLeft('M')).toBe(0);
  });

  it('survives a sync, newest first', () => {
    const names = ['modules', 'files', 'chunks', 'ilos', 'lectures', 'sections', 'items', 'attempts', 'sessions', 'essays', 'papers', 'kv'];
    const snap = (upd: number) => ({ app: 'ilo-study', version: 1, exportedAt: 0, stores: { ...Object.fromEntries(names.map((n) => [n, []])), kv: [{ key: sceneKey('A'), value: { upd, steps: { x: null } } }] } }) as any;
    for (const [a, b] of [[1, 2], [2, 1]]) expect(((mergeSnapshots(snap(a), snap(b)) as any).stores.kv).find((k: any) => k.key === sceneKey('A')).value.upd).toBe(2);
  });
});
