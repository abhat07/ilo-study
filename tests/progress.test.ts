import { describe, expect, it } from 'vitest';
import { newCard } from '../src/engine/scheduler';
import { latestScores, sectionState } from '../src/learn/progress';
import type { Attempt, Item, LearnSection } from '../src/types';

const item = (id: string, extra: Partial<Item> = {}): Item => ({
  id, moduleId: 'M', iloIds: ['I1'], type: 'cloze', level: 1, transfer: false, prompt: id, options: [], correctIndex: 0, distractorWhy: [],
  answer: 'x', acceptedAnswers: [], steps: [], explanation: '', rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
  source: { chunkId: 'c', fileName: 'f', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' }, cacheKey: id, model: 'm',
  createdAt: 0, status: 'active', card: newCard(), seenCount: 0, kind: 'point', pointIndex: 0, ...extra,
});

const section = (itemIds: string[]): LearnSection => ({
  id: 'S1', moduleId: 'M', lectureId: 'L1', iloId: 'I1', order: 0, title: 'S1', intro: '',
  points: [{ label: 'Point', text: 'Read this point.', quote: 'Read this point.', chunkId: 'c' }],
  chunkIds: [], visual: { kind: 'none', title: '', columns: [], items: [] }, itemIds, readTo: 1, updatedAt: 0,
});

const attempt = (itemId: string, score: number, at: number): Attempt => ({
  id: `${itemId}-${at}`, itemId, moduleId: 'M', iloIds: ['I1'], sessionId: 's', at, confidence: 3, response: 'r', score,
  firstExposure: true, transfer: false, level: 1, durationMs: 1, mark: { by: 'auto', score },
});

describe('lesson progress', () => {
  it('completes a step only after every active question is settled', () => {
    const items = new Map([['a', item('a')], ['b', item('b')]]);
    const s = section(['a', 'b']);

    expect(sectionState(s, items, latestScores([attempt('a', 1, 1)])).done).toBe(false);
    expect(sectionState(s, items, latestScores([attempt('a', 1, 1), attempt('b', 0.69, 2)])).done).toBe(false);
    expect(sectionState(s, items, latestScores([attempt('a', 1, 1), attempt('b', 0.7, 2)])).done).toBe(true);
  });

  it('excludes moved link-back questions from progress', () => {
    const ordinary = item('a');
    const movedLink = item('link', { kind: 'link', pointIndex: 1, sectionId: 'S1', createdAt: Date.UTC(2026, 11, 1) });
    const items = new Map([[ordinary.id, ordinary], [movedLink.id, movedLink]]);
    const state = sectionState(section(['a', 'link']), items, latestScores([attempt('a', 1, 1)]));

    expect(state).toMatchObject({ done: true, correct: 1, total: 1, frac: 1 });
  });

  it('recalculates the ring as questions are added or removed', () => {
    const a = item('a');
    const b = item('b');
    const c = item('c');
    const items = new Map([[a.id, a], [b.id, b], [c.id, c]]);
    const latest = latestScores([attempt('a', 1, 1)]);
    const s = section(['a', 'b']);

    const before = sectionState(s, items, latest);
    const afterAdding = sectionState({ ...s, itemIds: [...s.itemIds, 'c'] }, items, latest);
    const afterRemoving = sectionState({ ...s, itemIds: ['a'] }, items, latest);

    expect(before.frac).toBeCloseTo(0.1 + 0.9 / 2);
    expect(afterAdding.frac).toBeLessThan(before.frac);
    expect(afterAdding.done).toBe(false);
    expect(afterRemoving.frac).toBe(1);
    expect(afterRemoving.done).toBe(true);
  });
});
