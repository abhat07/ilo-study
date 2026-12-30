/** FSRS spaced repetition (ts-fsrs). One card per item. */
import { FSRS, Rating, State, createEmptyCard, type Card, type Grade } from 'ts-fsrs';
import type { Confidence } from '../types';
import { daysBetween, parseDay } from '../plan/deadline';

/** Recall the schedule aims for: 85% (90% asked for several hundred reviews a day at 20 lectures a module). */
export const RETENTION = 0.85;
/** Core concepts (big ideas an essay could be built on) come back sooner. */
export const CORE_RETENTION = 0.9;
// No minute/hour steps: a miss is next due tomorrow at the earliest, so it can't be served straight back.
const f = new FSRS({ request_retention: RETENTION, enable_fuzz: true, maximum_interval: 180, enable_short_term: false });
const fCore = new FSRS({ request_retention: CORE_RETENTION, enable_fuzz: true, maximum_interval: 180, enable_short_term: false });

export function newCard(now = new Date()): Card {
  return createEmptyCard(now);
}

/**
 * Turn an answer into an FSRS grade. A correct guess (confidence 2, "I guessed") is a weak memory, so it is
 * scheduled sooner than a plain Submit (3). 4 ("Certain") is only on answers from before 30 Dec 2026.
 */
export function gradeFor(score: number, confidence: Confidence, hinted = false): Grade {
  if (score < 0.5) return Rating.Again;
  if (hinted) return Rating.Hard; // got there with help: review sooner
  if (score < 0.7 || confidence <= 2) return Rating.Hard;
  if (score >= 0.99 && confidence === 4) return Rating.Easy;
  return Rating.Good;
}

/** An answer as the schedule counts it: a miss you dispute is half right (Hard) until it's marked again, so it neither comes straight back nor counts as known. */
export const standing = <T extends { score: number; disputed?: boolean }>(a: T): T => (a.disputed && a.score < 0.5 ? { ...a, score: 0.5 } : a);

/** Capped reviews are spread over this many days before the exam, so they don't all land on the day before. */
export const EXAM_SPREAD_DAYS = 7;

const daysBefore = (exam: Date, back: number) => new Date(exam.getFullYear(), exam.getMonth(), exam.getDate() - back);

/** How many days before the exam (at local midnight) an answered card's next review can be moved to; 0 = leave it where it is. */
function finalDays(c: Card, exam: Date): number {
  if (c.due < exam) return 0;
  if (!c.last_review || c.last_review < daysBefore(exam, EXAM_SPREAD_DAYS)) return EXAM_SPREAD_DAYS;
  return c.reps === 1 ? Math.max(0, daysBetween(+c.last_review, +exam) - 1) : 0;
}

/**
 * examDate ('YYYY-MM-DD', '' = none): an answer given before the exam's last week whose next review would land after
 * the day before the exam is pulled to a random day in that week, so every point gets a final review. An answer given
 * inside the week is that final review, so it isn't capped again (re-capping piles everything onto the day before).
 * A first answer inside the week isn't a review, so it is still pulled back: to a random day after it, before the exam.
 */
export function review(card: Card, score: number, confidence: Confidence, now = new Date(), hinted = false, core = false, examDate = ''): Card {
  const next = (core ? fCore : f).next(reviveCard(card), now, gradeFor(score, confidence, hinted)).card;
  if (!examDate) return next;
  const [y, m, d] = examDate.split('-').map(Number);
  const days = finalDays(next, new Date(y, m - 1, d));
  return days ? { ...next, due: daysBefore(new Date(y, m - 1, d), days - Math.floor(Math.random() * days)) } : next;
}

/**
 * The same limit for a schedule that wasn't set by a live answer (rebuilt after a sync or regrouping, or the exam date
 * changed). The day comes from the point's key, not chance, so every device picks the same one.
 */
export function capToExam(card: Card, exam: string, key: string): Card {
  if (!exam) return card;
  const c = reviveCard(card);
  const at = new Date(parseDay(exam)), days = c.state === State.New ? 0 : finalDays(c, at);
  if (!days) return card;
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { ...card, due: daysBefore(at, days - (h % days)) };
}

export function retrievability(card: Card, now = new Date()): number {
  const c = reviveCard(card);
  if (c.state === State.New) return 0;
  return f.retrievability(c, now);
}

/** Reviews are done by the day: anything falling due later today is ready now, so a finished review stays finished until tomorrow. */
export const endOfToday = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

export function isDue(card: Card, now = new Date()): boolean {
  const c = reviveCard(card);
  return c.state !== State.New && new Date(c.due).getTime() <= now.getTime();
}

/** Cards restored from a backup file have ISO date strings; turn them back into Dates. */
export function reviveCard(card: Card): Card {
  return {
    ...card,
    due: new Date(card.due),
    last_review: card.last_review ? new Date(card.last_review) : undefined,
  } as Card;
}

export { State };

const replayer = new FSRS({ request_retention: RETENTION, enable_fuzz: false, maximum_interval: 180, enable_short_term: false });
const replayerCore = new FSRS({ request_retention: CORE_RETENTION, enable_fuzz: false, maximum_interval: 180, enable_short_term: false });

/**
 * Rebuild a question's FSRS card from its answer history (used when two devices both answered it).
 * No fuzz, so every device computes exactly the same schedule.
 */
export function replayCard(history: { at: number; score: number; confidence: Confidence; hinted?: boolean; retry?: boolean; disputed?: boolean }[], createdAt: number, core = false): Card {
  let card = createEmptyCard(new Date(createdAt));
  for (const h of [...history].sort((a, b) => a.at - b.at)) {
    if (h.retry) continue;
    card = (core ? replayerCore : replayer).next(card, new Date(h.at), gradeFor(standing(h).score, h.confidence, !!h.hinted)).card;
  }
  return card;
}
