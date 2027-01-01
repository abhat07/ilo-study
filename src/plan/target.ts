/**
 * The daily target, in lecture progress (the same rings as each lecture: 1.0 = one whole lecture).
 *
 *  - Both modules every day, so neither goes more than a day unseen (spacing), each studied as its own block
 *    (blocked practice for new material). With no first exam to lead, the module to start with alternates day by day.
 *  - The target is what's left (≈20 lectures a module until you mark uploading complete) spread evenly over
 *    the days to the learn-by date (5 Jan), so the days after it are free for review and essay practice. Anything still left
 *    after that date spreads up to the exam's review days (deadline.ts), and a module drops out on its exam day. It's fixed for the
 *    day when you first open the app, and works itself out again tomorrow, so a missed or light day is caught
 *    up automatically over the days remaining.
 *  - The first exam's module leads every day and takes more of the lessons, so it's finished first. After the learn-by
 *    date it takes a growing part of the revision too, up to the day before its exam (deadline.ts).
 *  - Reviews come first, held to minutes a day (reviewGoals) and fixed for the day like the lecture goal. Any answer to a question you've seen before counts, including the recap
 *    questions inside lessons. The target needs both: reviews, then lectures.
 *  - Hitting it: +100 XP, a celebration (and a notification if you allow them), a target streak, and valley
 *    visitors for target streaks of 3, 7, 14 and 21 days.
 *
 * Records (kv, synced; removed by "Start again"):
 *   target:day:<dayKey>   {at, base, goal, lead, reviews, fast}   today's starting progress, lecture goal and review goal per module
 *   target:done:<dayKey>  {at}                     the day's target was hit
 */
import { byModule, db, notifyChange } from '../db';
import { endOfToday } from '../engine/scheduler';
import { dayKey } from '../engine/streak';
import { daysBetween, daysToExam, firstExam, learnUntil, midnight, splitLessons } from './deadline';
import { dueKeys, freshPicks, pointOf, reviewOrder, reviewScope, unreviewed } from '../learn/points';
import { paceFrom } from '../learn/progress';
import type { Attempt, Item } from '../types';
import { REVIEWS_IN_ANKI, ankiDayKey, ankiStatus } from '../anki';

/** Topics a review has waiting today. `open`: an unlimited review also asks topics never reviewed before their date. */
function waitingTopics(items: Item[], attempts: Attempt[], now: number, open: boolean): Set<string> {
  const due = dueKeys(items, endOfToday(new Date(now)));
  if (open) { const never = unreviewed(items, attempts, now); for (const i of items) if (i.status === 'active' && never.has(pointOf(i))) due.add(pointOf(i)); }
  return due;
}

/**
 * Reviews for the target: questions due today, and answers today to questions you'd already answered on an
 * earlier day (so retrying one you just missed doesn't count, but recap questions inside lessons do).
 */
export function reviewCounts(items: Item[], attempts: Attempt[], now: number, moduleId = items[0]?.moduleId, open = false): { dueNow: number; dueMinutes: number; reviewsToday: number; backlog: number } {
  if (REVIEWS_IN_ANKI) {
    const anki = ankiStatus();
    const dueNow = moduleId ? (anki?.due[moduleId] ?? 0) : 0;
    const reviewsToday = moduleId ? (anki?.days[ankiDayKey(now)]?.[moduleId] ?? 0) : 0;
    return { dueNow, dueMinutes: dueNow * 25 / 60, reviewsToday, backlog: 0 };
  }
  const start = midnight(now);
  // by point: questions on one point share a schedule, so a due point counts once (learn/points.ts)
  const key = new Map(items.map((i) => [i.id, pointOf(i)]));
  const k = (id: string) => key.get(id) ?? id;
  const before = new Set(attempts.filter((a) => a.at < start).map((a) => k(a.itemId)));
  // time at your own speed for the question each due point asks next (reviewOrder)
  const due = waitingTopics(items, attempts, now, open), next = new Map<string, Item>();
  for (const i of items) if (i.status === 'active' && due.has(pointOf(i)) && (!next.has(pointOf(i)) || reviewOrder(i, next.get(pointOf(i))!) < 0)) next.set(pointOf(i), i);
  const pace = paceFrom(attempts, new Map(items.map((i) => [i.id, i])));
  return {
    dueNow: due.size,
    dueMinutes: [...next.values()].reduce((s, i) => s + pace[i.type] * (i.type === 'short' ? WRITTEN_WAIT : 1), 0) / 60,
    backlog: dueKeys(items, new Date(start)).size,
    reviewsToday: attempts.filter((a) => a.at >= start && !a.elaboration && !a.retry && (a.extra || before.has(k(a.itemId)))).length,
  };
}

