/**
 * Game layer: XP, levels, daily quests, badges, streaks. Everything is DERIVED from the
 * stored attempts and sessions (nothing extra is stored), so backups and restores carry it.
 *
 * Design rules, so the game rewards good learning rather than busywork:
 *  - First attempts at new questions and due reviews earn the most; repeats earn little.
 *  - Confidence is scored with a proper scoring rule (Brier): your expected calibration XP is
 *    highest when the confidence you report is your honest belief, so gaming it never pays.
 *  - "I don't know" still earns a little: attempting first (pretesting) helps learning.
 */
import type { Attempt, SessionRecord } from '../types';
import { REVIEWS_IN_ANKI, ankiStatus } from '../anki';
import { VALLEY_SHOWN } from '../valley/shown';
import { db } from '../db';
import { essayXp, loadTries } from './essay';
import { CONF_PROB } from './mastery';
import { computeStreak, dayKey, DAILY_GOAL, type RestChoice, type StreakState } from './streak';
import { DONE_PREFIX, TARGET_XP } from '../plan/target';

export { dayKey, DAILY_GOAL };
const DAY = 86_400_000;

export interface XpBreakdown {
  total: number;
  parts: { label: string; xp: number }[];
}

/** XP for one stored attempt. */
export function xpForAttempt(a: Attempt): XpBreakdown {
  const parts: { label: string; xp: number }[] = [];
  if (a.quick) return { total: 0, parts }; // MCQ practice earns animals instead (valley/state.ts)
  if (a.elaboration) {
    if (a.response.trim()) parts.push({ label: 'Thought it through', xp: 5 });
    return { total: parts.reduce((s, p) => s + p.xp, 0), parts };
  }
  const skipped = !a.response && a.score === 0;
  if (skipped) {
    parts.push({ label: 'Tried first', xp: 3 });
  } else {
    parts.push(a.firstExposure ? { label: 'New question', xp: 10 } : { label: 'Review', xp: 6 });
    const correct = Math.round((a.firstExposure ? 10 : 5) * a.score);
    if (correct) parts.push({ label: 'Correct', xp: correct });
    if (a.transfer && a.score >= 0.7) parts.push({ label: 'Applied to a new case', xp: 10 });
    if (a.mark.by === 'ai' || a.mark.by === 'self') parts.push({ label: 'Written answer', xp: 5 });
    // Proper scoring rule: 20 × (1 − Brier). Honest confidence maximises expected XP
    // (scale 20, not 10, so rounding to whole XP never breaks that property; see tests).
    const p = CONF_PROB[a.confidence];
    const cal = Math.round(20 * (1 - (p - a.score) ** 2));
    parts.push({ label: 'Honest confidence', xp: cal });
  }
  return { total: parts.reduce((s, p) => s + p.xp, 0), parts };
}

// ---------------- Levels ----------------

export const LEVEL_TITLES = [
  'Nucleotide', 'Codon', 'Gene', 'Operon', 'Plasmid', 'Chromosome', 'Genome', 'Organelle',
  'Cell', 'Tissue', 'Organ', 'Organism', 'Population', 'Ecosystem', 'Biosphere',
];

/** Level L starts at 50·L·(L−1) XP: 0, 100, 300, 600, 1000, … */
export function levelFor(xp: number): { level: number; title: string; floor: number; next: number; progress: number } {
  let L = 1;
  while (50 * (L + 1) * L <= xp) L++;
  const floor = 50 * L * (L - 1);
  const next = 50 * (L + 1) * L;
  return { level: L, title: LEVEL_TITLES[Math.min(L - 1, LEVEL_TITLES.length - 1)], floor, next, progress: (xp - floor) / (next - floor) };
}

// ---------------- Daily quests ----------------

interface QuestDef {
  id: string;
  label: string;
  target: number;
  emoji: string;
  measure: (day: Attempt[], sessions: SessionRecord[]) => number;
}

const graded = (as: Attempt[]) => as.filter((a) => !a.elaboration);

