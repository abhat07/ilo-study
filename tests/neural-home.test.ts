import { describe, expect, it } from 'vitest';
import { minutesEach } from '../src/plan/target';
import { homeSummary, progressFraction, reviewsLeft, targetMetrics } from '../src/ui/neural/summary';

const card = (short: string, due: number, fresh: number) => ({ m: { short }, due, fresh }) as never;

import { targetStart, targetTasks } from '../src/ui/HomeParts';

describe('neural home numbers', () => {
  it('sums today’s reviews and lectures and picks the first actionable module', () => {
    const result = homeSummary([card('AMB', 0, 0), card('GEN', 3, 2), card('BIO', 4, 1)]);
    expect(result.reviews).toBe(7);
    expect(result.lectures).toBe(3);
    expect(result.first?.m.short).toBe('GEN');
  });

  it('a lecture takes what is left at your pace, however far through it you are', () => {
    expect(minutesEach([{ left: 0, done: true, total: 60, frac: 1 }, { left: 60, done: false, total: 120, frac: 0.5 }, { left: 120, done: false, total: 120, frac: 0 }])).toBe(120);
    expect(minutesEach([{ left: 0, done: true, total: 60, frac: 1 }])).toBe(60);
    expect(minutesEach([])).toBeUndefined();
  });

  it('shows the reviews left, not the goal with the ones already done in it', () => {
    const target = { modules: [{ reviewGoal: 13, reviewsDone: 13, toDo: 0, goal: 0 }, { reviewGoal: 22, reviewsDone: 9, toDo: 13, goal: 0 }] } as never;
    expect(reviewsLeft(target)).toBe(13);
    expect(targetMetrics(target).minutes).toBe(13);
  });

  it('starts with every module’s due reviews before any new lecture', () => {
    const next = { path: '/lecture', label: 'L1' };
    const target = { modules: [
      { id: 'a', name: 'A', short: 'A', reviewGoal: 2, toDo: 0, goal: 1, doneToday: 0, next },
      { id: 'b', name: 'B', short: 'B', reviewGoal: 3, toDo: 3, goal: 1, doneToday: 0, next },
    ] } as never;
    expect(targetStart(target)?.path).toBe('/m/b/review');
  });

  it('a lecture’s row shows that lecture’s own time, not the whole day’s goal under its name', () => {
    const target = { modules: [{ id: 'a', short: 'AMB', reviewGoal: 0, toDo: 0, goal: 1.45, doneToday: 0, lectureMin: 127.3, next: { path: '/l2', label: 'L2 · The toolkit', left: 77 } }] } as never;
    expect(targetTasks(target)[0]).toMatchObject({ label: 'Learn: AMB L2 · The toolkit', minutes: 77 });
    expect(targetMetrics(target).minutes).toBe(185); // the day's total still covers the whole goal
  });

  it('keeps progress rings within their track', () => {
    expect(progressFraction(3, 4)).toBe(.75);
    expect(progressFraction(8, 4)).toBe(1);
    expect(progressFraction(2, 0)).toBe(0);
  });

  it('combines planned review and lecture time and averages target progress', () => {
    const result = targetMetrics({ modules: [
      { reviewGoal: 4, reviewsDone: 2, toDo: 2, goal: 1, doneToday: .5, lectureMin: 120 },
      { reviewGoal: 0, reviewsDone: 0, toDo: 0, goal: .5, doneToday: .5, lectureMin: 90 },
    ] } as never);
    expect(result.minutes).toBe(2 + 120 + 45); // your own minutes per lecture, not a flat guess
    expect(result.ring).toBeCloseTo(2 / 3);
  });
});