/** Reviews newly falling due on each of the next `days` days (tomorrow first), by point, if nothing more is answered. */
export function reviewForecast(items: Item[], now: number, days = 7): number[] {
  if (REVIEWS_IN_ANKI) return [];
  const t = new Date(now);
  // local-calendar day boundaries (not +24h), so a DST change doesn't shift them
  const endOfDay = (n: number) => new Date(t.getFullYear(), t.getMonth(), t.getDate() + n + 1).getTime() - 1;
  let prev = dueKeys(items, new Date(endOfDay(0))).size;
  return Array.from({ length: days }, (_, i) => {
    const n = dueKeys(items, new Date(endOfDay(i + 1))).size;
    const c = Math.max(0, n - prev);
    prev = n;
    return c;
  });
}

export const TARGET_XP = 100;
export const DAILY_XP_GOAL = 1000;
/** Minutes of reviews a day while lectures are left, both modules together, and the first exam's part of them. */
export const REVIEW_MINUTES = 40;
export const FIRST_REVIEWS = 0.7;
/** Extra minutes for the later exam's reviews while both modules are being learnt: without them about a third of its topics were never reviewed. */
export const LATER_EXTRA = 10;
/** Minutes a day that count as done once a module's lectures are finished, and the day before its exam. */
export const OPEN_MINUTES = 120;
export const LAST_MINUTES = 180;
/** New written questions review brings in a day. */
export const NEW_WRITTEN = 5;
/** Measured from answers up to 1 Jan 2027, feedback included. */
const QUICK_MINUTES = 0.6, WRITTEN_MINUTES = 2.2;
/** A written answer's usual pace leaves out the slowest ones and the wait for its mark. */
const WRITTEN_WAIT = 1.7;
export const DAY_PREFIX = 'target:day:';
export const DONE_PREFIX = 'target:done:';
const DAY = 86_400_000;

export interface TargetModuleIn {
  id: string;
  short: string;
  name?: string;
  /** lectures planned (uploaded + assumed) */
  lectures: number;
  /** lectures uploaded */
  uploaded: number;
  complete: boolean;
  /** progress so far: the sum of lecture rings (0..lectures) */
  progress: number;
  /** exam date, YYYY-MM-DD ('' = none) */
  exam?: string;
  /** unfinished lectures in order: where to go, minutes left at your pace (the same estimate as the exam plan), how far through (0..1) */
  queue?: { path: string; label: string; left: number; frac: number }[];
  /** where to go to continue: the first of them */
  next?: { path: string; label: string };
  /** reviews left today (questions you've seen whose review date is today or earlier) */
  dueNow?: number;
  /** minutes they take at your own speed */
  dueMinutes?: number;
  /** answers today to questions you'd seen before */
  reviewsToday?: number;
  /** of dueNow, the backlog: those that fell due before today */
  backlog?: number;
  /** every lecture is finished (or the exam is tomorrow): reviews have no limit */
  open?: boolean;
  /** new written questions review still brings in today, and those answered today */
  freshLeft?: number;
  freshToday?: number;
  /** reviews newly due on each of the next 7 days, tomorrow first */
  forecast?: number[];
}

export interface DayRec { at: number; /** the learn-by and exam dates it was worked out from */ by?: string; /** last edit, so other devices take it (sync) */ upd?: number; base: Record<string, number>; goal: Record<string, number>; lead: string; lectures?: Record<string, number>; /** due reviews to do today, per module */ reviews?: Record<string, number>; /** counted with fast pass lessons */ fast?: boolean; /** its review goal is held to minutes */ timed?: boolean }

