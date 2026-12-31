/**
 * Lecture essays: each finished lecture offers one mini essay (10-15 minutes, 2-3 weighted parts), written ahead by the
 * Mac (learn/essays.ts). The class it earns sets the reward. Below a 2:2 it joins the retries: one a day across every
 * module, picked at random, the same one until you do it, with a fresh question on the same ideas.
 * Only the first try and the daily retry can earn anything; any other go is practice.
 *
 * Synced records:
 *   essay:q:<lectureId>:<n>     EssayQ    the nth question (0 = first try); written by the Mac
 *   essay:try:<lectureId>:<at>  EssayTry  one marked try; `upd` grows when a dispute re-marks it ("Start again" clears these)
 */
import { db } from '../db';
import type { Attempt, Lecture, MarkPoint, QData } from '../types';

export const Q_PREFIX = 'essay:q:';
export const TRY_PREFIX = 'essay:try:';

/** One part: the ideas its mark scheme looks for, and what lifts it to a first. */
export interface EssayPart { ask: string; weight: number; points: string[]; first: string; model: string }
export interface EssayQ { at: number; upd: number; lectureId: string; moduleId: string; n: number; title: string; concepts: string[]; intro: string; data?: QData; parts: EssayPart[] }
export interface PartMark { pct: number; points: MarkPoint[]; /** a serious misunderstanding, corrected: it costs the part MAJOR_ERROR and caps it at ERROR_CAP */ error?: string; /** every point made but not yet a first */ firstGap?: string; /** marks before 30 Dec 2026 */ comment?: string }
/** `feedback` is the tutor's review; `gaps` is only on marks before 30 Dec 2026; `reply` answers a dispute. */
export interface EssayMark { pct: number; parts: PartMark[]; feedback: string; gaps?: string[]; reply?: string }
export interface EssayTry {
  at: number; upd: number; lectureId: string; moduleId: string; n: number; answers: string[]; mark: EssayMark;
  /** the best mark this try has had: a dispute can raise its reward, never lower it */
  best: number;
  /** a first try or the daily retry; false = practice, which earns nothing and changes nothing */
  counts: boolean;
}

export type EssayClass = 'fail' | 'third' | '2:2' | '2:1' | 'first' | 'high first';
export const classOf = (pct: number): EssayClass => (pct >= 80 ? 'high first' : pct >= 70 ? 'first' : pct >= 60 ? '2:1' : pct >= 50 ? '2:2' : pct >= 40 ? 'third' : 'fail');
/** Department criteria: a third of the expected material is a Third, half a 2:2, two-thirds a 2:1. A first needs quality as well. */
const BANDS = [[0, 0], [1 / 4, 30], [1 / 3, 42], [1 / 2, 52], [2 / 3, 62], [1, 68]];
/** The percentage for the share (0-1) of the points a question asks for. */
export function coveragePct(share: number): number {
  const i = Math.max(1, BANDS.findIndex(([s]) => share <= s + 1e-9)), [s0, p0] = BANDS[i - 1], [s1, p1] = BANDS[i];
  return Math.round(p0 + (share - s0) / (s1 - s0) * (p1 - p0));
}
/** What a part "marred by major errors" (department criteria) loses: half a class. A whole class made a half mark swing it by 10%. */
export const MAJOR_ERROR = 5;
/** The best a part with a major error can get: a 2:1 "lacks significant errors of understanding" (department criteria). */
export const ERROR_CAP = 58;
export const partPct = (share: number, error?: string) => error ? Math.min(ERROR_CAP, Math.max(0, coveragePct(share) - MAJOR_ERROR)) : coveragePct(share);
export const CLASS_NAME: Record<EssayClass, string> = { fail: 'Fail', third: 'Third', '2:2': '2:2', '2:1': '2:1', first: 'First', 'high first': 'High first' };
export const ESSAY_XP: Record<EssayClass, number> = { fail: 20, third: 50, '2:2': 100, '2:1': 100, first: 150, 'high first': 200 };
/** Below this the essay comes back. */
export const ESSAY_PASS = 50;

/** The essay's mark: each part's percentage by its weight. */
export const weighted = (parts: { weight: number }[], marks: { pct: number }[]) =>
  Math.round(parts.reduce((s, p, i) => s + p.weight * (marks[i]?.pct ?? 0), 0) / Math.max(1, parts.reduce((s, p) => s + p.weight, 0)));

