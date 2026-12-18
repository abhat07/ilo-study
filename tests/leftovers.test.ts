import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { mockRespond } from '../src/ai/mock';
import { setBackend, type JsonCall } from '../src/ai/client';
import { newCard } from '../src/engine/scheduler';
import { unlocked } from '../src/engine/session';
import { foldRepeats } from '../src/learn/dedupe';
import { buildLectures } from '../src/learn/lectures';
import { evenOptions } from '../src/learn/lengths';
import { latestScores, lectureState } from '../src/learn/progress';
import { localCloze, mendGaps, sectionsForApi, sectionsToWrite, writeLecture } from '../src/learn/sections';
import { relinkSplit } from '../src/learn/split';
import { mergeSection } from '../src/sync/merge';
import type { Chunk, Ilo, Item, LearnSection, Lecture, SourceFile } from '../src/types';

const M = 'M';
const ilo = (id: string, lecture = ''): Ilo => ({ id, moduleId: M, text: 'Describe the steps of the polymerase chain reaction', lecture, order: 0 });
const file = (status: SourceFile['status'] = 'active'): SourceFile => ({ id: 'f', moduleId: M, name: 'Lecture_01_PCR.pdf', kind: 'pdf', size: 1, hash: 'h', uploadedAt: 1, hasIlos: false, status, version: 1, chunkCount: 1, ocrCount: 0 });
const chunk = { id: 'c', moduleId: M, fileId: 'f', fileName: 'Lecture_01_PCR.pdf', locator: { kind: 'page', page: 1 }, hash: 'c', ocr: false, iloIds: ['A'], mappedBy: 'ai', status: 'active', updatedAt: 1,
  text: 'The polymerase chain reaction copies a chosen stretch of DNA many millions of times in a tube. Each cycle starts with denaturation, where heating to about 95 degrees separates the two DNA strands. During annealing the temperature drops so that the short primers can bind to their matching sequences on each strand.' } as Chunk;
