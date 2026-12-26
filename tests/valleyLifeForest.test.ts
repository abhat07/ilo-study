// One file for each part of the valley, so that they run side by side.
import { expect, it } from 'vitest';
import { hold, lively, living, valley } from './helpers/valleyLife';

it.each([['day', 0], ['night', 1]])('the forest is lively by %s: everyone is visibly doing something, and never the same thing for long', (_, night) => {
  const r = lively(valley(living('forest'), night)); hold(r); expect(r.nobody).toBe(''); expect(r.alike).toBeLessThan(0.5); expect(r.asleep).toBeLessThan(0.3);
}, 600_000);
