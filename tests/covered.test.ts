import { describe, expect, it } from 'vitest';
import { covered } from '../src/learn/points';
import type { Item } from '../src/types';

const q = (p: Partial<Item>) => ({ seenCount: 0, iloIds: [], ...p }) as Item;

describe('review only asks new questions from lectures you have started', () => {
  const sections = [{ id: 'L1|a', lectureId: 'L1' }, { id: 'L5|e', lectureId: 'L5' }];
  const lectures = [{ id: 'L1', iloIds: ['a'] }, { id: 'L5', iloIds: ['e'] }];
  const ok = covered(sections, lectures, new Set(['L1|a']));
  it('keeps new questions from a started lecture', () => expect(ok(q({ lectureId: 'L1' }))).toBe(true));
  it('drops new questions from a lecture not started', () => expect(ok(q({ lectureId: 'L5' }))).toBe(false));
  it('holds questions answered early, before their lecture', () => expect(ok(q({ lectureId: 'L5', seenCount: 2 }))).toBe(false));
  it('with no lecture, goes by its ILOs', () => {
    expect(ok(q({ iloIds: ['a'] }))).toBe(true);
    expect(ok(q({ iloIds: ['a', 'e'] }))).toBe(false);
  });
});
