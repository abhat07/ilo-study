import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { saveConfirmedIlos } from '../src/ingest/pipeline';
import type { Chunk, Module } from '../src/types';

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
