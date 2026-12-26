import { describe, expect, it } from 'vitest';
import { markMulti, markNumber } from '../src/engine/session';
import { parseNumber, questionText } from '../src/engine/itemText';
import { dataProblem, itemFields, validateItem } from '../src/engine/generate';
import type { GenDataOut, GenItemOut } from '../src/ai/prompts';
import type { Item } from '../src/types';

const it0 = (p: Partial<Item>) => ({ options: [], correctIndex: 0, distractorWhy: [], answer: '', prompt: 'Q', type: 'multi', ...p }) as unknown as Item;

describe('select all that apply (exam Section 1 marking)', () => {
  const q = it0({ options: ['a', 'b', 'c', 'd', 'e'], correctIndices: [0, 3] });
  it('full marks for exactly the right ones', () => expect(markMulti(q, [3, 0]).score).toBe(1));
  it('a blank costs nothing, so one of two right is half', () => expect(markMulti(q, [0]).score).toBe(0.5));
  it('a wrong pick costs 1 ÷ the number of wrong options, never below zero', () => {
    expect(markMulti(q, [0, 1]).score).toBe(0.17);
    expect(markMulti(q, [0, 3, 1]).score).toBe(0.67);
    expect(markMulti(q, [0, 1, 2, 3, 4]).score).toBe(0);
    expect(markMulti(q, [1, 2]).score).toBe(0);
  });
});

describe('calculations', () => {
  it('reads numbers the way people type them', () => {
    expect(parseNumber('0.109')).toBe(0.109);
    expect(parseNumber('p = 0.109')).toBe(0.109);
    expect(parseNumber('1.2 × 10^-5')).toBeCloseTo(1.2e-5);
    expect(parseNumber('1.2x10-5')).toBeCloseTo(1.2e-5);
    expect(parseNumber('−3')).toBe(-3);
    expect(parseNumber('12,500')).toBe(12500);
    expect(parseNumber('45%')).toBe(45);
    expect(parseNumber('no idea')).toBeNull();
  });
  it('right within half the last decimal place, wrong beyond it', () => {
    const q = it0({ type: 'number', answer: '0.109' });
    expect(markNumber(q, '0.109').score).toBe(1);
    expect(markNumber(q, '0.1092').score).toBe(1);
    expect(markNumber(q, '0.11').score).toBe(0);
    expect(markNumber(q, 'dunno').score).toBe(0);
  });
  it('uses the question\'s own tolerance when it is wider', () => {
    expect(markNumber(it0({ type: 'number', answer: '3200', tolerance: 50 }), '3240').score).toBe(1);
    expect(markNumber(it0({ type: 'number', answer: '3200' }), '3240').score).toBe(0);
  });
  it('scientific notation answers allow rounding of the mantissa', () => {
    expect(markNumber(it0({ type: 'number', answer: '8.0e-6' }), '8.01 × 10^-6').score).toBe(1);
  });
});

describe('checking generated exam-style questions', () => {
  const passage = 'In directional selection a favoured allele rises in frequency each generation, quickly at first when it is dominant.';
  const base: GenItemOut = {
    type: 'multi', transfer: false, prompt: 'Which TWO are true?', options: ['a', 'b', 'c', 'd', 'e'], correct_index: 0, correct_indices: [1, 3],
    option_explanations: ['', '', '', '', ''], answer: '', accepted_answers: [], steps: [], explanation: 'x', rubric: [],
    elaboration_prompt: '', elaboration_answer: '', source_quote: 'a favoured allele rises in frequency each generation, quickly at first when it is dominant', beyond_materials: '',
  };
  const table: GenDataOut = { kind: 'line', title: 't', hypothetical: true, x_label: 'Generation', y_label: 'p', columns: ['Generation', 'p'], rows: [['0', '0.01'], ['50', '0.5'], ['100', '0.95']] };
  it('accepts a good select-all with a chart', () => expect(validateItem({ ...base, data: table }, passage)).toBeNull());
  it('rejects select-all with one or all options right', () => {
    expect(validateItem({ ...base, correct_indices: [1] }, passage)).toMatch(/2 or more/);
    expect(validateItem({ ...base, correct_indices: [0, 1, 2, 3, 4] }, passage)).toMatch(/not all/);
  });
  it('rejects a calculation without a number or without working', () => {
    expect(validateItem({ ...base, type: 'number', answer: 'about a tenth' }, passage)).toMatch(/not a number/);
    expect(validateItem({ ...base, type: 'number', answer: '0.109', explanation: '' }, passage)).toMatch(/worked method/);
    expect(validateItem({ ...base, type: 'number', answer: '0.109' }, passage)).toBeNull();
  });
  it('rejects charts it could not draw', () => {
    expect(dataProblem({ ...table, rows: [['0', 'low'], ['1', 'high']] })).toMatch(/numbers/);
    expect(dataProblem({ ...table, rows: [['0', '1', '2'], ['1', '2']] })).toMatch(/length/);
    expect(dataProblem({ ...table, kind: 'table', rows: [['AA', 'tall'], ['aa', 'short']] })).toBeNull();
  });
  it('keeps the data and correct options on the saved question; the AI sees the data as text', () => {
    const f = itemFields({ ...base, correct_indices: [3, 1, 3], data: table });
    expect(f.correctIndices).toEqual([1, 3]);
    expect(f.data?.hypothetical).toBe(true);
    const text = questionText({ ...it0({}), ...f, prompt: 'Which TWO?' } as Item);
    expect(text).toContain('Hypothetical data');
    expect(text).toContain('50 | 0.5');
    expect(text).toContain('- e');
  });
});
