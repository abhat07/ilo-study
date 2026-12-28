import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { setBackend, type JsonCall } from '../src/ai/client';
import { checkKeys, keyPrint, KEY_REASON } from '../src/learn/keys';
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

  it('repairs missing and whitespace reasons even with a matching fingerprint', async () => {
    for (const distractorWhy of [[], ['a', 'b', '  \n ', 'd'], undefined]) {
      const item = q({ distractorWhy });
      if (distractorWhy === undefined) delete (item as Partial<Item>).distractorWhy;
      await (await db()).put('items', { ...item, keyChecked: await keyPrint(item) });
      reply([2], [], why(2));
      expect(await checkKeys('M')).toMatchObject({ checked: 1, reasons: 1 });
      const repaired = await got();
      expect(repaired).toMatchObject({ options: ['w', 'x', 'y', 'z'], correctIndex: 1, answer: 'x',
        distractorWhy: ['why 1', 'why 2', 'why 3', 'why 4'] });
      expect(repaired.keyChecked).toBe(await keyPrint(repaired));
      expect(await checkKeys('M')).toBeNull();
    }
  });

  it('puts incomplete reasons ahead of previously answered questions in the batch', async () => {
    const d = await db();
    for (let n = 0; n < 25; n++) await d.put('items', q({ id: 'complete-' + n }));
    const incomplete = q({ id: 'incomplete', seenCount: 0, distractorWhy: [] });
    await d.put('items', { ...incomplete, keyChecked: await keyPrint(incomplete) });
    reply([2], [], why(2));
    await checkKeys('M');
    expect(await d.get('items', 'incomplete')).toMatchObject({ distractorWhy: ['why 1', 'why 2', 'why 3', 'why 4'] });
  });

  it('retries incomplete feedback after empty or malformed replies without fingerprinting it', async () => {
    const invalid = [undefined, [], why(2).slice(1), why(1),
      why(2).map((o) => o.n === 3 ? { ...o, text: '  ' } : o),
      why(2).map((o) => o.n === 3 ? { ...o, n: 2 } : o)];
    for (const options of invalid) {
      await (await db()).put('items', q({ distractorWhy: ['a', '', 'c', 'd'] }));
      reply([2], [], options);
      expect(await checkKeys('M')).toMatchObject({ checked: 0, reasons: 0 });
      expect(await got()).toMatchObject({ distractorWhy: ['a', '', 'c', 'd'], correctIndex: 1 });
      expect((await got()).keyChecked).toBeUndefined();
      reply([2], [], why(2));
      expect(await checkKeys('M')).toMatchObject({ checked: 1, reasons: 1 });
      expect((await got()).keyChecked).toBe(await keyPrint(await got()));
    }
  });

  it('tries later exam questions after an unanswered batch', async () => {
    const d = await db();
    await d.put('items', q({ id: 'active', distractorWhy: [] }));
    for (let n = 0; n < 26; n++) await d.put('items', q({ id: `exam-${n}`, status: 'exam', seenCount: 0, distractorWhy: [] }));
    setBackend(async () => ({ questions: [] }));
    const first = (await checkKeys('M'))!;
    expect(first.checked).toBe(0);
    expect(first.attempted).toHaveLength(25);
    expect(first.attempted.every((id) => id.startsWith('exam-'))).toBe(true);
    reply([2], [], why(2));
    const next = (await checkKeys('M', new Set(first.attempted)))!;
    expect(next.attempted[0]).toMatch(/^exam-/);
    expect(next).toMatchObject({ checked: 1, reasons: 1 });
  });
});
