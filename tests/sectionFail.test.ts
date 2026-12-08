import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db, kvGet, kvSet } from '../src/db';
import { mockRespond } from '../src/ai/mock';
import { AiUnavailableError, setBackend, type JsonCall } from '../src/ai/client';
import { SECTION_FAIL_LIMIT, ensureSections, handedOver, sectionIdOf, sectionsForApi, sectionsToWrite, writeLecture } from '../src/learn/sections';
import type { Chunk, Ilo, Lecture, Module, SourceFile } from '../src/types';

const T0 = new Date('2026-11-20T10:00:00Z').getTime();
const mod: Module = { id: 'LIFE50016', short: 'AMB', name: 'Applied Molecular Biology', createdAt: T0, updatedAt: T0, ilosAt: T0, iloStatus: 'confirmed' };
const ilo: Ilo = { id: 'AMB-01', moduleId: mod.id, text: 'Describe the steps of the polymerase chain reaction', lecture: '', order: 1 };
const file: SourceFile = { id: 'f1', moduleId: mod.id, name: 'Lecture_01_PCR.pdf', kind: 'pdf', size: 1, hash: 'h1', uploadedAt: T0, hasIlos: false, status: 'active', version: 1, chunkCount: 1, ocrCount: 0 };
const chunk: Chunk = {
  id: 'Lecture_01_PCR.pdf|p1', moduleId: mod.id, fileId: 'f1', fileName: file.name, locator: { kind: 'page', page: 1 },
  text: 'The polymerase chain reaction copies a chosen stretch of DNA many millions of times in a tube. Each cycle starts with denaturation, where heating to about 95 degrees separates the two DNA strands. During annealing the temperature drops so that the short primers can bind to their matching sequences on each strand. In extension the Taq polymerase adds nucleotides to the end of each primer to make new strands.',
  hash: 'c1', ocr: false, iloIds: ['AMB-01'], mappedBy: 'lexical', status: 'active', updatedAt: T0,
};
const lecture: Lecture = { id: 'lec1', moduleId: mod.id, number: 1, title: 'PCR', fileIds: ['f1'], iloIds: ['AMB-01'], updatedAt: T0 };
const key = `sectionFail:${sectionIdOf(lecture.id, ilo.id)}`;

async function setup() {
  (globalThis as any).indexedDB = new IDBFactory();
  __resetDbForTests();
  const d = await db();
  await d.put('modules', mod); await d.put('ilos', ilo); await d.put('files', file); await d.put('chunks', chunk); await d.put('lectures', lecture);
}
const failing = (err: Error) => { const n = { calls: 0 }; setBackend(async () => { n.calls++; throw err; }); return n; };

describe('paid section failures', () => {
  afterEach(() => setBackend(null));

  it('hands a section to the computer after two paid failures and stops calling the API', async () => {
    await setup();
    const n = failing(new AiUnavailableError('api', 'The model response was cut off.', true));
    expect(await writeLecture(lecture)).toBe('The model response was cut off.');
    expect(await kvGet(key, 0)).toBe(1);
    const r2 = await ensureSections(lecture);
    expect(r2).toEqual({});
    expect(await handedOver(lecture)).toBe(true);
    expect(await sectionsForApi(lecture)).toEqual([]);
    expect(await kvGet(key, 0)).toBe(SECTION_FAIL_LIMIT);
    expect(n.calls).toBe(2);
    expect(await ensureSections(lecture)).toEqual({});
    expect(n.calls).toBe(2);
    // the Mac writer iterates sectionsToWrite on a fresh database: the section is still listed
    expect(await sectionsToWrite(lecture)).toEqual(['AMB-01']);
  });

  it('does not count unpaid failures', async () => {
    await setup();
    failing(new AiUnavailableError('api', 'rate limited'));
    await writeLecture(lecture); await writeLecture(lecture); await writeLecture(lecture);
    expect(await kvGet(key, 0)).toBe(0);
  });

  it('clears the count after a successful write', async () => {
    await setup();
    failing(new AiUnavailableError('api', 'malformed', true));
    await writeLecture(lecture);
    expect(await kvGet(key, 0)).toBe(1);
    setBackend(async (c: JsonCall) => mockRespond({ ...c, user: (c.prefix ? c.prefix + '\n\n' : '') + c.user }));
    expect(await writeLecture(lecture)).toBeUndefined();
    expect(await (await db()).getAll('sections')).toHaveLength(1);
    expect(await kvGet(key, 0)).toBe(0);
  });

  it('skips a handed-over section but still tries the others; a background section can be handed over', async () => {
    await setup();
    const d = await db();
    await d.put('ilos', { ...ilo, id: 'AMB-02', order: 2 });
    await d.put('chunks', { ...chunk, id: 'c2', hash: 'c2', iloIds: ['AMB-01', 'AMB-02'] });
    const two: Lecture = { ...lecture, iloIds: ['AMB-01', 'AMB-02'] };
    const keyOf = (id: string) => `sectionFail:${sectionIdOf(two.id, id)}`;
    await kvSet(keyOf('AMB-01'), SECTION_FAIL_LIMIT);
    expect(await sectionsForApi(two)).toEqual(['AMB-02']);
    const n = failing(new AiUnavailableError('api', 'cut off', true));
    await writeLecture(two);
    expect(n.calls).toBe(1);
    expect(await kvGet(keyOf('AMB-02'), 0)).toBe(1);
    // B (the second, background section) reaches the limit while A is written first
    await kvSet(keyOf('AMB-01'), 0);
    await kvSet(keyOf('AMB-02'), SECTION_FAIL_LIMIT - 1);
    setBackend(async (c: JsonCall) => {
      if (c.user.includes('AMB-02') && !c.user.includes('AMB-01')) throw new AiUnavailableError('api', 'cut off', true);
      return mockRespond({ ...c, user: (c.prefix ? c.prefix + '\n\n' : '') + c.user });
    });
    await writeLecture(two);
    expect(await handedOver(two)).toBe(true);
  });
});
