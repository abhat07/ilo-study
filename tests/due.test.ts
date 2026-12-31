import { describe, expect, it } from 'vitest';
// @ts-expect-error a plain script, no types
import { dueRun } from '../scripts/due.mjs';

const at = (d: number, h: number) => new Date(2027, 0, d, h).getTime();
const due = (now: number, state: object, awake = true) => dueRun({ now, awake, state });

describe('when the Mac run starts', () => {
  it('runs everything once a day, and never while the Mac is only half awake', () => {
    expect(due(at(2, 9), {})).toBe('full');
    expect(due(at(2, 9), {}, false)).toBeNull();
    expect(due(at(2, 9), { full: at(1, 23) })).toBe('full');
    expect(due(at(2, 2), { full: at(1, 23) })).toBeNull(); // still the same evening
  });
  it('readies the next lessons again 6 hours later, until all are ready', () => {
    expect(due(at(2, 14), { full: at(2, 9) })).toBeNull();
    expect(due(at(2, 16), { full: at(2, 9) })).toBe('lessons');
    expect(due(at(2, 18), { full: at(2, 9), lessons: at(2, 16) })).toBeNull();
    expect(due(at(2, 16), { full: at(2, 9), lessonsDone: true })).toBeNull();
  });
  it('waits 2 hours before trying a run that was cut short again', () => {
    expect(due(at(2, 10), { full: at(1, 9), tried: at(2, 9) })).toBeNull();
    expect(due(at(2, 11), { full: at(1, 9), tried: at(2, 9) })).toBe('full');
  });
});
