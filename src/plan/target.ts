/**
 * The daily target, in lecture progress (the same rings as each lecture: 1.0 = one whole lecture).
 *
 *  - Both modules every day, so neither goes more than a day unseen (spacing), each studied as its own block
 *    (blocked practice for new material). The module to start with alternates day by day.
 *  - The target is what's left (≈20 lectures a module until you mark uploading complete) spread evenly over
 *    the days to the learn-by date (31 Dec), so January is free for review and past papers. It's fixed for the
 *    day when you first open the app, and works itself out again tomorrow, so a missed or light day is caught
 *    up automatically over the days remaining.
 *  - Due reviews come first: the whole backlog (due before today), then up to 30 of today's newly due ones (split
 *    between the modules by how many each has), fixed for the day like the lecture goal. Sessions serve the backlog
 *    first, and the Review button stays until nothing is due. Any answer to a question you've seen before counts, including the recap
 *    questions inside lessons. The target needs both: reviews, then lectures.
 *  - Hitting it: +100 XP, a celebration (and a notification if you allow them), a target streak, and reef
 *    visitors for target streaks of 3, 7, 14 and 21 days.
 *
 * Records (kv, synced; removed by "Start again"):
 *   target:day:<dayKey>   {at, base, goal, lead, reviews}   today's starting progress, lecture goal and review goal per module
 *   target:done:<dayKey>  {at}                     the day's target was hit
 */
import { byModule, db, notifyChange } from '../db';
import { endOfToday } from '../engine/scheduler';
import { dayKey } from '../engine/streak';
import { dueKeys, pointOf, reviewable } from '../learn/points';
import type { Attempt, Item } from '../types';

/**
 * Reviews for the target: questions due today, and answers today to questions you'd already answered on an
 * earlier day (so retrying one you just missed doesn't count, but recap questions inside lessons do).
 */
export function reviewCounts(items: Item[], attempts: Attempt[], now: number): { dueNow: number; reviewsToday: number; backlog: number } {
  const start = midnight(now);
  // by point: questions on one point share a schedule, so a due point counts once (learn/points.ts)
  const key = new Map(items.map((i) => [i.id, pointOf(i)]));
  const k = (id: string) => key.get(id) ?? id;
  const before = new Set(attempts.filter((a) => a.at < start).map((a) => k(a.itemId)));
  return {
    dueNow: dueKeys(items, endOfToday(new Date(now))).size,
    backlog: dueKeys(items, new Date(start)).size,
    reviewsToday: attempts.filter((a) => a.at >= start && !a.elaboration && !a.retry && before.has(k(a.itemId))).length,
  };
}

/** Reviews newly falling due on each of the next `days` days (tomorrow first), by point, if nothing more is answered. */
export function reviewForecast(items: Item[], now: number, days = 7): number[] {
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
/** Most of today's newly due reviews the target asks for (on top of the whole backlog). */
export const REVIEW_CAP = 30;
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
  /** where to go to continue */
  next?: { path: string; label: string };
  /** reviews left today (questions you've seen whose review date is today or earlier) */
  dueNow?: number;
  /** answers today to questions you'd seen before */
  reviewsToday?: number;
  /** of dueNow, the backlog: those that fell due before today */
  backlog?: number;
  /** reviews newly due on each of the next 7 days, tomorrow first */
  forecast?: number[];
}

export interface DayRec { at: number; /** last edit, so other devices take it (sync) */ upd?: number; base: Record<string, number>; goal: Record<string, number>; lead: string; lectures?: Record<string, number>; /** due reviews to do today, per module */ reviews?: Record<string, number> }

export interface TargetModule extends TargetModuleIn {
  goal: number; // lectures to do today
  doneToday: number; // lectures done today
  left: number; // lectures left in the module
  reviewGoal: number; // due reviews to do today
  reviewsDone: number; // answered today (capped at nothing: extra reviews are fine)
  reviewsHit: boolean;
  hit: boolean;
}

