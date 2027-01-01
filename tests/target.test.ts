import { describe, expect, it } from 'vitest';
import { computeTarget, dayGoals, daysTo, fmtLectures, leadFor, targetStreak, type TargetModuleIn } from '../src/plan/target';
import { computePlan } from '../src/plan/plan';
import { dayKey } from '../src/engine/streak';
import { localCloze } from '../src/learn/sections';
import { validateItem } from '../src/engine/generate';
import { markFrom } from '../src/engine/marking';
import type { GenItemOut } from '../src/ai/prompts';

const NOW = new Date('2026-11-30T09:00:00').getTime();
const LEARN_BY = new Date(2026, 11, 31).getTime();
const day = (n: number) => NOW + n * 86_400_000;
const mods: TargetModuleIn[] = [
  { id: 'A', short: 'AMB', lectures: 20, uploaded: 3, complete: false, progress: 2 },
  { id: 'G', short: 'Gen', lectures: 20, uploaded: 2, complete: false, progress: 0 },
];

describe('daily target', () => {
  it('spreads what is left evenly to the learn-by date', () => {
    expect(daysTo(LEARN_BY, NOW)).toBe(32);
    const rec = dayGoals(mods, LEARN_BY, NOW);
    expect(rec.goal.A).toBeCloseTo(0.6); // 18 left / 32 days ≈ 0.5625 → rounded up to 0.6
    expect(rec.goal.G).toBeCloseTo(0.65); // 20 / 32 = 0.625 → 0.65
  });
  it('catches up after a missed day', () => {
    const today = dayGoals(mods, LEARN_BY, NOW).goal.G;
    const afterMissing = dayGoals(mods, LEARN_BY, day(2)).goal.G; // nothing done for two days
    expect(afterMissing).toBeGreaterThan(today);
  });
  it('alternates which module leads, day by day', () => {
    const ids = ['A', 'G'];
    expect(leadFor(ids, NOW)).not.toBe(leadFor(ids, day(1)));
    expect(leadFor(ids, NOW)).toBe(leadFor(ids, day(2)));
  });
  it('counts progress made since the start of the day, per module', () => {
    const rec = dayGoals(mods, LEARN_BY, NOW);
    const half = computeTarget([{ ...mods[0], progress: 2.7 }, { ...mods[1], progress: 0.2 }], rec, new Set(), LEARN_BY, NOW);
    expect(half.modules.find((m) => m.id === 'A')!.hit).toBe(true);
    expect(half.hit).toBe(false);
    const both = computeTarget([{ ...mods[0], progress: 2.7 }, { ...mods[1], progress: 0.7 }], rec, new Set(), LEARN_BY, NOW);
    expect(both.hit).toBe(true);
    expect(both.modules[0].id).toBe(rec.lead);
    expect(both.streak).toBe(1);
  });
  it('keeps a target streak (an unhit today does not break it yet)', () => {
    const done = new Set([dayKey(day(-1)), dayKey(day(-2)), dayKey(day(-3)), dayKey(day(-6))]);
    expect(targetStreak(done, NOW)).toEqual({ streak: 3, best: 3 });
    done.add(dayKey(NOW));
    expect(targetStreak(done, NOW).streak).toBe(4);
  });
});

describe('exam plan with a learn-by date', () => {
  it('finishes lessons by the learn-by date and leaves the days after for review and essay practice', () => {
    const lec = (n: number) => ({ id: `L${n}`, number: n, title: `L${n}`, left: 40, done: false });
    const plan = computePlan([{ id: 'A', short: 'AMB', exam: '2027-01-12', lectures: Array.from({ length: 20 }, (_, i) => lec(i + 1)), due: 0, weak: [] }], NOW, LEARN_BY);
    const lastLearn = Math.max(...plan.days.filter((d) => d.tasks.some((t) => t.kind === 'learn')).map((d) => d.date));
    expect(lastLearn).toBeLessThanOrEqual(LEARN_BY);
    const jan5 = plan.days.find((d) => new Date(d.date).getMonth() === 0 && new Date(d.date).getDate() === 5)!;
    expect(jan5.tasks[0].label).toContain('essay practice');
  });
});

