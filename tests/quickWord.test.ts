import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetDbForTests } from '../src/db';
import { setBackend } from '../src/ai/client';
import * as client from '../src/ai/client';
import { checkWord } from '../src/engine/marking';
import type { Item, MarkDetail } from '../src/types';

const item = (type: Item['type']) => ({ id: 'q', type, prompt: 'The ____ makes ATP.', answer: 'mitochondrion', acceptedAnswers: [], iloIds: [], options: [], steps: [], source: { chunkId: 'c', quote: 'q' } }) as unknown as Item;
const miss: MarkDetail = { by: 'auto', score: 0, reasoning: '' };

describe('the AI check of a typed word in MCQ practice', () => {
  const ask = vi.fn();
  const ready = (on: boolean) => vi.spyOn(client, 'aiStatus').mockResolvedValue({ ready: on, spent: 0, cap: 5 });
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); ask.mockReset(); setBackend(ask); ready(true); });
  afterEach(() => { setBackend(null); vi.restoreAllMocks(); });

  it('accepts a word that means the same, and pays once for the same word', async () => {
    ask.mockResolvedValue({ acceptable: true, explanation: 'Same organelle.', beyond_materials: '' });
    expect((await checkWord(item('cloze'), 'powerhouse', miss))?.mark).toMatchObject({ by: 'ai', score: 1 });
    await checkWord(item('cloze'), 'Powerhouse', miss);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('keeps a wrong word wrong, with the reason', async () => {
    ask.mockResolvedValue({ acceptable: false, explanation: 'That makes protein.', beyond_materials: '' });
    expect(await checkWord(item('cloze'), 'ribosome', miss)).toEqual({ mark: miss, why: 'That makes protein.' });
  });

  it('never asks about other question types, a match or a skip', async () => {
    for (const t of ['mcq', 'multi', 'order', 'number'] as const) expect(await checkWord(item(t), 'x', miss)).toBeNull();
    expect(await checkWord(item('cloze'), 'mitochondrion', { ...miss, score: 1 })).toBeNull();
    expect(await checkWord(item('cloze'), '', miss)).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });

  it("leaves the app's mark when AI is off or fails", async () => {
    ask.mockRejectedValue(new Error('down'));
    expect(await checkWord(item('cloze'), 'ribosome', miss)).toBeNull();
    ask.mockClear(); ready(false);
    expect(await checkWord(item('cloze'), 'ribosome', miss)).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });
});