/** A wrong answer that counts: not disputed, not an elaboration. */
export const isMiss = (a: Attempt) => a.score < 0.7 && !a.disputed && !a.elaboration;

const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/** Where a lecture's essay stands, from the tries that count. `tries` is also the number of the next question. */
export interface EssayRec { at: number; upd: number; best: number; tries: number }
export function essayRecs(tries: EssayTry[]): Map<string, EssayRec> {
  const out = new Map<string, EssayRec>();
  for (const t of tries) {
    if (!t.counts) continue;
    const r = out.get(t.lectureId);
    out.set(t.lectureId, { at: Math.min(r?.at ?? t.at, t.at), upd: Math.max(r?.upd ?? t.at, t.at), best: Math.max(r?.best ?? 0, t.best), tries: (r?.tries ?? 0) + 1 });
  }
  return out;
}

/** 'ready' to write (never tried, or today's retry), 'done' (2:2 or better), or 'wait' (below, and not today's retry). */
export function essayStatus(rec: EssayRec | undefined, retry: boolean): 'ready' | 'done' | 'wait' {
  if (!rec) return 'ready';
  if (rec.best >= ESSAY_PASS) return 'done';
  return retry ? 'ready' : 'wait';
}

/**
 * The lecture whose essay you can try again today, if any. Worked out from the records, so every device picks the same one.
 * Essays missed since the last retry wait for the next pick, so they can't push it out. `written`: question keys that exist
 * (an essay whose next question isn't written yet can't be picked).
 */
export function pickRetry(recs: Map<string, EssayRec>, written: Set<string>, lectures: Pick<Lecture, 'id'>[], now = Date.now()): string | undefined {
  const today = dayStart(now);
  const last = Math.max(0, ...[...recs.values()].filter((r) => r.tries > 1).map((r) => r.upd));
  if (last >= today) return undefined;
  const exists = new Set(lectures.map((l) => l.id));
  const lost = [...recs].filter(([id, r]) => r.best < ESSAY_PASS && r.upd < today && exists.has(id) && written.has(`${Q_PREFIX}${id}:${r.tries}`));
  const since = Math.max(last, Math.min(...lost.map(([, r]) => dayStart(r.upd) + 86_400_000 - 1))); // none left from before it: any from the earliest day
  return lost.filter(([, r]) => r.upd <= since).map(([id]) => id).sort((a, b) => hash(`${last}:${a}`) - hash(`${last}:${b}`) || (a < b ? -1 : 1))[0];
}

/** XP by try: a better retry earns only the difference. Practice is listed with 0, so that it still counts as studying that day. */
export function essayXp(tries: EssayTry[]): { at: number; xp: number }[] {
  const paid = new Map<string, number>();
  return [...tries].sort((a, b) => a.at - b.at).map((t) => {
    if (!t.counts) return { at: t.at, xp: 0 };
    const had = paid.get(t.lectureId) ?? 0, now = Math.max(had, ESSAY_XP[classOf(t.best)]);
    paid.set(t.lectureId, now);
    return { at: t.at, xp: now - had };
  });
}

const range = (prefix: string) => IDBKeyRange.bound(prefix, prefix + '\uffff');
export const loadTries = async (lectureId?: string): Promise<EssayTry[]> =>
  ((await (await db()).getAll('kv', range(TRY_PREFIX + (lectureId ? `${lectureId}:` : '')))) as EssayTry[]).sort((a, b) => a.at - b.at);
export const loadQuestion = async (lectureId: string, n: number): Promise<EssayQ | undefined> => (await (await db()).get('kv', `${Q_PREFIX}${lectureId}:${n}`)) as EssayQ | undefined;

export interface EssayState { recs: Map<string, EssayRec>; written: Set<string>; retry?: string }
/** Every lecture's essay and today's retry, read from the database. */
export async function loadEssays(now = Date.now()): Promise<EssayState> {
  const d = await db();
  const [tries, keys, lectures] = await Promise.all([loadTries(), d.getAllKeys('kv', range(Q_PREFIX)), d.getAll('lectures')]);
  const recs = essayRecs(tries), written = new Set(keys.map(String));
  return { recs, written, retry: pickRetry(recs, written, lectures, now) };
}
