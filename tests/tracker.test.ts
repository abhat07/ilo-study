import { describe, expect, it } from 'vitest';
import { lastDays, totals, ANSWER_CAP_MS } from '../src/learn/tracker';
import type { Attempt } from '../src/types';

const at = (over: Partial<Attempt>): Attempt => ({
  id: 'a', itemId: 'i', moduleId: 'M', iloIds: [], sessionId: 's', at: 0, confidence: 2, response: '',
  score: 1, firstExposure: false, transfer: false, level: 1, durationMs: 60_000, mark: { by: 'auto', score: 1 },
  ...over,
} as Attempt);

describe('progress tracker', () => {
  it('caps each answer at five minutes, skips elaborations, and splits reviews from new', () => {
    const t = totals([
      at({ durationMs: 10 * 60_000 }), // capped to five
      at({ durationMs: 60_000, firstExposure: true, score: 0.2, confidence: 4 }),
      at({ durationMs: 999_999, elaboration: true }), // not counted at all
    ], 2);
    expect(t.minutes).toBe(Math.round((ANSWER_CAP_MS + 60_000) / 60_000));
    expect(t.answers).toBe(2);
    expect(t.reviews).toBe(1);
    expect(t.newItems).toBe(1);
    expect(t.lectures).toBe(2);
    expect(t.accuracy).toBe(0.5);
    expect(t.confidence).toBe(3);
  });

  it('gives null accuracy and confidence when nothing has been answered', () => {
    const t = totals([], 0);
    expect(t.accuracy).toBeNull();
    expect(t.confidence).toBeNull();
  });

  it('lists the last seven days newest first with empty days as zero', () => {
    const now = new Date(2026, 11, 9, 12).getTime();
    const rows = lastDays([at({ at: new Date(2026, 11, 9, 9).getTime() }), at({ at: new Date(2026, 11, 7, 9).getTime(), firstExposure: true })], 7, now);
    expect(rows).toHaveLength(7);
    expect(rows[0].key).toBe('2026-12-9');
    expect(rows[0].answers).toBe(1);
    expect(rows[2]).toMatchObject({ key: '2026-12-7', answers: 1, reviews: 0 });
    expect(rows[1].answers).toBe(0);
  });
});
