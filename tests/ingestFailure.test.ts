import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import type { Chunk, SourceFile } from '../src/types';

vi.mock('../src/ingest/extract', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/ingest/extract')>();
  return { ...actual, extract: vi.fn().mockRejectedValue(new Error('Extraction failed')) };
});

import { ingestFiles } from '../src/ingest/pipeline';

describe('failed re-ingestion', () => {
  beforeEach(async () => {
    (globalThis as any).indexedDB = new IDBFactory();
    __resetDbForTests();
    const d = await db();
    const file: SourceFile = {
      id: 'old-file', moduleId: 'M', name: 'Lecture.txt', kind: 'text', size: 10, hash: 'old-hash', uploadedAt: 1,
      hasIlos: false, status: 'active', version: 1, chunkCount: 1, ocrCount: 0,
    };
    const chunk: Chunk = {
      id: 'Lecture.txt|p1', moduleId: 'M', fileId: file.id, fileName: file.name,
      locator: { kind: 'page', page: 1 }, text: 'Existing usable passage', hash: 'old-chunk-hash', ocr: false,
      iloIds: [], mappedBy: 'none', status: 'active', updatedAt: 1,
    };
    await d.put('files', file);
    await d.put('chunks', chunk);
  });

  it('keeps the existing version active when replacement extraction fails', async () => {
    const result = await ingestFiles('M', [new File(['replacement'], 'Lecture.txt')], () => {});
    const d = await db();

    expect(result.results[0].outcome).toBe('error');
    expect((await d.get('files', 'old-file'))?.status).toBe('active');
    expect((await d.get('chunks', 'Lecture.txt|p1'))).toMatchObject({ status: 'active', text: 'Existing usable passage' });
    expect(await d.count('files')).toBe(1);
  });
});
