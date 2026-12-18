import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { buildLectures, saveLecture } from '../src/learn/lectures';
import type { Chunk, SourceFile } from '../src/types';

const file = (id: string, relPath: string): SourceFile => ({
  id, moduleId: 'G', name: relPath.split('/').pop()!, relPath, kind: 'pptx', size: 1, hash: id, uploadedAt: 1, hasIlos: false, status: 'active', version: 1,
} as SourceFile);

describe('Edit lectures with a file shared by two lectures', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });

  it('saving an unrelated change on L11 keeps the shared slides in L11 and L12', async () => {
    const d = await db();
    await d.put('files', file('gwas', 'Genetics/L11-12 GWAS/GWAS slides.pptx'));
    const first = await buildLectures('G');
    const L11 = first.find((l) => l.number === 11)!;
    expect(first.find((l) => l.number === 12)!.fileIds).toEqual(['gwas']);
    await saveLecture({ ...L11, title: 'GWAS part 1' });
    const after = await buildLectures('G');
    expect(after.find((l) => l.number === 11)!.fileIds).toEqual(['gwas']);
    expect(after.find((l) => l.number === 12)!.fileIds).toEqual(['gwas']);
  });

  it('a file you moved out of a lecture stays out', async () => {
    const d = await db();
    await d.put('files', file('a', 'Genetics/L5 Topic/a.pptx'));
    const [L5] = await buildLectures('G');
    await saveLecture({ ...L5, fileIds: [] });
    await saveLecture({ id: 'G-L6', moduleId: 'G', number: 6, title: 'Six', fileIds: ['a'], iloIds: [], updatedAt: 1 });
    const after = await buildLectures('G');
    expect(after.find((l) => l.number === 5)!.fileIds).toEqual([]);
    expect(after.find((l) => l.number === 6)!.fileIds).toEqual(['a']);
  });
});

it('an ILO labelled with a bare lecture number goes to that lecture, whatever its passages match', async () => {
  (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests();
  const d = await db();
  await d.put('files', file('a', 'Genetics/L18 Conservation/a.pptx'));
  await d.put('files', file('b', 'Genetics/L19 Markers/b.pptx'));
  await d.put('chunks', { id: 'a|1', moduleId: 'G', fileId: 'a', fileName: 'a.pptx', locator: { kind: 'slide', slide: 1 }, text: 'barcoding', hash: 'x', ocr: false, iloIds: ['G-1'], mappedBy: 'ai', status: 'active', updatedAt: 1 } as Chunk);
  await d.put('ilos', { id: 'G-1', moduleId: 'G', text: 'Understand DNA barcoding', lecture: ' 19 ', order: 0 });
  const ls = await buildLectures('G');
  expect(ls.filter((l) => l.iloIds.includes('G-1')).map((l) => l.number)).toEqual([19]);
});
