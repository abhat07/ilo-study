import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '../src/db';
import { newCard } from '../src/engine/scheduler';
import { repairOptions } from '../src/learn/repairOptions';

it('puts mixed-up reasons and the right answer back once, and retires the lost ones', async () => {
  const d = await db();
  await d.put('items', { id: 'it_b30bd850ad994644', moduleId: 'M', iloIds: [], status: 'active', seenCount: 4, options: ['unknown flank', 'stronger primers', 'circle', 'fidelity'], correctIndex: 1, answer: 'stronger primers', hint: 'h',
    distractorWhy: ['Wrong: restriction enzymes do not change primer binding.', 'Correct: several are tried.', 'c', 'd'] } as any);
  await d.put('items', { id: 'it_aafadf45f1604b60', moduleId: 'M', iloIds: [], status: 'active', options: ['a', 'b', 'c', 'Gain-of-function MLO alleles are required for x'], correctIndex: 0, correctIndices: [0, 3], distractorWhy: [] } as any);
  await d.put('items', { id: 'it_ed8f6caf338c4a9f', moduleId: 'M', iloIds: [], status: 'active', options: ['a', 'b', 'c', 'd'], correctIndex: 0, distractorWhy: ['Correct: the passage says so', 'b', 'c', 'd'] } as any);
  expect(await repairOptions()).toBe(3);
  expect((await d.get('items', 'it_ed8f6caf338c4a9f'))).toMatchObject({ correctIndex: 0, distractorWhy: [expect.stringMatching(/^Correct: a mutagen/), expect.any(String), expect.any(String), expect.any(String)] });
  const fixed = await d.get('items', 'it_b30bd850ad994644');
  expect(fixed).toMatchObject({ correctIndex: 0, answer: 'unknown flank', seenCount: 4 });
  expect(fixed!.distractorWhy.map((w) => w.slice(0, 7))).toEqual(['Correct', 'Wrong: ', 'c', 'd']);
  expect((await d.get('items', 'it_aafadf45f1604b60'))!.status).toBe('retired');
  expect(await repairOptions()).toBe(0);
});

it('rewords an explanation that named options by letter, once', async () => {
  const d = await db(), id = 'it_d51c159fe3554528';
  await d.put('items', { id, moduleId: 'M', iloIds: [], type: 'multi', status: 'active', options: ['a', 'b', 'c', 'd', 'e'], correctIndex: 0, correctIndices: [2, 4], distractorWhy: ['1', '2', '3', '4', '5'], explanation: 'They cut only there, so option A is wrong.' } as any);
  expect(await repairOptions()).toBe(1);
  const it1 = (await d.get('items', id))!;
  expect(it1.explanation).not.toMatch(/option/i);
  expect(it1).toMatchObject({ options: ['a', 'b', 'c', 'd', 'e'], correctIndices: [2, 4], distractorWhy: ['1', '2', '3', '4', '5'] });
  expect(await repairOptions()).toBe(0);
});

it('marks the answers given while the options were mixed up again, and rebuilds the schedule', async () => {
  const d = await db(), id = 'it_963d888ade1b4d16', at = Date.UTC(2026, 11, 25, 20);
  const card = { ...newCard(new Date(at)), due: new Date(2027, 5, 1), reps: 5 };
  const q = { id, moduleId: 'M2', iloIds: [], type: 'mcq', status: 'active', createdAt: at - 1e6, seenCount: 2, options: ['background', 'primers', 'c', 'd'], correctIndex: 0, distractorWhy: ['Correct: x', 'Wrong: y', '', ''], card };
  await d.put('items', q as any);
  const answer = (k: string, response: string, score: number, more = {}) => d.put('attempts', { id: k, itemId: id, moduleId: 'M2', iloIds: [], at: at + (more as any).retry * 1000 || at, response, score, confidence: 4, mark: { by: 'auto', score }, ...more } as any);
  await answer('a', 'background', 0);
  await answer('b', 'primers', 1, { retry: true });
  await answer('c', 'an older wording', 1, { retry: true });
  expect(await repairOptions()).toBe(3); // two marks and one schedule
  expect(await d.get('attempts', 'a')).toMatchObject({ score: 1, mark: { score: 1, reasoning: 'Correct: x' }, markedAt: expect.any(Number) });
  expect((await d.get('attempts', 'b'))!.score).toBe(0);
  expect((await d.get('attempts', 'c'))!.score).toBe(1);
  const fixed = (await d.get('items', id))!;
  expect(fixed.card.reps).toBe(1);
  expect(+fixed.card.due).toBeLessThan(+card.due);
  expect(await repairOptions()).toBe(0);
  // marks that arrived by sync, with the old schedule still here
  await d.put('items', { ...fixed, card });
  expect(await repairOptions()).toBe(1);
  // answered since: the live schedule stands
  await answer('later', 'background', 1, { at: Date.UTC(2027, 0, 3) });
  await d.put('items', { ...fixed, card });
  expect(await repairOptions()).toBe(0);
});
