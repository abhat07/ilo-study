import { describe, expect, it } from 'vitest';
import { isSpotTurn, spotFiller } from '../src/engine/spot';
import type { Item } from '../src/types';

const item = (over: Partial<Item> = {}) => ({ id: 'q', moduleId: 'M', type: 'cloze', prompt: 'An ____ enzyme acts.', answer: 'protease', acceptedAnswers: [], status: 'active', seenCount: 0, lectureId: 'L', ...over } as unknown as Item);
const candidate = (answer: string, over: Partial<Item> = {}) => ({ ...item(), id: answer, answer, ...over });

describe('spot turns', () => {
  it('requires a single gap in a non-paper cloze and alternates deterministically', () => {
    const q = item();
    expect(isSpotTurn(q)).toBe(isSpotTurn(q));
    expect(isSpotTurn({ ...q, type: 'mcq' })).toBe(false);
    expect(isSpotTurn({ ...q, paper: { id: 'p', label: 'p', figs: [] } })).toBe(false);
    expect(isSpotTurn({ ...q, prompt: '____ and ____' })).toBe(false);
  });
  it('chooses a suffix match with matching morphology', () => {
    expect(spotFiller(item({ prompt: 'The ____ enzyme acts.' }), [item(), candidate('protease'), candidate('lipase')])).toBe('lipase');
  });
  it('excludes accepted synonyms and shared stems', () => {
    expect(spotFiller(item({ acceptedAnswers: ['lipase'] }), [item(), candidate('lipase'), candidate('protease-like')])).toBeNull();
  });
  it('excludes a term that contains the answer, or is part of it', () => {
    expect(spotFiller(item({ prompt: 'It splits into ____.', answer: 'subpopulations' }), [candidate('populations')])).toBeNull();
  });
  it('excludes terms already in the prompt', () => {
    expect(spotFiller(item({ prompt: 'An lipase ____ acts.' }), [item(), candidate('lipase')])).toBeNull();
  });
  it('matches a/an vowel sound parity', () => {
    const pool = [candidate('protease')];
    expect(spotFiller(item({ answer: 'amylase', prompt: 'An ____ enzyme acts.' }), pool)).toBeNull();
    expect(spotFiller(item({ answer: 'lipase', prompt: 'A ____ enzyme acts.' }), pool)).toBe('protease');
  });
  it('returns null when there is no eligible answer', () => {
    expect(spotFiller(item(), [item(), candidate('DNA')])).toBeNull();
  });
});
