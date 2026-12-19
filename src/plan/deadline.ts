/**
 * The exam is a fixed deadline: everything a module asks of you has to land before it. These are the only rules about it;
 * the schedule, plan, daily target, reviews, briefing and write-ahead run all use them. No imports, so anything can.
 *
 *  - before the exam: lessons finish before the review days, and every review falls by the day before
 *  - exam day: nothing more is planned for the module (its reviews stay open if you want a last look)
 *  - after it: the module is over. Nothing is reviewed, planned or written for it. Its data is kept until you delete it.
 */
const DAY = 86_400_000;

export const midnight = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** 'YYYY-MM-DD' → local midnight */
export const parseDay = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
export const daysBetween = (a: number, b: number) => Math.round((midnight(b) - midnight(a)) / DAY);

/** Whole days until the exam: 0 on the day, negative after it, Infinity with no date. */
export const daysToExam = (exam: string, now = Date.now()) => (exam ? daysBetween(now, parseDay(exam)) : Infinity);

/** Days kept for review before an exam: about a fifth of the time left, between 1 and 5. */
export const reviewDaysFor = (daysLeft: number) => Math.max(1, Math.min(5, Math.floor(daysLeft / 5)));

/** Days a module with neither an exam date nor a learn-by date still ahead is spread over. */
export const NO_DEADLINE_DAYS = 30;

/**
 * The first day with no lessons left to do. Your learn-by date, but never into the exam's review days; once the learn-by
 * date has gone by, whatever is left spreads over the days up to the review days instead of landing on today.
 */
export function learnUntil(exam: string, learnBy: number | undefined, now: number): number {
  const goal = learnBy ? midnight(learnBy) + DAY : 0;
  const left = daysToExam(exam, now);
  if (left === Infinity) return goal > now ? goal : midnight(now) + NO_DEADLINE_DAYS * DAY;
  const last = parseDay(exam) - (left > 1 ? reviewDaysFor(left) : 0) * DAY;
  return goal > now ? Math.min(last, goal) : last;
}

/** Of the lessons each day, the part that goes to the module whose exam comes first, so its content is finished first. */
export const FIRST_LEARN = 0.6;
/** Of the revision after the learn-by date, its part on the first day and on the day before its exam (a steady climb between). */
export const FIRST_REVISE = [0.6, 0.9] as const;

/** The module whose exam comes first, when there is another one to share the day with ('' otherwise). */
export function firstExam(mods: { id: string; exam?: string }[], now: number): string {
  const ahead = mods.map((m) => ({ id: m.id, left: daysToExam(m.exam ?? '', now) })).filter((m) => m.left > 0).sort((a, b) => (a.left < b.left ? -1 : 1));
  return ahead.length > 1 && ahead[0].left < ahead[1].left ? ahead[0].id : '';
}

/** Days since the learn-by date: 1 on the first day kept for revision, 0 or less before it. */
export const revisionDay = (learnBy: number | undefined, now: number) => (learnBy ? daysBetween(learnBy, now) : 0);

/** The first exam's part of a revision day. */
export function reviseShare(exam: string, learnBy: number | undefined, now: number): number {
  const [from, to] = FIRST_REVISE;
  const gone = Math.max(0, revisionDay(learnBy, now) - 1), left = daysToExam(exam, now) - 1;
  return left <= 0 ? to : from + ((to - from) * gone) / (gone + left);
}

/**
 * The day's lessons, split. Each module's even pace is added up, so the day is no longer than before; the first exam's
 * module takes FIRST_LEARN of it (or its own pace if that's more) and the others share the rest. Once it's finished they get it all.
 */
export function splitLessons(even: { id: string; rate: number; left: number }[], first: string): Record<string, number> {
  const total = even.reduce((s, m) => s + m.rate, 0);
  const f = even.find((m) => m.id === first);
  const lead = f ? Math.min(f.left, Math.max(f.rate, total * FIRST_LEARN)) : 0;
  const others = total - (f?.rate ?? 0);
  return Object.fromEntries(even.map((m) => [m.id, m === f ? lead : others > 0 ? (m.rate * (total - lead)) / others : 0]));
}
