import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '../src/db';
import { repairOptions } from '../src/learn/repairOptions';

it('puts mixed-up reasons and the right answer back once, and retires the lost ones', async () => {
  const d = await db();
  await d.put('items', { id: 'it_b30bd850ad994644', moduleId: 'M', iloIds: [], status: 'active', seenCount: 4, options: ['unknown flank', 'stronger primers', 'circle', 'fidelity'], correctIndex: 1, answer: 'stronger primers', hint: 'h',
    distractorWhy: ['Wrong: restriction enzymes do not change primer binding.', 'Correct: several are tried.', 'c', 'd'] } as any);
  await d.put('items', { id: 'it_aafadf45f1604b60', moduleId: 'M', iloIds: [], status: 'active', options: ['a', 'b', 'c', 'Gain-of-function MLO alleles are required for x'], correctIndex: 0, correctIndices: [0, 3], distractorWhy: [] } as any);
  expect(await repairOptions()).toBe(2);
  const fixed = await d.get('items', 'it_b30bd850ad994644');
  expect(fixed).toMatchObject({ correctIndex: 0, answer: 'unknown flank', seenCount: 4 });
  expect(fixed!.distractorWhy.map((w) => w.slice(0, 7))).toEqual(['Correct', 'Wrong: ', 'c', 'd']);
  expect((await d.get('items', 'it_aafadf45f1604b60'))!.status).toBe('retired');
  expect(await repairOptions()).toBe(0);
});