function bestRun(as: Attempt[]): number {
  let best = 0, run = 0;
  for (const a of [...as].sort((x, y) => x.at - y.at)) {
    if (a.elaboration) continue;
    run = a.score >= 0.99 && a.response ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

const QUESTS: QuestDef[] = [
  { id: 'answer15', label: 'Answer 15 questions', target: 15, emoji: '🎯', measure: (d) => graded(d).length },
  { id: 'run5', label: 'Get 5 right in a row', target: 5, emoji: '🔥', measure: (d) => bestRun(d) },
  { id: 'written2', label: 'Answer 2 written questions', target: 2, emoji: '✍️', measure: (d) => graded(d).filter((a) => a.mark.by !== 'auto').length },
  { id: 'session1', label: 'Finish a session', target: 1, emoji: '🏁', measure: (_d, s) => s.filter((x) => x.endedAt && x.attemptIds.length).length },
  { id: 'think3', label: 'Answer 3 "Think it through" prompts', target: 3, emoji: '💭', measure: (d) => d.filter((a) => a.elaboration).length },
  { id: 'sure3', label: 'Get 3 right that you were sure about', target: 3, emoji: '💪', measure: (d) => graded(d).filter((a) => a.confidence >= 3 && a.score >= 0.99).length },
  { id: 'new5', label: 'Try 5 brand-new questions', target: 5, emoji: '✨', measure: (d) => graded(d).filter((a) => a.firstExposure).length },
  ...(!REVIEWS_IN_ANKI ? [{ id: 'review5', label: 'Do 5 spaced reviews', target: 5, emoji: '⏰', measure: (d: Attempt[]) => graded(d).filter((a) => !a.firstExposure).length }] : []),
];
export const QUEST_XP = 30;

function questsForDay(key: string): QuestDef[] {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const pool = [...QUESTS];
  const out: QuestDef[] = [];
  while (out.length < 3) {
    h = (h * 1103515245 + 12345) >>> 0;
    out.push(pool.splice(h % pool.length, 1)[0]);
  }
  return out;
}

export interface QuestStatus {
  id: string;
  label: string;
  emoji: string;
  progress: number;
  target: number;
  done: boolean;
}

// ---------------- Badges ----------------

export interface BadgeDef {
  id: string;
  name: string;
  emoji: string;
  desc: string;
}
export interface Badge extends BadgeDef {
  earned: boolean;
}

export const BADGES: BadgeDef[] = [
  { id: 'first', name: 'First Steps', emoji: '🧫', desc: 'Finish your first session' },
  { id: 'q50', name: 'Lab Regular', emoji: '🧪', desc: 'Answer 50 questions' },
  { id: 'q250', name: 'Research Fellow', emoji: '🔬', desc: 'Answer 250 questions' },
  { id: 'q1000', name: 'Principal Investigator', emoji: '🥼', desc: 'Answer 1,000 questions' },
  { id: 'run5', name: 'Chain Reaction', emoji: '⛓️', desc: '5 correct in a row' },
  { id: 'run10', name: 'PCR Amplified', emoji: '🧬', desc: '10 correct in a row' },
  { id: 'streak3', name: 'Habit Forming', emoji: '🔥', desc: '3-day streak' },
  { id: 'streak7', name: 'Circadian', emoji: '🌗', desc: '7-day streak' },
  { id: 'streak30', name: 'Homeostasis', emoji: '⚖️', desc: '30-day streak' },
  { id: 'transfer5', name: 'Horizontal Transfer', emoji: '🔀', desc: 'Get 5 apply-it-to-a-new-case questions right' },
  { id: 'written10', name: 'Scribe', emoji: '✍️', desc: 'Answer 10 written questions' },
  { id: 'think10', name: 'Deep Thinker', emoji: '💭', desc: 'Answer 10 "Think it through" prompts' },
  { id: 'calibrated', name: 'Well Calibrated', emoji: '🎯', desc: 'Over 30+ answers, your confidence matches reality (Brier < 0.15)' },
  { id: 'perfect', name: 'Flawless', emoji: '💎', desc: 'A session of 8+ questions, all correct' },
  { id: 'comeback', name: 'Repair Enzyme', emoji: '🩹', desc: 'Get a question right after missing it earlier' },
  { id: 'early', name: 'Early Bird', emoji: '🌅', desc: 'Study before 8am' },
  { id: 'owl', name: 'Night Owl', emoji: '🦉', desc: 'Study after 11pm' },
  { id: 'quests', name: 'Quest Complete', emoji: '🏆', desc: 'Finish all 3 daily quests in one day' },
];

// ---------------- Streak / summary ----------------

export interface GameState {
  xp: number;
  todayXp: number;
  level: ReturnType<typeof levelFor>;
  streak: number;
  /** freezes, repair window, rest day, weather, boost and day-by-day history */
  streakInfo: StreakState;
  /** XP added today by the streak boost */
  boostXpToday: number;
  studiedToday: boolean;
  answeredToday: number;
  answeredWeek: number;
  goal: { done: number; target: number };
  quests: QuestStatus[];
  badges: Badge[];
}

export function computeGame(attempts: Attempt[], sessions: SessionRecord[], now = Date.now(), rest: RestChoice[] = [], targetDays: string[] = [], essays: { at: number; xp: number }[] = [], anki: ReturnType<typeof ankiStatus> = null): GameState {
  const today = dayKey(now);
  const byDay = new Map<string, Attempt[]>();
  for (const a of attempts) {
    const k = dayKey(a.at);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k)!.push(a);
  }
  const sessByDay = new Map<string, SessionRecord[]>();
  for (const s of sessions) {
    const k = dayKey(s.startedAt);
    if (!sessByDay.has(k)) sessByDay.set(k, []);
    sessByDay.get(k)!.push(s);
  }
  const essayByDay = new Map<string, { answers: number; xp: number }>();
  for (const e of essays) {
    const k = dayKey(e.at), d = essayByDay.get(k) ?? { answers: 0, xp: 0 };
    d.answers++; d.xp += e.xp; essayByDay.set(k, d);
  }

  // streak: a day counts if anything was answered (in a session or a lesson)
  const activity = new Map<string, { answers: number; graded: number }>();
  for (const [k, as] of byDay) activity.set(k, { answers: as.length, graded: graded(as).length });
  for (const [k, e] of essayByDay) {
    const day = activity.get(k) ?? { answers: 0, graded: 0 };
    day.answers += e.answers; activity.set(k, day);
  }
  for (const [k, ss] of sessByDay) if (!activity.has(k) && ss.some((s) => s.attemptIds.length)) activity.set(k, { answers: 1, graded: 0 });
  if (REVIEWS_IN_ANKI && anki) for (const [date, modules] of Object.entries(anki.days)) {
    const [y, m, d] = date.split('-').map(Number);
    const k = dayKey(new Date(y, m - 1, d).getTime());
    const answers = Object.values(modules).reduce((sum, n) => sum + (Number.isFinite(n) ? n : 0), 0);
    if (answers) { const day = activity.get(k) ?? { answers: 0, graded: 0 }; day.answers += answers; activity.set(k, day); }
  }
  const streakInfo = computeStreak(activity, rest, now, REVIEWS_IN_ANKI && anki ? anki.readAt ?? anki.at : undefined);
  const boostOn = new Map(streakInfo.days.map((d) => [d.key, d.boost]));

  let xp = 0;
  let todayXp = 0;
  let boostXpToday = 0;
  let allQuestsDay = false;
  let quests: QuestStatus[] = [];
  const dayKeys = new Set([...byDay.keys(), ...essayByDay.keys(), today]);
  for (const k of dayKeys) {
    const dayAttempts = byDay.get(k) ?? [];
    const baseXp = dayAttempts.reduce((s, a) => s + xpForAttempt(a).total, 0);
    const boostXp = Math.round(baseXp * (boostOn.get(k) ?? 0));
    let dayXp = baseXp + boostXp + (essayByDay.get(k)?.xp ?? 0);
    if (k === today) boostXpToday = boostXp;
    const qs = questsForDay(k).map((q) => {
      const progress = Math.min(q.target, q.measure(dayAttempts.filter((a) => !a.quick), sessByDay.get(k) ?? []));
      return { id: q.id, label: q.label, emoji: q.emoji, progress, target: q.target, done: progress >= q.target };
    });
    dayXp += qs.filter((q) => q.done).length * QUEST_XP;
    if (qs.every((q) => q.done)) allQuestsDay = true;
    xp += dayXp;
    if (k === today) {
      todayXp = dayXp;
      quests = qs;
    }
  }

  // daily target hit: +TARGET_XP that day
  for (const k of targetDays) {
    xp += TARGET_XP;
    if (k === today) todayXp += TARGET_XP;
  }

  const { streak, longest, studiedToday } = streakInfo;

  const g = graded(attempts);
  const answeredToday = graded(byDay.get(today) ?? []).length;
  const answeredWeek = g.filter((a) => now - a.at < 7 * DAY).length;

  // badges
  const recent = g.filter((a) => !a.disputed && !a.quick).slice(-60);
  const brier = recent.length ? recent.reduce((s, a) => s + (CONF_PROB[a.confidence] - (a.score >= 0.7 ? 1 : 0)) ** 2, 0) / recent.length : 1;
  const best = bestRun(attempts);
  const transferOk = g.filter((a) => a.transfer && a.score >= 0.7).length;
  const written = g.filter((a) => a.mark.by !== 'auto' && !a.quick).length;
  const thinks = attempts.filter((a) => a.elaboration).length;
  const hours = sessions.filter((s) => s.attemptIds.length).map((s) => new Date(s.startedAt).getHours());
  const perfect = sessions.some((s) => {
    const as = g.filter((a) => a.sessionId === s.id);
    return as.length >= 8 && as.every((a) => a.score >= 0.99);
  });
  const missed = new Set<string>();
  let comeback = false;
  for (const a of [...g].sort((x, y) => x.at - y.at)) {
    if (a.score < 0.5) missed.add(a.itemId);
    else if (a.score >= 0.99 && missed.has(a.itemId)) comeback = true;
  }
  const earned: Record<string, boolean> = {
    first: sessions.some((s) => s.endedAt && s.attemptIds.length),
    q50: g.length >= 50,
    q250: g.length >= 250,
    q1000: g.length >= 1000,
    run5: best >= 5,
    run10: best >= 10,
    streak3: longest >= 3,
    streak7: longest >= 7,
    streak30: longest >= 30,
    transfer5: transferOk >= 5,
    written10: written >= 10,
    think10: thinks >= 10,
    calibrated: recent.length >= 30 && brier < 0.15,
    perfect,
    comeback,
    early: hours.some((h) => h >= 4 && h < 8),
    owl: hours.some((h) => h >= 23 || h < 4),
    quests: allQuestsDay,
  };

  return {
    xp,
    todayXp,
    level: levelFor(xp),
    streak,
    streakInfo,
    boostXpToday,
    studiedToday,
    answeredToday,
    answeredWeek,
    goal: { done: answeredToday, target: DAILY_GOAL },
    quests,
    badges: BADGES.map((b) => ({ ...b, earned: !!earned[b.id] })),
  };
}

export async function loadGame(): Promise<GameState> {
  const d = await db();
  const [attempts, sessions, keys] = await Promise.all([d.getAll('attempts'), d.getAll('sessions'), d.getAllKeys('kv')]);
  const restKeys = keys.map(String).filter((k) => k.startsWith(REST_PREFIX));
  const rest = (await Promise.all(restKeys.map((k) => d.get('kv', k)))) as RestChoice[];
  const targetDays = keys.map(String).filter((k) => k.startsWith(DONE_PREFIX)).map((k) => k.slice(DONE_PREFIX.length));
  return computeGame(attempts, sessions, Date.now(), rest.filter(Boolean), targetDays, essayXp(await loadTries()), ankiStatus());
}

/** kv keys holding your rest-day choices (one per change, so devices merge cleanly) */
export const REST_PREFIX = 'streak:rest:';
export async function chooseRestDay(day: number): Promise<void> {
  const at = Date.now();
  await (await db()).put('kv', { day, at } satisfies RestChoice, REST_PREFIX + at);
}

/** Messages for anything newly achieved between two game states. */
export function achievements(before: GameState, after: GameState): string[] {
  const out: string[] = [];
  if (after.level.level > before.level.level) out.push(VALLEY_SHOWN ? `Level ${after.level.level}: <b>${after.level.title}</b>. It brings a reward in your valley` : `Level ${after.level.level}: <b>${after.level.title}</b>.`);
  const bs = before.streakInfo, as = after.streakInfo;
  if (bs.repair && !as.repair && after.streak > before.streak + 1) out.push(`Streak repaired: <b>${after.streak} days</b>`);
  if (as.tier.at > bs.tier.at) out.push(`Your streak reached <b>${as.tier.name}</b>`);
  if (as.freezes > bs.freezes) out.push('You earned a streak freeze');
  if (before.boostXpToday === 0 && after.boostXpToday > 0) out.push(`Streak boost: <b>+${Math.round(as.boostToday * 100)}% XP</b> today`);
  const had = new Set(before.badges.filter((b) => b.earned).map((b) => b.id));
  for (const b of after.badges) if (b.earned && !had.has(b.id)) out.push(`Badge unlocked: <b>${b.name}</b>`);
  const qd = new Set(before.quests.filter((q) => q.done).map((q) => q.id));
  for (const q of after.quests) if (q.done && !qd.has(q.id)) out.push(`Quest done: ${q.label} <b>+${QUEST_XP} XP</b>`);
  return out;
}
