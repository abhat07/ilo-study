import { describe, expect, it } from 'vitest';
import { blindSpots, calibrationCurve } from '../src/engine/mastery';
import type { Attempt, Confidence } from '../src/types';

const att = (n: number, ilo: string, confidence: Confidence, score: number, extra: Partial<Attempt> = {}): Attempt => ({
  id: `a${n}`, itemId: `i${n}`, moduleId: 'M', iloIds: [ilo], sessionId: 's', at: n, confidence, response: 'r', score,
  firstExposure: true, transfer: false, level: 1, durationMs: 1, mark: { by: 'auto', score }, ...extra,
});

describe('calibration', () => {
  it('shows how often each confidence level was right, leaving out disputed answers', () => {
    const a = [att(1, 'A', 4, 1), att(2, 'A', 4, 0), att(3, 'A', 4, 1), att(4, 'A', 4, 1), att(5, 'B', 1, 0), att(6, 'B', 4, 0, { disputed: true })];
    const c = calibrationCurve(a);
    expect(c.map((b) => b.conf)).toEqual([1, 4]);
    expect(c[1]).toMatchObject({ n: 4, right: 0.75, said: 0.95 });
  });
  it('flags outcomes answered "sure" but often wrong, worst first', () => {
    const a = [
      ...[1, 2, 3].map((n) => att(n, 'A', 4, 0)), // sure and always wrong
      ...[4, 5, 6, 7].map((n) => att(n, 'B', 3, n === 4 ? 0 : 1)), // 1 in 4 wrong: fine
      ...[8, 9, 10].map((n) => att(n, 'C', 3, n === 8 ? 1 : 0)), // 2 in 3 wrong
      att(11, 'D', 4, 0), // too few
      ...[12, 13, 14].map((n) => att(n, 'E', 1, 0)), // wrong but said so: not a blind spot
    ];
    expect(blindSpots(a, ['A', 'B', 'C', 'D', 'E']).map((x) => x.iloId)).toEqual(['A', 'C']);
  });
});