export interface Target {
  day: string;
  daysLeft: number; // to the learn-by date, today included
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

const midnight = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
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
 * Today's review goal per module: the whole backlog (everything that fell due before today) first, then up to
 * REVIEW_CAP of today's newly due ones (split between the modules by how many each has).
 */
export function reviewGoals(mods: TargetModuleIn[]): Record<string, number> {
  // what was due at the start of the day: due now plus reviews already done today
  const due = Object.fromEntries(mods.map((m) => [m.id, (m.dueNow ?? 0) + (m.reviewsToday ?? 0)]));
  const old = Object.fromEntries(mods.map((m) => [m.id, Math.min(m.backlog ?? 0, due[m.id])]));
  const fresh = Object.fromEntries(mods.map((m) => [m.id, due[m.id] - old[m.id]]));
  const total = Object.values(fresh).reduce((a, b) => a + b, 0);
  return Object.fromEntries(mods.map((m) => [m.id, old[m.id] + (total <= REVIEW_CAP ? fresh[m.id] : Math.round((REVIEW_CAP * fresh[m.id]) / total))]));
}

/** Today's goal per module: what's left, spread evenly over the days to the learn-by date. */
export function dayGoals(mods: TargetModuleIn[], learnBy: number, now: number): DayRec {
  const days = daysTo(learnBy, now);
  const base: Record<string, number> = {};
  const goal: Record<string, number> = {};
  for (const m of mods) {
    base[m.id] = m.progress;
    const left = Math.max(0, m.lectures - m.progress);
    goal[m.id] = left <= 0 ? 0 : Math.min(left, round(left / days));
  }
  const lectures = Object.fromEntries(mods.map((m) => [m.id, m.lectures]));
  return { at: now, base, goal, lead: leadFor(mods.map((m) => m.id), now), lectures, reviews: reviewGoals(mods) };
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
    const reviewsHit = reviewsDone >= reviewGoal || m.dueNow === 0;
    return { ...m, goal, doneToday, left: Math.max(0, m.lectures - m.progress), reviewGoal, reviewsDone, reviewsHit, hit: reviewsHit && doneToday >= goal - 1e-6 };
  });
  modules.sort((a, b) => Number(b.id === rec.lead) - Number(a.id === rec.lead));
  const hit = modules.length > 0 && modules.every((m) => m.hit) && modules.some((m) => m.goal > 0 || m.reviewGoal > 0 || doneDays.has(day));
  const days = new Set(doneDays);
  if (hit) days.add(day);
  const { streak, best } = targetStreak(days, now);
  return {
    day, daysLeft: daysTo(learnBy, now), learnBy, modules, lead: rec.lead,
    goal: modules.reduce((s, m) => s + m.goal, 0),
    doneToday: modules.reduce((s, m) => s + Math.min(m.doneToday, Math.max(m.goal, m.doneToday)), 0),
    reviewGoal: modules.reduce((s, m) => s + m.reviewGoal, 0),
    reviewsDone: modules.reduce((s, m) => s + Math.min(m.reviewsDone, m.reviewGoal), 0),
    hit, streak, best,
  };
}

// ---------------- loading and recording ----------------

async function kvKeys(prefix: string): Promise<string[]> {
  return (await (await db()).getAllKeys('kv')).map(String).filter((k) => k.startsWith(prefix));
}

export async function doneDays(): Promise<Set<string>> {
  return new Set((await kvKeys(DONE_PREFIX)).map((k) => k.slice(DONE_PREFIX.length)));
}

export async function loadTarget(now = Date.now()): Promise<Target | null> {
  const [{ sortedModules }, { plannedLectures }, { lectureOverview }, { learnByDate }] = await Promise.all([
    import('../reef/state'), import('./load'), import('../learn/overview'), import('./store'),
  ]);
  const mods: TargetModuleIn[] = [];
  const ok = await reviewable();
  for (const m of await sortedModules()) {
    if (m.iloStatus !== 'confirmed') continue;
    const rows = await lectureOverview(m.id);
    const { lectures, complete } = await plannedLectures(m.id, rows);
    const next = lectures.find((l) => !l.done);
    const [items, attempts] = await Promise.all([byModule('items', m.id), byModule('attempts', m.id)]);
    const live = items.filter(ok);
    mods.push({
      ...reviewCounts(live, attempts, now),
      forecast: reviewForecast(live, now),
      id: m.id, short: m.short, name: m.name, lectures: lectures.length, uploaded: lectures.filter((l) => !l.placeholder).length, complete,
      progress: lectures.reduce((s, l) => s + (l.frac ?? 0), 0),
      next: !next ? undefined : next.placeholder
        ? { path: `/m/${m.id}/upload`, label: `Upload L${next.number}` }
        : { path: `/m/${m.id}/l/${next.id}`, label: `L${next.number} · ${next.title}` },
    });
  }
  if (!mods.length) return null;
  const learnBy = await learnByDate();
  const d = await db();
  const key = DAY_PREFIX + dayKey(now);
  let rec = (await d.get('kv', key)) as DayRec | undefined;
  // a module added later today gets its goal worked out without changing the others'; so does one whose
  // lecture count changed (e.g. you ticked "all lectures uploaded"), from where it stood this morning
  const changed = (r: DayRec) => mods.filter((m) => !(m.id in r.goal) || (r.lectures && r.lectures[m.id] !== m.lectures));
  // (a day started before reviews were part of the target gets its review goal now)
  if (!rec || changed(rec).length || !rec.reviews) {
    const fresh = dayGoals(mods, learnBy, now);
    if (rec) {
      const goal = { ...rec.goal }, base = { ...fresh.base, ...rec.base };
      for (const m of changed(rec)) goal[m.id] = dayGoals([{ ...m, progress: base[m.id] }], learnBy, now).goal[m.id];
      rec = { ...rec, base, goal, lectures: fresh.lectures, reviews: { ...fresh.reviews, ...rec.reviews }, upd: now };
    } else rec = fresh;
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
