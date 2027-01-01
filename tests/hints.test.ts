import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { RefusedError, setBackend } from '../src/ai/client';
import { listGaps } from '../src/learn/gaps';
import { writeHints } from '../src/learn/hints';
import { newCard } from '../src/engine/scheduler';
import type { Item } from '../src/types';

const item = (p: Partial<Item>): Item => ({
  id: 'q', moduleId: 'M', iloIds: ['O1'], type: 'cloze', level: 1, transfer: false, prompt: 'some changes are ____ okay', options: [], correctIndex: 0, distractorWhy: [],
  answer: 'conservative', acceptedAnswers: [], steps: [], explanation: '', rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
  source: { chunkId: '', fileName: 'x', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' }, cacheKey: 'k', model: 'm', createdAt: 1,
  status: 'active', card: newCard(), seenCount: 0, ...p,
});

describe('question hints', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  afterEach(() => setBackend(undefined as any));

  it('writes hints, puts answered questions first and does not retry a give-away hint', async () => {
    const d = await db();
    await d.put('items', item({ id: 'new', prompt: 'NEW question', seenCount: 0, lectureId: '1' }));
    await d.put('items', item({ id: 'answered', prompt: 'ANSWERED question', seenCount: 1, lectureId: '2' }));
    await d.put('items', item({ id: 'retired', status: 'retired' }));
    let user = '';
    setBackend(async (call) => {
      user = call.user;
      return { questions: [{ n: 1, hint: 'Think about what changes after a substitution.' }, { n: 2, hint: 'A conservative replacement may preserve function.' }] };
    });
    expect(await writeHints('M')).toBe(1);
    expect(user.indexOf('ANSWERED question')).toBeLessThan(user.indexOf('NEW question'));
    expect((await d.get('items', 'answered'))!.hint).toBe('Think about what changes after a substitution.');
    expect((await d.get('items', 'new'))!.hint).toBe('');
    expect((await d.get('items', 'retired'))!.hint).toBeUndefined();
    expect(await writeHints('M')).toBeNull();
  });

  it('a declined or missing question does not cost the rest of the batch their hints', async () => {
    const d = await db();
    for (let i = 0; i < 6; i++) await d.put('items', item({ id: `q${i}`, prompt: i === 3 ? 'BAD ____' : `fine ${i} ____` }));
    setBackend(async (call) => {
      if (call.user.includes('BAD')) throw new RefusedError('declined');
      return { questions: [{ n: 1, hint: 'Think about the mechanism.' }] }; // only ever answers the first
    });
    expect(await writeHints('M')).toBe(5);
    expect((await d.get('items', 'q3'))!.hint).toBeUndefined(); // not done: asked for again
    expect(Object.keys(await listGaps())).toEqual(['hint|q3']);
  });
});
