/** The week in your valley (Monday to Sunday): who arrived and how the studying went. Worked out from your answers and valley records; nothing new is stored. */
import { db } from '../db';
import type { Attempt } from '../types';
import { DAILY_GOAL, dayKey } from '../engine/streak';
import { xpForAttempt } from '../engine/game';
import { essayXp, loadTries } from '../engine/essay';
import { animalFor, landmarkFor, LEC_PREFIX, savedRewards, type Rec } from './state';

/** Local midnight of the Monday starting the week containing t. */
export function weekStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}
const addDays = (t: number, n: number) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };

export interface WeekReport {
  start: number;
  end: number; // exclusive (next Monday)
  xp: number;
  xpLastWeek: number;
  bestWeekEver: boolean;
  answered: number;
  correct: number;
  days: { date: number; answers: number; goal: boolean }[];
  bestDay?: { date: number; answers: number };
  /** lectures finished */
  lectures: number;
  arrivals: { id: string; name: string; fact: string }[];
}

export function computeWeek(attempts: Attempt[], rewards: [string, Rec][], start: number, essays: { at: number; xp: number }[] = []): WeekReport {
  const end = addDays(start, 7);
  const inWeek = (t: number) => t >= start && t < end;
  const xpIn = (a: number, b: number) => attempts.filter((x) => x.at >= a && x.at < b).reduce((s, x) => s + xpForAttempt(x).total, 0) + essays.filter((x) => x.at >= a && x.at < b).reduce((s, x) => s + x.xp, 0);
  const mine = attempts.filter((a) => inWeek(a.at));
  const xp = xpIn(start, end);
  const graded = mine.filter((a) => !a.elaboration); // self-explanations aren't marked
  const byDay = new Map<string, number>();
  for (const a of mine) byDay.set(dayKey(a.at), (byDay.get(dayKey(a.at)) ?? 0) + 1);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const answers = byDay.get(dayKey(date)) ?? 0;
    return { date, answers, goal: answers >= DAILY_GOAL };
  });
  const best = days.reduce<{ date: number; answers: number } | undefined>((b, d) => (d.answers > (b?.answers ?? 0) ? d : b), undefined);
  // every earlier week's XP, to spot a personal best
  const first = attempts.length ? weekStart(Math.min(...attempts.map((a) => a.at))) : start;
  let bestBefore = 0;
  for (let w = first; w < start; w = addDays(w, 7)) bestBefore = Math.max(bestBefore, xpIn(w, addDays(w, 7)));
  return {
    start,
    end,
    xp,
    xpLastWeek: xpIn(addDays(start, -7), start),
    bestWeekEver: xp > 0 && xp > bestBefore && first < start,
    answered: graded.length,
    correct: graded.filter((a) => a.score >= 0.7).length,
    days,
    bestDay: best,
    lectures: rewards.filter(([k, r]) => k.startsWith(LEC_PREFIX) && inWeek(r.at)).length,
    arrivals: rewards.filter(([, r]) => inWeek(r.upd ?? r.at)).flatMap(([, r]) => { const x = animalFor(r.id) ?? landmarkFor(r.id); return x ? [{ id: r.id, name: x.name, fact: x.fact }] : []; }),
  };
}

export async function loadWeek(start: number): Promise<WeekReport> {
  const [attempts, rewards, tries] = await Promise.all([(await db()).getAll('attempts'), savedRewards(), loadTries()]);
  return computeWeek(attempts, rewards, start, essayXp(tries));
}