export interface TargetModule extends TargetModuleIn {
  goal: number; // lectures to do today
  doneToday: number; // lectures done today
  left: number; // lectures left in the module
  reviewGoal: number; // due reviews to do today
  reviewsDone: number; // answered today (capped at nothing: extra reviews are fine)
  reviewsHit: boolean;
  /** reviews still to do today, new written questions included: what's left of the goal, or everything waiting once the lectures are finished */
  toDo: number;
  hit: boolean;
}

export interface Target {
  day: string;
  daysLeft: number; // to learnBy, today included
  learnBy: number;
  modules: TargetModule[]; // lead module first
  lead: string;
  goal: number;
  doneToday: number;
  reviewGoal: number;
  reviewsDone: number;
  hit: boolean;
  streak: number; // target days in a row (today counts once hit; an unhit today doesn't break it yet)
  best: number;
}

const round = (x: number, step = 0.05) => Number((Math.ceil(x / step - 1e-9) * step).toFixed(2)); // toFixed drops float noise (0.05 × 1700 → 85.00000000000001)

/** Days from today to the learn-by date, both included (at least 1). */
export function daysTo(learnBy: number, now: number): number {
  return Math.max(1, Math.round((midnight(learnBy) - midnight(now)) / DAY) + 1);
}

/** Which module leads today: they take turns, day by day. */
export function leadFor(ids: string[], now: number): string {
  const n = Math.floor(midnight(now) / DAY + 0.5);
  return ids.length ? ids[n % ids.length] : '';
}

/**
 * Today's review goal per module, held to minutes a day so reviews never crowd out the lectures: REVIEW_MINUTES between the
 * modules still being learnt, FIRST_REVIEWS of it for the first exam's (more if the others don't need theirs). A module
 * whose lectures are finished has OPEN_MINUTES of its own (LAST_MINUTES the day before its exam), and its review carries on
 * past that for as long as you like. The day's new written questions are part of the time.
 */
export function reviewGoals(mods: TargetModuleIn[], now = Date.now()): Record<string, number> {
  const first = firstExam(mods, now);
  const rows = mods.map((m) => {
    // what was there at the start of the day: due now plus reviews already done today
    const fresh = (m.freshLeft ?? 0) + (m.freshToday ?? 0), due = (m.dueNow ?? 0) + Math.max(0, (m.reviewsToday ?? 0) - (m.freshToday ?? 0));
    const each = m.dueNow && m.dueMinutes ? m.dueMinutes / m.dueNow : QUICK_MINUTES;
    return { m, fresh, due, each, need: due * each + fresh * WRITTEN_MINUTES };
  });
  const learning = rows.filter((r) => !r.m.open), total = learning.reduce((n, r) => n + r.need, 0), kept = REVIEW_MINUTES * (1 - FIRST_REVIEWS);
  const lead = learning.find((r) => r.m.id === first);
  const minutes = (r: (typeof rows)[number]) => {
    // with the first exam's lectures finished, the other module has all REVIEW_MINUTES, out of the unlimited one's
    if (r.m.open) return (daysToExam(r.m.exam ?? '', now) === 1 ? LAST_MINUTES : OPEN_MINUTES) - (total && !lead ? REVIEW_MINUTES - kept : 0);
    if (!lead) return total ? Math.max(REVIEW_MINUTES * r.need / total, 0) : 0;
    const others = total - lead.need;
    if (r === lead) return Math.max(REVIEW_MINUTES - kept, REVIEW_MINUTES - others);
    const spare = Math.max(0, REVIEW_MINUTES - kept - lead.need);
    return others ? ((kept + LATER_EXTRA + spare) * r.need) / others : 0;
  };
  return Object.fromEntries(rows.map((r) => {
    const fresh = Math.min(r.fresh, Math.floor(minutes(r) / WRITTEN_MINUTES));
    return [r.m.id, fresh + Math.min(r.due, Math.floor((minutes(r) - fresh * WRITTEN_MINUTES) / r.each + 1e-6))];
  }));
}

