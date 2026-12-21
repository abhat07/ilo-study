import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { dropDrawings, rewordDrawingQuestions } from '../src/learn/diagrams';
import { newCard } from '../src/engine/scheduler';
import type { Item } from '../src/types';
import { setBackend } from '../src/ai/client';
import { selfMark } from '../src/engine/marking';

const item = (id: string, p: Partial<Item> = {}): Item => ({
  id, moduleId: 'M', iloIds: [], type: 'short', level: 2, transfer: false, prompt: 'Explain PCR.', options: [], correctIndex: 0, distractorWhy: [],
  answer: 'Denature, anneal and extend.', acceptedAnswers: [], steps: [], explanation: '', rubric: [{ point: 'Denaturation', marks: 1 }],
  elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '', source: { chunkId: '', fileName: 'x', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' },
  cacheKey: id, model: 'm', createdAt: 1, status: 'active', card: newCard(), seenCount: 0, ...p,
});

describe('dropDrawings', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  afterEach(() => setBackend(undefined as any));

  it('removes diagram rubric points, preserves feedback diagrams and lowers the full-mark total', async () => {
    const store = await db();
    await store.put('items', item('draw', { diagram: { ask: 'a PCR cycle', model: { kind: 'parts', title: '', columns: [], items: [] } }, rubric: [{ point: 'Diagram: a PCR cycle', marks: 1 }, { point: 'Denaturation', marks: 1 }] }));
    await store.put('items', item('plain', { rubric: [{ point: 'Names the drawback', marks: 1 }] }));

    expect(await dropDrawings('M')).toBe(1);
    const cleaned = await store.get('items', 'draw');
    expect(cleaned?.diagram?.ask).toBe('a PCR cycle');
    expect(cleaned?.rubric.map((point) => point.point)).toEqual(['Denaturation']);
    expect(cleaned?.rubric.reduce((sum, point) => sum + point.marks, 0)).toBe(1);
    expect(selfMark(cleaned!, [true]).score).toBe(1);
    expect(cleaned?.editedAt).toBeTypeOf('number');
    expect((await store.get('items', 'plain'))?.rubric).toEqual([{ point: 'Names the drawback', marks: 1 }]);
  });

  it('keeps the original total marks when rewording and retires a failed rewrite whose prompt still asks for a drawing', async () => {
    const store = await db();
    await store.put('items', item('a-ok', { prompt: 'Draw and label a PCR cycle.', rubric: [{ point: 'Draw the stages', marks: 2 }, { point: 'Names the enzymes', marks: 1 }] }));
    await store.put('items', item('z-bad', { prompt: 'Sketch the structure of a plasmid.', rubric: [{ point: 'Sketches the origin', marks: 2 }] }));
    setBackend(async () => ({ questions: [
      { n: 1, action: 'rewrite', prompt: 'Describe a PCR cycle and name its enzymes.', answer: 'Denaturation, annealing and extension use specific enzymes.', guide: '', rubric: [{ point: 'Describes the stages', marks: 2 }, { point: 'Names the enzymes', marks: 1 }] },
      { n: 2, action: 'rewrite', prompt: 'Describe the plasmid origin.', answer: 'The origin is where replication begins.', guide: '', rubric: [{ point: 'Describes the origin', marks: 1 }] },
    ] }));

    expect(await rewordDrawingQuestions('M')).toBe(2);
    const rewritten = await store.get('items', 'a-ok');
    const mismatch = await store.get('items', 'z-bad');
    expect(rewritten?.drawingFree).toBe(true);
    expect(rewritten?.rubric.reduce((sum, point) => sum + point.marks, 0)).toBe(3);
    expect(rewritten?.prompt).toBe('Describe a PCR cycle and name its enzymes.');
    expect(mismatch?.drawingFree).toBe(true);
    expect(mismatch?.status).toBe('retired');
    expect(mismatch?.rubric).toEqual([{ point: 'Sketches the origin', marks: 2 }]);
    expect(await rewordDrawingQuestions('M')).toBeNull();
  });
});
