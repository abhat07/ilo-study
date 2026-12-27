import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { setBackend, type JsonCall } from '../src/ai/client';
import { checkKeys, KEY_REASON } from '../src/learn/keys';
import type { Item } from '../src/types';

const q = (over: Partial<Item> = {}) => ({
  id: 'a', moduleId: 'M', type: 'mcq', status: 'active', seenCount: 1, prompt: 'Which one?', options: ['w', 'x', 'y', 'z'], correctIndex: 1, answer: 'x',
  distractorWhy: ['Wrong: SECRET', 'Correct: SECRET', 'Wrong: c', 'Wrong: d'], source: { chunkId: 'c', quote: 'a quote' }, ...over,
}) as unknown as Item;
/** Replies with what each reading picks (as printed, from 1), then the reasons. */
const reply = (first: number[], second: number[], options?: unknown[]) => {
  const calls: JsonCall[] = [];
  setBackend(async (c) => {
    calls.push(c);
    if (c.purpose === 'answer reasons check') return { questions: options ? [{ n: 1, options }] : [] };
    return { questions: [{ n: 1, working: '', right: c.tier === 'BULK' ? first : second }] };
  });
  return calls;
};
const why = (right: number) => [4, 3, 2, 1].map((n) => ({ n, right: n === right, text: 'why ' + n }));

describe('answer and reason check', () => {
  beforeEach(async () => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); await (await db()).put('items', q()); });
  afterEach(() => setBackend(undefined as any));
  const got = async () => (await (await db()).get('items', 'a'))!;

  it('retires a question only when both readings give the same other answer', async () => {
    const calls = reply([1], [1]);
    expect((await checkKeys('M'))!.retired).toHaveLength(1);
    expect(await got()).toMatchObject({ status: 'retired', flagReason: KEY_REASON, correctIndex: 1, options: ['w', 'x', 'y', 'z'] });
    expect(JSON.stringify(calls)).not.toMatch(/SECRET/); // neither reading sees the reasons, which give the key away
  });

  it('keeps it when the second reading agrees with the key, or with nobody', async () => {
    for (const second of [2, 3]) {
      await (await db()).put('items', q());
      reply([1], [second]);
      expect(await checkKeys('M')).toMatchObject({ checked: 1, retired: [] });
      expect((await got()).status).toBe('active');
    }
  });

  it('replaces reasons in place, never the options or key, and checks again only after a change', async () => {
    reply([2], [], why(2));
    expect(await checkKeys('M')).toMatchObject({ checked: 1, reasons: 1 });
    expect(await got()).toMatchObject({ options: ['w', 'x', 'y', 'z'], correctIndex: 1, distractorWhy: ['why 1', 'why 2', 'why 3', 'why 4'] });
    expect(await checkKeys('M')).toBeNull();
    await (await db()).put('items', { ...(await got()), options: ['x', 'w', 'y', 'z'] });
    expect(await checkKeys('M')).not.toBeNull();
  });

  it('ignores reasons that come back with another option marked right, or no answer at all', async () => {
    reply([2], [], why(1));
    expect(await checkKeys('M')).toMatchObject({ checked: 0, reasons: 0 });
    setBackend(async () => ({ questions: [] }));
    expect(await checkKeys('M')).toMatchObject({ checked: 0 });
    expect((await got()).distractorWhy[0]).toBe('Wrong: SECRET');
  });
});