const dates = (mods: TargetModuleIn[], learnBy: number) => [dayKey(learnBy), ...mods.map((m) => `${m.id}:${m.exam ?? ''}`)].join('|');

/** Today's goal per module: what's left, spread evenly over its learning days (to the learn-by date, or the exam's review days), with more of the day for the first exam. */
export function dayGoals(mods: TargetModuleIn[], learnBy: number, now: number): DayRec {
  const base: Record<string, number> = {};
  const goal: Record<string, number> = {};
  const even = mods.map((m) => {
    base[m.id] = m.progress;
    const left = Math.max(0, m.lectures - m.progress);
    return { id: m.id, left, rate: left / Math.max(1, daysBetween(now, learnUntil(m.exam ?? '', learnBy, now))) };
  });
  const first = firstExam(mods, now);
  const split = splitLessons(even, first);
  for (const m of even) goal[m.id] = m.left <= 0 ? 0 : Math.min(m.left, round(split[m.id]));
  const lectures = Object.fromEntries(mods.map((m) => [m.id, m.lectures]));
  return { at: now, by: dates(mods, learnBy), base, goal, lead: first || leadFor(mods.map((m) => m.id), now), lectures, reviews: reviewGoals(mods, now), timed: true };
}

/** Target days in a row up to today (an unhit today doesn't break the run yet), and the best run. */
export function targetStreak(doneDays: Set<string>, now: number): { streak: number; best: number } {
  let streak = 0;
  let t = midnight(now);
  if (!doneDays.has(dayKey(t))) t -= DAY;
  while (doneDays.has(dayKey(t))) { streak++; t -= DAY; }
  const sorted = [...doneDays].sort();
  let best = 0, run = 0, prev = 0;
  for (const k of sorted) {
    const [y, m, d] = k.split('-').map(Number);
    const at = new Date(y, m - 1, d).getTime();
    run = prev && Math.round((at - prev) / DAY) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = at;
  }
  return { streak, best: Math.max(best, streak) };
}

export function computeTarget(mods: TargetModuleIn[], rec: DayRec, doneDays: Set<string>, learnBy: number, now: number): Target {
  const day = dayKey(now);
  const modules = mods.map((m) => {
    const goal = rec.goal[m.id] ?? 0;
    const doneToday = Math.max(0, m.progress - (rec.base[m.id] ?? m.progress));
    const reviewGoal = rec.reviews?.[m.id] ?? 0;
    const reviewsDone = m.reviewsToday ?? 0;
    const there = (m.dueNow ?? 0) + (m.freshLeft ?? 0);
    const reviewsHit = reviewsDone >= reviewGoal || (m.dueNow !== undefined && !there);
    const toDo = m.open ? there : Math.min(there, Math.max(0, reviewGoal - reviewsDone)); // lectures finished: everything waiting, to work through
    return { ...m, goal, doneToday, left: Math.max(0, m.lectures - m.progress), reviewGoal, reviewsDone, reviewsHit, toDo, hit: reviewsHit && doneToday >= goal - 1e-6 };
  });
  modules.sort((a, b) => Number(b.id === rec.lead) - Number(a.id === rec.lead));
  const hit = modules.length > 0 && modules.every((m) => m.hit) && modules.some((m) => m.goal > 0 || m.reviewGoal > 0 || doneDays.has(day));
  // the day lessons actually have to be done by: the learn-by date, or later (up to the review days) once that has gone
  const doneBy = modules.length ? midnight(Math.max(...modules.map((m) => learnUntil(m.exam ?? '', learnBy, now))) - DAY / 2) : learnBy;
  const days = new Set(doneDays);
  if (hit) days.add(day);
  const { streak, best } = targetStreak(days, now);
  return {
    day, daysLeft: daysTo(doneBy, now), learnBy: doneBy, modules, lead: rec.lead,
    goal: modules.reduce((s, m) => s + m.goal, 0),
    doneToday: modules.reduce((s, m) => s + Math.min(m.doneToday, Math.max(m.goal, m.doneToday)), 0),
    reviewGoal: modules.reduce((s, m) => s + m.reviewGoal, 0),
    reviewsDone: modules.reduce((s, m) => s + Math.min(m.reviewsDone, m.reviewGoal), 0),
    hit, streak, best,
  };
}

