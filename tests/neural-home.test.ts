import 'fake-indexeddb/auto';
import { describe, expect, it, beforeEach } from 'vitest';
import { homeSummary, reviewsLeft } from '../src/ui/neural/summary';

const card = (short: string, due: number, fresh: number) => ({ m: { short }, due, fresh }) as never;

import { targetStart, targetTasks } from '../src/ui/HomeParts';
import { todayLine } from '../src/ui/Home';
import { load } from '../src/ui/HomeParts';
import { VALLEY_SHOWN } from '../src/valley/shown';
import { __resetDbForTests, db } from '../src/db';

describe('neural home numbers', () => {
  beforeEach(() => __resetDbForTests());

  it('does not load or write valley records while the valley is hidden', async () => {
    expect(VALLEY_SHOWN).toBe(false);
    expect((await load()).valley).toBeUndefined();
    const keys = await (await db()).getAllKeys('kv');
    expect(keys.some((key) => String(key).startsWith('valley:got:'))).toBe(false);
  });
  it('sums today’s reviews and lectures and picks the first actionable module', () => {
    const result = homeSummary([card('AMB', 0, 0), card('GEN', 3, 2), card('BIO', 4, 1)]);
    expect(result.reviews).toBe(7);
    expect(result.lectures).toBe(3);
    expect(result.first?.m.short).toBe('GEN');
  });

  it('shows the reviews left, not the goal with the ones already done in it', () => {
    const target = { modules: [{ reviewGoal: 13, reviewsDone: 13, toDo: 0, goal: 0 }, { reviewGoal: 22, reviewsDone: 9, toDo: 13, goal: 0 }] } as never;
    expect(reviewsLeft(target)).toBe(13);
  });

  it('starts with every module’s due reviews before any new lecture', () => {
    const queue = [{ path: '/lecture', label: 'L1', left: 30, frac: 0 }];
    const target = { modules: [
      { id: 'a', name: 'A', short: 'A', reviewGoal: 2, toDo: 0, goal: 1, doneToday: 0, queue },
      { id: 'b', name: 'B', short: 'B', reviewGoal: 3, toDo: 3, goal: 1, doneToday: 0, queue },
    ] } as never;
    expect(targetStart(target)?.path).toBe('/m/b/review');
  });

  // the real day this was reported on: 1.45 AMB lectures and 0.95 of a Genetics one
  const day = (doneToday = 0, queue = [
    { path: '/a2', label: 'L2 · The toolkit', left: 77, frac: .2 }, { path: '/a3', label: 'L3 · PCR', left: 114, frac: 0 }, { path: '/a4', label: 'L4 · Cloning', left: 102, frac: 0 },
  ]) => ({ modules: [
    { id: 'a', short: 'AMB', reviewGoal: 2, toDo: 2, dueNow: 2, dueMinutes: 2, goal: 1.45, doneToday, queue },
    { id: 'g', short: 'GEN', reviewGoal: 6, toDo: 6, dueNow: 6, dueMinutes: 6, goal: .95, doneToday: 0, queue: [{ path: '/g2', label: 'L2 · Genetics (2)', left: 64, frac: 0 }] },
  ] }) as never;

  it('lists every lecture in today’s goal, and the summary adds up exactly those rows', () => {
    const tasks = targetTasks(day());
    expect(tasks.slice(2).map((t) => [t.label, t.minutes])).toEqual([
      ['Learn: AMB L2 · The toolkit', 77],
      ['Learn: AMB L3 · PCR, up to 65%', 74],
      ['Learn: GEN L2 · Genetics (2)', 64], // 95% is rounded up to the whole lecture
    ]);
    expect(tasks.reduce((n, t) => n + t.minutes, 0)).toBe(223);
    expect(todayLine(day())).toBe('8 reviews · 2.5 lectures · about 3 h 43 min');
  });

  it('counts down as lectures are finished, and ticks the module off when its goal is met', () => {
    const l3 = [{ path: '/a3', label: 'L3 · PCR', left: 114, frac: 0 }];
    expect(targetTasks(day(.8, l3))[2]).toMatchObject({ label: 'Learn: AMB L3 · PCR, up to 65%', minutes: 74, done: false });
    expect(targetTasks(day(1.45, l3))[2]).toMatchObject({ label: 'AMB lectures done', minutes: 0, done: true });
  });
});
