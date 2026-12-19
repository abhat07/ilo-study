import { describe, expect, it } from 'vitest';
import { whatWentWrong } from '../src/ui/FixIt';
import type { Attempt, Item } from '../src/types';

const q = (over: Partial<Item> = {}) => ({ id: 'q', type: 'mcq', options: ['A', 'B', 'C'], correctIndex: 0, distractorWhy: ['', 'Because B', 'Because C'], ...over } as Item);
const a = (over: Partial<Attempt> = {}) => ({ id: 'attempt', response: 'B', mark: {}, ...over } as Attempt);

describe('what went wrong', () => {
  it('finds the selected MCQ explanation in stable shuffled options', () => {
    const result = whatWentWrong(q(), a());
    expect(result?.ask).toBe('Why is your answer wrong?');
    expect(result?.options).toEqual(expect.arrayContaining(['Because B', 'Because C']));
    expect(result?.options[result!.right]).toBe('Because B');
  });
  it('offers one missing point and up to three awarded points', () => {
    const result = whatWentWrong(q({ type: 'short' }), a({ mark: { by: 'ai', score: 0, points: [
      { point: 'Missing', awarded: false, reasoning: '' },
      { point: 'Awarded 1', awarded: true, reasoning: '' },
      { point: 'Awarded 2', awarded: true, reasoning: '' },
    ] } }));
    expect(result?.ask).toBe('Which of these was missing from your answer?');
    expect(result?.options[result!.right]).toBe('Missing');
  });
  it('returns null when no usable check can be made', () => {
    expect(whatWentWrong(q(), a({ response: 'unknown' }))).toBeNull();
    expect(whatWentWrong(q(), a({ response: 'A' }))).toBeNull();
    expect(whatWentWrong(q({ type: 'short' }), a())).toBeNull();
  });
});
