/** Progress tracker: plain totals from the attempts already stored. Time is the per-answer time, so the home screen never counts. */
import type { Attempt, Item, Lecture, LearnSection } from '../types';
import { dayKey } from '../engine/streak';
import { CORRECT, latestScores, lectureState } from './progress';

/** Same cap as the wrapped summary: a long pause on one question counts as five minutes. */
export const ANSWER_CAP_MS = 5 * 60_000;

export interface Totals {
  minutes: number;
  answers: number;
  reviews: number; // answers to questions seen before
  newItems: number; // first-time questions
  lectures: number; // lectures fully worked through
  accuracy: number | null; // share of answers scored at CORRECT or above
  confidence: number | null; // mean of the 1-4 confidence picks
}

export function totals(attempts: Attempt[], lectures: number): Totals {
  const real = attempts.filter((a) => !a.elaboration);
  const n = real.length, said = real.filter((a) => !a.quick); // MCQ practice never asks how sure you are
  return {
    minutes: Math.round(real.reduce((s, a) => s + Math.min(a.durationMs, ANSWER_CAP_MS), 0) / 60_000),
    answers: n,
    reviews: real.filter((a) => !a.firstExposure).length,
    newItems: real.filter((a) => a.firstExposure).length,
    lectures,
    accuracy: n ? real.filter((a) => a.score >= CORRECT).length / n : null,
    confidence: said.length ? said.reduce((s, a) => s + a.confidence, 0) / said.length : null,
  };
}

/** Lectures fully worked through, counted per module id. */
export function lecturesDone(lectures: Lecture[], sections: LearnSection[], items: Item[], attempts: Attempt[], now = new Date()): Map<string, number> {
  const itemMap = new Map(items.map((i) => [i.id, i] as const));
  const latest = latestScores(attempts);
  const out = new Map<string, number>();
  for (const l of lectures) {
    if (!lectureState(l, sections, itemMap, latest, now).done) continue;
    out.set(l.moduleId, (out.get(l.moduleId) ?? 0) + 1);
  }
  return out;
}

export interface DayRow {
  key: string; // yyyy-m-d, local
  minutes: number;
  answers: number;
  reviews: number;
}

/** The last `days` days, newest first, today included. Days with nothing show zeros. */
export function lastDays(attempts: Attempt[], days = 7, now = Date.now()): DayRow[] {
  const rows: DayRow[] = [];
  const idx = new Map<string, DayRow>();
  for (let i = 0; i < days; i++) {
    const key = dayKey(now - i * 86_400_000);
    const row = { key, minutes: 0, answers: 0, reviews: 0 };
    rows.push(row);
    idx.set(key, row);
  }
  for (const a of attempts) {
    if (a.elaboration) continue;
    const row = idx.get(dayKey(a.at));
    if (!row) continue;
    row.minutes += Math.min(a.durationMs, ANSWER_CAP_MS) / 60_000;
    row.answers += 1;
    if (!a.firstExposure) row.reviews += 1;
  }
  for (const r of rows) r.minutes = Math.round(r.minutes);
  return rows;
}
