import { describe, expect, it } from 'vitest';
import { tutorUser } from '../src/ai/prompts';
import { shownAs } from '../src/engine/tutor';
import type { Item } from '../src/types';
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
  it('the right answer is under each letter about equally often, whichever option it is stored as', () => {
    for (const [n, stored] of [[4, 0], [4, 2], [5, 0]]) {
      const at = Array(n).fill(0);
      for (let k = 0; k < 4000; k++) for (let round = 0; round < 5; round++) {
        at[optionOrder({ id: `it_${(k * 2654435761 >>> 0).toString(16)}`, type: 'mcq', options: Array(n).fill(''), correctIndex: stored }, round).indexOf(stored)]++;
      }
      for (const x of at) expect(Math.abs(x / 20000 - 1 / n)).toBeLessThan(0.015);
    }
  });
  it('the help chat is given the letters on screen', () => {
    const item = { ...q('x'), prompt: 'Q' } as Item;
    const prompt = tutorUser({ ilo: '', passage: '', where: '', question: 'Q', options: shownAs(item, [2, 0, 3, 1]).options, answered: true, studentAnswer: 'a', correctAnswer: 'c', history: [], message: 'why is A right?' });
    expect(prompt).toContain('OPTIONS: A) c | B) a | C) d | D) b');
    expect(item.options).toEqual(['a', 'b', 'c', 'd']); // the stored question is never reordered
  });
});
