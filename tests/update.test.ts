import { expect, test } from 'vitest';
import { isHomeRoute } from '../src/update';

test('updates apply only on Home', () => {
  expect(isHomeRoute('')).toBe(true);
  expect(isHomeRoute('#/')).toBe(true);
  expect(isHomeRoute('#/m/x/study')).toBe(false);
  expect(isHomeRoute('#/settings')).toBe(false);
});
