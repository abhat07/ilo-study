import { describe, expect, it } from 'vitest';
import { isNightAt, sunTimes, warmthAt } from '../src/reef/sun';

describe('reef daylight', () => {
  it('sunTimes agrees with isNightAt (the widget copy) all year', () => {
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 7 * 3600_000 + 13 * 60_000) {
      const { rise, set } = sunTimes(t);
      expect(isNightAt(t)).toBe(t < rise || t >= set);
    }
  });
  it('golden at sunrise and sunset, plain in the middle of the day, none at night', () => {
    const { rise, set } = sunTimes(Date.UTC(2026, 11, 8, 12));
    expect(warmthAt(rise + 60_000)).toBeGreaterThan(0.95);
    expect(warmthAt(set - 60_000)).toBeGreaterThan(0.95);
    expect(warmthAt((rise + set) / 2)).toBe(0);
    expect(warmthAt(set + 60_000)).toBe(0);
    expect(warmthAt(rise + 40 * 60_000)).toBeCloseTo(1 - 40 / 75, 2);
  });
});