describe('question quality', () => {
  const base: GenItemOut = {
    type: 'cloze', transfer: false, prompt: '', options: [], correct_index: 0, option_explanations: [], answer: '', accepted_answers: [], steps: [],
    explanation: 'x', rubric: [], elaboration_prompt: '', elaboration_answer: '', source_quote: 'Taq polymerase is used because it survives the high temperature of denaturation in every cycle', beyond_materials: '',
  };
  const passage = 'Taq polymerase is used because it survives the high temperature of denaturation in every cycle. I will let you speculate about why.';
  it('rejects a blank on a filler word, and spoken filler in a question', () => {
    expect(validateItem({ ...base, prompt: 'And I will let you ____ about why.', answer: 'speculate' }, passage)).toMatch(/filler|spoken/);
    expect(validateItem({ ...base, prompt: 'Uh, which enzyme ____ survives denaturation?', answer: 'Taq' }, passage)).toMatch(/spoken/);
  });
  it('accepts a clean statement blanking the concept, even in its own words', () => {
    expect(validateItem({ ...base, prompt: 'PCR uses ____ polymerase because it is not destroyed at 95 °C.', answer: 'Taq' }, passage)).toBeNull();
  });
  it('makes its own fill-the-gap from the clean point text, blanking the concept', () => {
    const cz = localCloze({ text: 'Taq polymerase survives the denaturation temperature, so fresh enzyme is not needed each cycle.', label: 'Why Taq?' }, 'Explain why a thermostable DNA polymerase is used in PCR');
    expect(cz?.answer.toLowerCase()).toMatch(/taq|polymerase|denaturation/);
    expect(cz?.prompt).toContain('____');
  });
});

describe('tutor-style marking', () => {
  it('uses the marks the tutor chose, with half marks', () => {
    const m = markFrom({ points: [
      { point: 'a', asked: true, credit: 'full', reasoning: 'Good', line: 'a', note: '' },
      { point: 'b', asked: true, credit: 'half', reasoning: 'Partly', line: 'b', note: '' },
      { point: 'c', asked: true, credit: 'full', reasoning: 'Good', line: 'c', note: '' },
    ], first_class: false, exam_percent: 0, confidence: 'high', first_gaps: [], model_answer: '' });
    expect(m.score).toBeCloseTo(0.83, 2);
    expect(m.reasoning).toContain('2.5 of 3');
  });
});

describe('safety of the filler checks', () => {
  it("doesn't flag ordinary science wording", async () => {
    const { SPOKEN } = await import('../src/engine/generate');
    for (const ok of ['Which polymerase survives denaturation?', 'What happens in the ER during stress?', 'Under what conditions does the enzyme work?', 'What sort of bond forms here?'])
      expect(SPOKEN.test(ok)).toBe(false);
    expect(SPOKEN.test("Uh, I'll let you speculate")).toBe(true);
  });
  it('has no control characters in the source (a broken escape)', () => {
    const files = import.meta.glob('../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(files).length).toBeGreaterThan(20);
    for (const [f, text] of Object.entries(files)) expect(/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text), f).toBe(false);
  });
});

import { reviewCounts, reviewForecast, reviewGoals } from '../src/plan/target';
import { newCard } from '../src/engine/scheduler';
import type { Attempt, Item } from '../src/types';

