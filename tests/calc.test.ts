import { describe, expect, it } from 'vitest';
import { backAt, calc, insertAt, needsCalc } from '../src/ui/Calc';

describe('side calculator', () => {
  it('follows the usual order of operations and functions', () => {
    expect(calc('2+3*4')).toBe(14);
    expect(calc('-2^2')).toBe(-4);
    expect(calc('2^3^2')).toBe(512);
    expect(calc('(1-0.3)^2')).toBeCloseTo(0.49);
    expect(calc('2*√(0.16)')).toBeCloseTo(0.8);
    expect(calc('log(1000) + ln(e)')).toBeCloseTo(4);
    expect(calc('1.5e-3 × 2')).toBeCloseTo(0.003);
    expect(calc('1.5E-3 × 2')).toBeCloseTo(0.003);
    expect(calc('ans/2', 10)).toBe(5);
    expect(calc('Ans^2', -4)).toBe(16);
    expect(calc('5−3')).toBe(2);
  });
  it('has factorials and percent', () => {
    expect(calc('5!/(2!3!)')).toBe(10);
    expect(calc('2^3!')).toBe(64);
    expect(calc('-3!')).toBe(-6);
    expect(calc('1-30%')).toBeCloseTo(0.7);
    expect(calc('1e15!')).toBe(Infinity); // answers at once rather than looping
  });
  it('treats percent as Google does (each checked there)', () => {
    expect(calc('100+10%')).toBeCloseTo(110);
    expect(calc('50+100-10%')).toBeCloseTo(140);
    expect(calc('50+100-(10%)')).toBeCloseTo(149.9);
    expect(calc('100+10%*2')).toBeCloseTo(100.2);
    expect(calc('20%+30%')).toBeCloseTo(0.5);
  });
  it('multiplies without a sign, and closes brackets left open', () => {
    expect(calc('2π')).toBeCloseTo(2 * Math.PI);
    expect(calc('1/2π')).toBeCloseTo(Math.PI / 2);
    expect(calc('πln(e)')).toBeCloseTo(Math.PI);
    expect(calc('2e^(2)')).toBeCloseTo(2 * Math.E ** 2);
    expect(calc('2(3)(4)')).toBe(24);
    expect(calc('(2)3')).toBe(6);
    expect(calc('2-3')).toBe(-1);
    expect(calc('2*(1+3')).toBe(8);
    expect(calc('√(4')).toBe(2);
  });
  it('reads the letter x as multiply, but not the one in exp(', () => {
    expect(calc('2x3')).toBe(6);
    expect(calc('2 X 3')).toBe(6);
    expect(calc('ex2')).toBeCloseTo(2 * Math.E);
    expect(calc('expi')).toBeCloseTo(Math.E * Math.PI);
    expect(calc('2xexp(1)')).toBeCloseTo(2 * Math.E);
  });
  it('rejects anything else', () => {
    for (const bad of ['', '2+', '(', '()', '1)', 'alert(1)', '2 3', '1.2.3', 'sqrt 4', '2E', 'E3', '(-1)!', '1.5!']) expect(() => calc(bad), bad).toThrow();
  });
  it('types and deletes where the caret is, not at the end', () => {
    expect(insertAt('2+3', 1, 1, '×')).toEqual({ text: '2×+3', caret: 2 });
    expect(insertAt('2+3', 1, 2, '×')).toEqual({ text: '2×3', caret: 2 });
    expect(backAt('2+3', 2, 2)).toEqual({ text: '23', caret: 1 });
    expect(backAt('1+ln(4)', 5, 5)).toEqual({ text: '1+4)', caret: 2 });
    expect(backAt('2+3', 0, 2)).toEqual({ text: '3', caret: 0 });
    expect(backAt('2', 0, 0)).toEqual({ text: '2', caret: 0 });
  });
});

it('shows for a choice between numbers, not for names and ends that contain one', () => {
  const q = (...options: string[]) => needsCalc({ type: 'mcq', options });
  expect(q('50 ng', '150 ng', '200 ng', '300 ng', '450 ng')).toBe(true);
  expect(q('3 × 10^-8', '3 × 10^-7', '12', '4-fold', '0.5%')).toBe(true);
  expect(q("5'-ATG-3'", "a 3' overhang", 'T4 ligase', '16S rRNA', 'pUC19')).toBe(false);
  expect(needsCalc({ type: 'number', options: [] })).toBe(true);
});
