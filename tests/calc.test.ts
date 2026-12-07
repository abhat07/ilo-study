import { describe, expect, it } from 'vitest';
import { calc } from '../src/ui/Calc';

describe('side calculator', () => {
  it('follows the usual order of operations and functions', () => {
    expect(calc('2+3*4')).toBe(14);
    expect(calc('-2^2')).toBe(-4);
    expect(calc('2^3^2')).toBe(512);
    expect(calc('(1-0.3)^2')).toBeCloseTo(0.49);
    expect(calc('2*√(0.16)')).toBeCloseTo(0.8);
    expect(calc('log(1000) + ln(e)')).toBeCloseTo(4);
    expect(calc('1.5e-3 × 2')).toBeCloseTo(0.003);
    expect(calc('ans/2', 10)).toBe(5);
  });
  it('rejects anything else', () => {
    for (const bad of ['2+', '(1', 'alert(1)', '2 3', 'sqrt 4']) expect(() => calc(bad)).toThrow();
  });
});