describe('due reviews first', () => {
  it('asks for every due review while they fit in 40 minutes', () => {
    expect(reviewGoals([{ ...mods[0], dueNow: 8, reviewsToday: 2 }, { ...mods[1], dueNow: 5 }])).toEqual({ A: 10, G: 5 });
  });
  it('held to 40 minutes a day between the modules, mostly the first exam\'s, and 10 more for the later one, its new written questions included', () => {
    const now = +new Date(2027, 0, 3, 10), due = { dueNow: 300, dueMinutes: 150 }; // half a minute each
    const A = { ...mods[0], exam: '2027-01-12', ...due }, G = { ...mods[1], exam: '2027-01-14', ...due };
    expect(reviewGoals([A, G], now)).toEqual({ A: 56, G: 44 }); // 28 and 22 minutes
    expect(reviewGoals([{ ...A, freshLeft: 5 }, G], now)).toEqual({ A: 5 + 34, G: 44 }); // 11 of the 28 minutes are 5 new written ones
    expect(reviewGoals([A, { ...G, dueNow: 4, dueMinutes: 2 }], now)).toEqual({ A: 76, G: 4 }); // what one doesn't need, the other gets
    expect(reviewGoals([{ ...A, dueNow: 4, dueMinutes: 2 }, G], now)).toEqual({ A: 4, G: 96 });
    // doing some doesn't move the goal
    expect(reviewGoals([{ ...A, dueNow: 290, dueMinutes: 145, reviewsToday: 12, freshToday: 2, freshLeft: 3 }, G], now).A).toBe(39);
  });
  it('a module with its lectures finished gets 2 hours, 3 the day before its exam, and the other has 40 minutes, 28 of them from it', () => {
    const due = { dueNow: 900, dueMinutes: 450 }, A = { ...mods[0], exam: '2027-01-12', open: true, ...due }, G = { ...mods[1], exam: '2027-01-14', ...due };
    expect(reviewGoals([A, G], +new Date(2027, 0, 8, 10))).toEqual({ A: 184, G: 80 });
    expect(reviewGoals([A, G], +new Date(2027, 0, 11, 10)).A).toBe(304);
  });
  it('the target needs the reviews as well as the lectures', () => {
    const withDue = [{ ...mods[0], dueNow: 4 }, { ...mods[1], dueNow: 0 }];
    const rec = dayGoals(withDue, LEARN_BY, NOW);
    const lecturesOnly = computeTarget([{ ...withDue[0], progress: 9 }, { ...withDue[1], progress: 9 }], rec, new Set(), LEARN_BY, NOW);
    expect(lecturesOnly.hit).toBe(false);
    expect(lecturesOnly.reviewGoal).toBe(4);
    const both = computeTarget([{ ...withDue[0], progress: 9, reviewsToday: 4 }, { ...withDue[1], progress: 9 }], rec, new Set(), LEARN_BY, NOW);
    expect(both.hit).toBe(true);
  });
  it('counts answers today to questions first answered on an earlier day, not same-day retries', () => {
    const now = new Date(2026, 11, 5, 15).getTime();
    const yesterday = now - 86_400_000;
    const item = (id: string, due: Date, seen = 1): Item => ({ id, status: 'active', seenCount: seen, card: { ...newCard(), due, state: 2 as const } }) as Item;
    const a = (itemId: string, at: number): Attempt => ({ id: itemId + at, itemId, at } as Attempt);
    const c = reviewCounts(
      [item('old', new Date(yesterday)), item('stale', new Date(now - 3 * 86_400_000)), item('new', new Date(now + 1e9)), item('fresh', new Date(yesterday), 0)],
      [a('old', yesterday), a('old', now - 3600e3), a('new', now - 7200e3), a('new', now - 3600e3)],
      now,
    );
    expect(c).toMatchObject({ dueNow: 2, reviewsToday: 1, backlog: 2 }); // both fell due before today
  });
});

describe('review forecast', () => {
  const item = (id: string, due: Date, seen = 1): Item => ({ id, status: 'active', seenCount: seen, card: { ...newCard(), due, state: 2 as const } }) as Item;
  const at = (now: number, n: number, h = 12) => { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, h); };
  // 25 Oct 2026 spans the UK clock change (night of 24/25 Oct), 28 Mar 2026 the spring one
  for (const now of [new Date('2026-11-30T09:00:00').getTime(), new Date('2026-10-23T09:00:00').getTime(), new Date('2026-03-27T23:30:00').getTime()]) {
    it('counts points newly due on each of the next 7 days, from ' + new Date(now).toDateString(), () => {
      const f = reviewForecast([item('today', at(now, 0, 8)), item('tmrw', at(now, 1, 0)), item('d3', at(now, 3, 23)), item('unseen', at(now, 2), 0)], now);
      expect(f).toEqual([1, 0, 1, 0, 0, 0, 0]);
    });
  }
});

describe('target lecture numbers', () => {
  it('never shows float noise', () => {
    expect(fmtLectures(85.00000000000001)).toBe('85');
    expect(fmtLectures(0.6000000000000001)).toBe('0.6');
    // 0.05 steps can land on float noise: the stored goal must be clean too
    const big = [{ id: 'X', short: 'X', lectures: 1700, uploaded: 0, complete: false, progress: 0 }];
    const g = dayGoals(big, new Date(2026, 11, 31).getTime(), new Date('2026-12-09T09:00:00').getTime()).goal.X;
    expect(String(g)).toBe(g.toFixed(2).replace(/\.?0+$/, ''));
  });
});