// ---------------- loading and recording ----------------

/** Minutes for the reviews still to do today, at your own speed. */
export function reviewTime(m: TargetModule): number {
  const fresh = Math.min(m.freshLeft ?? 0, m.toDo);
  return Math.ceil(fresh * WRITTEN_MINUTES + ((m.dueMinutes ?? 0) * (m.toDo - fresh)) / (m.dueNow || 1));
}

async function kvKeys(prefix: string): Promise<string[]> {
  return (await (await db()).getAllKeys('kv')).map(String).filter((k) => k.startsWith(prefix));
}

export async function doneDays(): Promise<Set<string>> {
  return new Set((await kvKeys(DONE_PREFIX)).map((k) => k.slice(DONE_PREFIX.length)));
}

/**
 * The lectures today's goal still needs, in order, with the minutes for just the part it needs. The last one can be
 * part of a lecture (`to`: how far through it to get), unless that part is 90% or more: then it is the whole lecture.
 */
export function todaysLectures(m: Pick<TargetModule, 'goal' | 'doneToday' | 'queue'>) {
  const out: { path: string; label: string; minutes: number; share: number; to: number }[] = [];
  let need = m.goal - m.doneToday;
  for (const l of m.queue ?? []) {
    if (need <= 1e-6) break;
    const room = 1 - l.frac;
    const share = need >= room - 0.1 ? room : need;
    out.push({ path: l.path, label: l.label, minutes: Math.max(1, Math.round((l.left * share) / room)), share, to: l.frac + share });
    need -= share;
  }
  return out;
}

