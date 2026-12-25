import { expect, it } from 'vitest';
import { hold } from '../src/valley/pictures';

const kinds = (n: number, d: number) => new Map(Array.from({ length: n }, (_, i) => [`k${i}`, d + i] as [string, number]));

it('full pictures: the nearest kind comes first, and one well past the swap waits', () => {
  expect(hold(new Map([['far', 60], ['next', 40], ['near', 4]]), []).want).toEqual(['near', 'next']);
});
it('full pictures: six kinds are held, and the longest unused goes first', () => {
  expect(hold(new Map([['new', 2]]), ['a', 'b', 'c', 'd', 'e', 'f']).drop).toEqual(['a']);
  expect(hold(new Map([['f', 2]]), ['a', 'b', 'c', 'd', 'e', 'f']).drop).toEqual([]); // already held: not counted twice
});
it('full pictures: a kind that is near is never let go, even with more than six', () => {
  expect(hold(kinds(8, 5), ['old', 'k0', 'k7'])).toEqual({ want: [...kinds(8, 5).keys()], drop: ['old'] });
});
