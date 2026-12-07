import { describe, expect, it } from 'vitest';
import { tipFor } from '../src/engine/itemText';
import type { Item } from '../src/types';

const q = (p: Partial<Item>) => ({ type: 'short', prompt: 'x', rubric: [], ...p }) as Item;

describe('the tip fits the question', () => {
  it('follows the command word and the marks', () => {
    expect(tipFor(q({ prompt: 'Compare mitosis and meiosis.', rubric: [{ point: 'a', marks: 4 }] }))).toMatch(/^Compare.*4 marks/);
    expect(tipFor(q({ prompt: 'Evaluate the evidence that…', rubric: [{ point: 'a', marks: 3 }] }))).toMatch(/judgement.*3 distinct points/);
  });
  it('data and diagram questions get their own advice', () => {
    expect(tipFor(q({ data: { kind: 'table' } as any }))).toMatch(/quote actual numbers/);
    expect(tipFor(q({ diagram: { ask: 'a labelled diagram of PCR', model: {} as any } }))).toMatch(/^Include a labelled diagram of PCR/);
  });
  it('falls back to the question type', () => {
    expect(tipFor(q({ type: 'cloze' }))).toMatch(/key term/);
  });
});