export async function loadTarget(now = Date.now()): Promise<Target | null> {
  const [{ sortedModules }, { plannedLectures }, { lectureOverview }, { examDate, fastPass, learnByDate }] = await Promise.all([
    import('../db'), import('./load'), import('../learn/overview'), import('./store'),
  ]);
  const topics = new Map<string, { waiting: Set<string>; answered: Set<string> }>();
  const mods: TargetModuleIn[] = [], written = new Set<string>(['short', 'number']);
  const { ok, fresh: unmet } = await reviewScope();
  const fast = await fastPass(); // read once: progress and the day's record must be counted the same way
  for (const m of await sortedModules()) {
    if (m.iloStatus !== 'confirmed') continue;
    const exam = await examDate(m.id);
    if (daysToExam(exam, now) <= 0) continue; // the exam is today or over
    const rows = await lectureOverview(m.id, fast);
    const { lectures, complete } = await plannedLectures(m.id, rows);
    const queue = lectures.filter((l) => !l.done).map((l) => ({
      ...(l.placeholder ? { path: `/m/${m.id}/upload`, label: `Upload L${l.number}` } : { path: `/m/${m.id}/l/${l.id}`, label: `L${l.number} · ${l.title}` }),
      left: l.left, frac: l.frac ?? 0,
    }));
    const [items, attempts] = await Promise.all([byModule('items', m.id), byModule('attempts', m.id)]);
    const live = items.filter(ok), open = (lectures.length > 0 && !queue.length) || daysToExam(exam, now) === 1;
    const point = new Map(items.map((i) => [i.id, pointOf(i)]));
    topics.set(m.id, { waiting: waitingTopics(live, attempts, now, open), answered: new Set(attempts.filter((a) => a.at >= midnight(now)).map((a) => point.get(a.itemId) ?? a.itemId)) });
    mods.push({
      ...reviewCounts(live, attempts, now, m.id, open),
      forecast: reviewForecast(live, now),
      id: m.id, short: m.short, name: m.name, exam, lectures: lectures.length, uploaded: lectures.filter((l) => !l.placeholder).length, complete,
      progress: lectures.reduce((s, l) => s + (l.frac ?? 0), 0),
      queue,
      next: queue[0],
      open,
      freshToday: attempts.filter((a) => a.extra && !a.retry && a.at >= midnight(now) && written.has(items.find((i) => i.id === a.itemId)?.type ?? '')).length,
    });
  }
  if (!mods.length) return null;
  // the day's new written questions go to the first exam's module, and to the next one only when that has none
  let room = NEW_WRITTEN - mods.reduce((n, m) => n + m.freshToday!, 0);
  for (const m of [...mods].sort((a, b) => daysToExam(a.exam ?? '', now) - daysToExam(b.exam ?? '', now) || 0)) {
    const { waiting, answered } = topics.get(m.id)!, picks = freshPicks(unmet.filter((i) => i.moduleId === m.id), answered, room);
    m.freshLeft = picks.length;
    room -= m.freshLeft;
    const both = picks.filter((i) => waiting.has(pointOf(i))).length; // asked once, through the written question: not counted as due as well
    if (both) { m.dueMinutes! *= 1 - both / m.dueNow!; m.dueNow! -= both; }
  }
  const learnBy = await learnByDate();
  const d = await db();
  const key = DAY_PREFIX + dayKey(now);
  let rec = (await d.get('kv', key)) as DayRec | undefined;
  // a module added later today gets its goal worked out without changing the others'; so does one whose
  // lecture count changed (e.g. you ticked "all lectures uploaded"), from where it stood this morning
  const changed = (r: DayRec) => mods.filter((m) => !(m.id in r.goal) || (r.lectures && r.lectures[m.id] !== m.lectures));
  // (a day started before reviews were part of the target gets its review goal now)
  const moved = !!rec && rec.by !== dates(mods, learnBy); // a learn-by or exam date changed: today is worked out again, from this morning
  // fast pass switched on or off: every ring just moved, so today starts again from here (the reviews asked for stay)
  const switched = !!rec && !!rec.fast !== fast;
  if (!rec || switched || moved || changed(rec).length || !rec.reviews || !rec.timed) {
    const fresh = dayGoals(mods.map((m) => ({ ...m, progress: (switched ? undefined : rec?.base[m.id]) ?? m.progress })), learnBy, now);
    if (rec && !rec.timed) rec = { ...rec, reviews: fresh.reviews, timed: true, upd: now }; // a day begun before reviews had a time limit
    else if (rec && (switched || moved)) rec = { ...fresh, at: rec.at, upd: now, fast, reviews: moved ? fresh.reviews : { ...fresh.reviews, ...rec.reviews } };
    else if (rec) {
      const goal = { ...rec.goal }, base = { ...fresh.base, ...rec.base };
      for (const m of changed(rec)) goal[m.id] = fresh.goal[m.id];
      rec = { ...rec, base, goal, lectures: fresh.lectures, reviews: { ...fresh.reviews, ...rec.reviews }, upd: now };
    } else rec = { ...fresh, fast };
    await d.put('kv', rec, key);
  }
  return computeTarget(mods, rec, await doneDays(), learnBy, now);
}

/** Record today's target as hit (once). Returns true the first time. */
export async function recordHit(t: Target): Promise<boolean> {
  if (!t.hit) return false;
  const d = await db();
  const key = DONE_PREFIX + t.day;
  if (await d.get('kv', key)) return false;
  await d.put('kv', { at: Date.now() }, key);
  notifyChange();
  return true;
}

let checking = false;
/** Called after changes: celebrates the moment today's target is hit. */
export async function checkTarget(): Promise<void> {
  if (checking) return;
  checking = true;
  try {
    const t = await loadTarget();
    if (t && (await recordHit(t))) dispatchEvent(new CustomEvent('target-hit', { detail: t }));
  } finally {
    checking = false;
  }
}

export const fmtLectures = (x: number) => (Math.round(x * 100) / 100).toFixed(x < 10 ? 2 : 1).replace(/\.?0+$/, '') || '0';