const lec = (n: number, iloIds: string[], fileIds: string[] = []): Lecture => ({ id: `${M}-L${n}`, moduleId: M, number: n, title: 't', fileIds, iloIds, updatedAt: 1 });
const sec = (lectureId: string, iloId: string, p: Partial<LearnSection> = {}): LearnSection => ({
  id: `${lectureId}|${iloId}`, moduleId: M, lectureId, iloId, order: 0, title: iloId, intro: '', points: [], visual: { kind: 'none', title: '', columns: [], items: [] }, chunkIds: [], itemIds: [], updatedAt: 1, v: 3, ...p,
});
const pt = { text: 'x', quote: 'x', chunkId: 'c' };
const item = (id: string, p: Partial<Item>): Item => ({
  id, moduleId: M, iloIds: ['A'], type: 'short', level: 2, transfer: false, prompt: id, options: [], correctIndex: 0, distractorWhy: [], answer: 'a', acceptedAnswers: [], steps: [], explanation: '', rubric: [],
  elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '', source: { chunkId: 'c', fileName: 'x', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' }, cacheKey: id, model: 'm', createdAt: 1, status: 'active', card: newCard(), seenCount: 0, ...p,
});
const mock = () => { const n = { calls: 0 }; setBackend(async (c: JsonCall) => { n.calls++; return mockRespond({ ...c, user: (c.prefix ? c.prefix + '\n\n' : '') + c.user }); }); return n; };

beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
afterEach(() => setBackend(null));

it('a lecture ignores lessons for ILOs it no longer has', () => {
  const L = lec(2, ['A']);
  const st = lectureState(L, [sec(L.id, 'GONE', { points: [pt] }), sec(L.id, 'A', { points: [pt], order: 1 })], new Map(), latestScores([]));
  expect(st).toMatchObject({ expected: 1, sections: 1, currentSectionId: `${L.id}|A` });
});

it('a gap is always made, even in a word with an apostrophe, dash or Greek letter', () => {
  expect(localCloze({ text: "It is the difference between a population's average fitness and the top." }, 'populations population')).toEqual({ prompt: "It is the difference between a ____'s average fitness and the top.", answer: 'population' });
  for (const text of ['In the Ac–Ds system a transposase acts.', 'The enzyme β-galactosidase cuts it.', 'Cells use 5′-phosphorylation here.']) {
    const cz = localCloze({ text })!;
    expect(cz.prompt.replace('____', cz.answer)).toBe(text);
    expect(cz.prompt).toContain('____');
  }
});

it('mends saved gapless questions and leaves good ones alone', async () => {
  const d = await db();
  await d.put('items', item('bad', { type: 'cloze', prompt: "Genetic load compares a population's fitness with the maximum.", answer: 'populations' }));
  await d.put('items', item('good', { type: 'cloze', prompt: 'DNA is copied by ____.', answer: 'polymerase' }));
  expect(await mendGaps()).toBe(1);
  expect((await d.get('items', 'bad'))!.prompt).toContain('____');
  expect((await d.get('items', 'good'))!.editedAt).toBeUndefined();
  expect(await mendGaps()).toBe(0);
});

it('an empty lesson is rewritten once its lecture has material, even if you clicked past it', async () => {
  const d = await db(), L = lec(1, ['A'], ['f']);
  await d.put('ilos', ilo('A')); await d.put('lectures', L);
  await d.put('sections', sec(L.id, 'A', { seenAt: 5 }));
  expect(await sectionsToWrite(L)).toEqual([]); // nothing to write it from
  await d.put('files', file()); await d.put('chunks', chunk);
  expect(await sectionsToWrite(L)).toEqual(['A']);
  mock();
  expect(await writeLecture(L)).toBeUndefined();
  const s = (await d.get('sections', `${L.id}|A`))!;
  expect(s.points.length).toBeGreaterThan(0);
  expect(s.seenAt).toBeUndefined();
  expect(await sectionsToWrite(L)).toEqual([]);
});

it('a lesson that keeps failing its check stops costing money in the browser, and stays clicked past', async () => {
  const d = await db(), L = lec(1, ['A'], ['f']);
  await d.put('ilos', ilo('A')); await d.put('lectures', L); await d.put('files', file()); await d.put('chunks', chunk);
  await d.put('sections', sec(L.id, 'A', { seenAt: 5 }));
  let calls = 0;
  setBackend(async () => { calls++; return { title: '', intro: '', points: [], questions: [] }; });
  for (let i = 0; i < 4; i++) await writeLecture(L);
  expect(calls).toBe(2);
  expect(await sectionsForApi(L)).toEqual([]);
  expect((await d.get('sections', `${L.id}|A`))!.seenAt).toBe(5);
});

it('a lecture with nothing left is emptied once, and its empty lesson is not retried (fixes 3 and 5 together)', async () => {
  const d = await db();
  await d.put('lectures', lec(0, ['A'])); await d.put('sections', sec('M-L0', 'A'));
  await d.put('ilos', ilo('A', '1')); await d.put('files', file()); await d.put('chunks', chunk);
  const out = await buildLectures(M);
  expect(out.map((l) => l.id)).toEqual(['M-L1']);
  const L0 = (await d.get('lectures', 'M-L0'))!;
  expect(L0).toMatchObject({ iloIds: [], fileIds: [] });
  expect(await sectionsToWrite(L0)).toEqual([]);
  expect(await sectionsToWrite(out[0])).toEqual(['A']);
  await buildLectures(M);
  expect((await d.get('lectures', 'M-L0'))!.updatedAt).toBe(L0.updatedAt); // no endless re-saving
});

it('a lecture emptied while its lesson is being written does not break the write', async () => {
  const d = await db(), L = lec(1, ['A'], ['f']);
  await d.put('ilos', ilo('A')); await d.put('lectures', L); await d.put('files', file()); await d.put('chunks', chunk);
  setBackend(async (c: JsonCall) => {
    await d.put('files', file('removed')); await d.delete('ilos', 'other');
    await d.put('lectures', { ...lec(2, ['A']), userEdited: true });
    await buildLectures(M);
    return mockRespond({ ...c, user: (c.prefix ? c.prefix + '\n\n' : '') + c.user });
  });
  expect(await writeLecture(L)).toBeUndefined();
  expect((await d.get('lectures', L.id))!.iloIds).toEqual([]);
});

it('sync keeps the written lesson over an empty one you clicked past', () => {
  const empty = sec('L', 'A', { seenAt: 5, updatedAt: 9 }), full = sec('L', 'A', { points: [pt], itemIds: ['q'], updatedAt: 7 });
  expect(mergeSection(empty, full)).toEqual(full);
  expect(mergeSection(full, empty)).toEqual(full);
});

it('option rewriting leaves questions on removed ILOs retired, and retires revived ones', async () => {
  const d = await db();
  await d.put('ilos', ilo('A'));
  const uneven = ['Yes', 'No', 'A very much longer option that stands out', 'Maybe'];
  await d.put('items', item('old', { type: 'mcq', iloIds: ['GONE'], options: uneven, status: 'retired', flagReason: 'Options uneven in length' }));
  await d.put('items', item('revived', { type: 'mcq', iloIds: ['GONE'], options: ['aaaa', 'bbbb', 'cccc', 'dddd'] }));
  await d.put('items', item('fine', { type: 'mcq', options: ['aaaa', 'bbbb', 'cccc', 'dddd'] }));
  const n = mock();
  expect(await evenOptions(M)).toBeNull();
  expect(n.calls).toBe(0);
  expect((await d.get('items', 'old'))!.status).toBe('retired');
  expect((await d.get('items', 'revived'))!).toMatchObject({ status: 'retired', flagReason: 'ILO removed' });
  expect((await d.get('items', 'fine'))!.status).toBe('active');
});

it('a hidden lesson question does not absorb one in the lesson you can see', async () => {
  const d = await db();
  await d.put('lectures', lec(1, [])); await d.put('lectures', lec(2, ['A']));
  await d.put('items', item('hidden', { sectionId: 'M-L1|A', lectureId: 'M-L1' }));
  await d.put('items', item('shown', { sectionId: 'M-L2|A', lectureId: 'M-L2', createdAt: 2 }));
  setBackend(async () => ({ groups: [[1, 2]] }));
  await foldRepeats(M);
  expect((await d.get('items', 'shown'))!.status).toBe('active');
});

it('a card waiting on a lesson unlocks when that ILO is started in its new lecture', () => {
  const card = item('card', { needs: ['M-L2|A'] });
  expect(unlocked(card, new Set(['M-L2|B']))).toBe(false);
  expect(unlocked(card, new Set(['M-L1|A']))).toBe(true);
});

it('splitting a transcript keeps its questions: they move to the part with their quote', async () => {
  const d = await db();
  const quote = 'heating to about 95 degrees separates the two DNA strands';
  const reason = 'File removed: both.txt';
  await d.put('files', { ...file('removed'), id: 'old', name: 'both.txt' });
  await d.put('files', { ...file(), id: 'new', name: 'L1 transcript (first part).txt' });
  await d.put('chunks', { ...chunk, id: 'old|1', fileId: 'old', text: '', status: 'removed' });
  await d.put('chunks', { ...chunk, id: 'new|1', fileId: 'new', fileName: 'L1 transcript (first part).txt', hash: 'n' });
  await d.put('ilos', ilo('A'));
  await d.put('lectures', lec(1, ['A'], ['new'])); await d.put('lectures', lec(2, []));
  await d.put('sections', sec('M-L1', 'A', { points: [{ text: 'x', quote, chunkId: 'old|1' }], itemIds: ['q', 'bad'], readTo: 1 }));
  const src = (q: string) => ({ chunkId: 'old|1', fileName: 'both.txt', locator: { kind: 'page', page: 1 } as const, quote: q, chunkHash: 'o' });
  const was = { status: 'retired' as const, flagReason: reason, source: src(quote), seenCount: 2 };
  await d.put('items', item('q', { ...was, sectionId: 'M-L1|A', lectureId: 'M-L1' }));
  await d.put('items', item('pool', was));
  await d.put('items', item('bad', { ...was, sectionId: 'M-L1|A', lectureId: 'M-L1', source: src('words that are in neither part of it') }));
  await d.put('items', item('hidden', { ...was, sectionId: 'M-L2|A', lectureId: 'M-L2' }));
  await d.put('items', item('noilo', { ...was, iloIds: ['GONE'] }));
  await d.put('items', item('repeat', { ...was, flagReason: 'Repeat of another question (kept q)' }));
  expect(await relinkSplit()).toBe(2);
  const q = (await d.get('items', 'q'))!;
  expect(q).toMatchObject({ status: 'active', seenCount: 2, source: { chunkId: 'new|1', chunkHash: 'n' } });
  expect(q.flagReason).toBeUndefined();
  for (const id of ['bad', 'hidden', 'noilo', 'repeat']) expect((await d.get('items', id))!.status).toBe('retired');
  const s = (await d.get('sections', 'M-L1|A'))!;
  expect([s.points[0].chunkId, s.readTo]).toEqual(['new|1', 1]);
  expect(await relinkSplit()).toBe(0);
});
