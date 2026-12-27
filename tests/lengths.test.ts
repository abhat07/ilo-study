import { describe, expect, it } from 'vitest';
import { applyEvenOptions, inPlace } from '../src/learn/lengths';
import type { Item } from '../src/types';

const item = (over: Partial<Item> = {}) =>
  ({ id: 'it_1', type: 'mcq', prompt: 'Why is Taq used in PCR?', options: ['a', 'b', 'c', 'd'], correctIndex: 0, answer: 'a', status: 'retired', flagReason: 'Options uneven in length', seenCount: 0, ...over }) as unknown as Item;

describe('applyEvenOptions', () => {
  it('reactivates with the new options, keeps the right answer position, and clears the retired reason', () => {
    const it = applyEvenOptions(item(), [
      'It survives repeated 95 °C denaturation steps',
      'It copies DNA quickly in each thermal cycle',
      'It needs no primers to start copying DNA',
      'It proofreads its own errors as it copies',
    ]);
    expect(it).not.toBeNull();
    expect(it!.status).toBe('active');
    expect(it!.flagReason).toBeUndefined();
    expect(it!.correctIndex).toBe(0);
    expect(it!.answer).toBe(it!.options[0]);
  });

  it('refuses a rewrite whose options are still uneven', () => {
    expect(applyEvenOptions(item(), ['Yes', 'It copies DNA quickly in every cycle of the reaction', 'No', 'It is fine'])).toBeNull();
  });

  it('refuses a rewrite that changes the number of options or repeats one', () => {
    expect(applyEvenOptions(item(), ['It survives heat', 'It copies DNA', 'It needs primers'])).toBeNull();
    expect(applyEvenOptions(item(), ['It survives heat', 'It survives heat', 'It needs primers', 'It proofreads'])).toBeNull();
  });
});

describe('inPlace', () => {
  const opt = (n: number, right = false) => ({ n, text: 'o' + n, right });
  it('puts options back in their stored places', () => expect(inPlace({ correctIndex: 1 }, [opt(2, true), opt(1), opt(4), opt(3)])).toEqual(['o1', 'o2', 'o3', 'o4']));
  it('refuses a rewrite whose right option has moved', () => expect(inPlace({ correctIndex: 1 }, [opt(1, true), opt(2), opt(3), opt(4)])).toBeNull());
  it('refuses missing or repeated numbers', () => expect(inPlace({ correctIndex: 0 }, [opt(1, true), opt(1), opt(3), opt(4)])).toBeNull());
});
