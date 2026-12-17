import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { buildLectures, saveLecture } from '../src/learn/lectures';
import type { SourceFile } from '../src/types';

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
