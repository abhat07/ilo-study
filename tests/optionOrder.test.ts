import { describe, expect, it } from 'vitest';
import { optionOrder } from '../src/ui/answers';

describe('option order on repeats', () => {
  const q = (id: string, correctIndex = 2) => ({ id, type: 'mcq' as const, options: ['a', 'b', 'c', 'd'], correctIndex });
  it('the right answer of a multiple-choice question moves every time it comes round again', () => {
    for (let k = 0; k < 50; k++) {
      const item = q('it_' + k, k % 4);
      for (let round = 1; round < 8; round++) {
        expect(optionOrder(item, round).indexOf(item.correctIndex)).not.toBe(optionOrder(item, round - 1).indexOf(item.correctIndex));
      }
    }
  });
  it('every option is still shown once, and the order is the same within a round', () => {
    const item = q('x');
    expect([...optionOrder(item, 3)].sort()).toEqual([0, 1, 2, 3]);
    expect(optionOrder(item, 3)).toEqual(optionOrder(item, 3));
  });
});
