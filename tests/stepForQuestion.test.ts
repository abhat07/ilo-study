import { describe, expect, it } from 'vitest';
import { newCard } from '../src/engine/scheduler';
import { stepForQuestion } from '../src/learn/progress';
import { stepKey } from '../src/learn/points';
import type { Item, LearnSection } from '../src/types';

const pt = (text: string, repeatOf?: string) => ({ label: text, text, quote: text, chunkId: 'c', ...(repeatOf ? { repeatOf } : {}) });
const sec: LearnSection = {
  id: 'S1', moduleId: 'M', lectureId: 'L1', iloId: 'I1', order: 0, title: 'S1', intro: '',
  points: [pt('Kinases add phosphate groups to proteins.'), pt('Phosphatases remove phosphate groups again.', stepKey('S1', 0)), pt('Ligase seals nicks in the backbone.')],
  chunkIds: [], visual: { kind: 'none', title: '', columns: [], items: [] }, itemIds: [], readTo: 3, updatedAt: 0,
} as LearnSection;
const q = (prompt: string, pointIndex?: number): Item => ({ id: prompt, sectionId: 'S1', prompt, kind: 'point', pointIndex, card: newCard() } as unknown as Item);

describe('stepForQuestion', () => {
  it('uses the question’s own step', () => {
    expect(stepForQuestion([sec], q('anything', 2))).toEqual({ secId: 'S1', k: 2 });
  });

  it('follows a merged step to the step it repeats', () => {
    expect(stepForQuestion([sec], q('anything', 1))).toEqual({ secId: 'S1', k: 0 });
  });

  it('matches a topic question to the step sharing the most words, earliest on a tie', () => {
    expect(stepForQuestion([sec], q('How does a ligase repair a backbone nick?', -1))).toEqual({ secId: 'S1', k: 2 });
  });

  it('returns null when nothing fits', () => {
    expect(stepForQuestion([sec], q('Photosynthesis in chloroplasts', -1))).toBeNull();
  });
});
