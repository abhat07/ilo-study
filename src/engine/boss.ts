/**
 * Boss quiz: after you finish a lecture, its 5 hardest questions in one go. All 5 right wins a valley animal: a rare kind while there are any you don't have.
 * Miss one and the boss joins the rematches: one a day across every module, picked at random, the same one until you fight it.
 * A rematch asks a fresh set (questions not used last time, where the lecture has enough). Answers count like any other answer (schedule, mastery, XP).
 *
 * Record per lecture, synced (the saved key stays under reef: for compatibility; "Start again" clears it):
 *   reef:boss:<lectureId>  { at: first try, upd: latest try, won, used: [item ids of the latest try] }
 * (`at` never changes and `upd` grows, so sync keeps the latest try on every device: see kvWinner in sync/merge.ts.)
 */
import { db } from '../db';
import { retrievability } from './scheduler';
import type { Attempt, Item, Lecture } from '../types';

export const BOSS_PREFIX = 'reef:boss:';
export const BOSS_SIZE = 5;
export interface BossRec { at: number; upd: number; won: boolean; used: string[] }

/** A wrong answer that counts: not disputed, not an elaboration. */
export const isMiss = (a: Attempt) => a.score < 0.7 && !a.disputed && !a.elaboration;

const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** 'ready' to fight (never tried, or today's rematch), 'won' already, or 'wait' (lost, and not today's rematch). */
export function bossStatus(rec: BossRec | undefined, rematch: boolean): 'ready' | 'won' | 'wait' {
  if (!rec) return 'ready';
  if (rec.won) return 'won';
  return rematch ? 'ready' : 'wait';
}

export const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/**
 * The lecture whose boss you can fight again today, if any. Worked out from the records, so every device picks the same one.
 * It changes only when a rematch is fought: bosses lost since the last rematch wait for the next pick, so they can't push it out.
 */
export function pickRematch(bosses: Map<string, BossRec>, items: Item[], lectures: Lecture[], now = Date.now()): string | undefined {
  const today = dayStart(now);
  const last = Math.max(0, ...[...bosses.values()].filter((r) => dayStart(r.upd) > dayStart(r.at)).map((r) => r.upd)); // a first try has both times on one day
  if (last >= today) return undefined;
  const exists = new Set(lectures.map((l) => l.id)), met = new Map<string, number>();
  for (const i of items) if (i.lectureId && i.status === 'active' && i.seenCount > 0) met.set(i.lectureId, (met.get(i.lectureId) ?? 0) + 1);
  const lost = [...bosses].filter(([id, r]) => !r.won && r.upd < today && exists.has(id) && (met.get(id) ?? 0) >= BOSS_SIZE);
  const since = Math.max(last, Math.min(...lost.map(([, r]) => dayStart(r.upd) + 86_400_000 - 1))); // none left from before it: the earliest day's losses
  return lost.filter(([, r]) => r.upd <= since).map(([id]) => id).sort((a, b) => hash(`${last}:${a}`) - hash(`${last}:${b}`) || (a < b ? -1 : 1))[0];
}

/** pickRematch, read from the database. */
export async function loadRematch(): Promise<string | undefined> {
  const d = await db(), range = IDBKeyRange.bound(BOSS_PREFIX, BOSS_PREFIX + '\uffff');
  const [keys, recs, items, lectures] = await Promise.all([d.getAllKeys('kv', range), d.getAll('kv', range), d.getAll('items'), d.getAll('lectures')]);
  return pickRematch(new Map(keys.map((k, i) => [String(k).slice(BOSS_PREFIX.length), recs[i] as BossRec])), items, lectures);
}

/**
 * The hardest questions you've met in this lecture: most missed, then most forgotten, written and ordering
 * questions slightly ahead of quick ones. Questions used in the last try are left out when there are enough others.
 */
export function pickBoss(lectureItems: Item[], attempts: Attempt[], lastUsed: string[] = [], now = new Date()): Item[] {
  const misses = new Map<string, number>();
  for (const a of attempts) if (isMiss(a)) misses.set(a.itemId, (misses.get(a.itemId) ?? 0) + 1);
  const pool = lectureItems.filter((i) => i.status === 'active' && i.seenCount > 0);
  const score = (i: Item) => (misses.get(i.id) ?? 0) * 2 + (1 - retrievability(i.card, now)) + (i.type === 'short' || i.type === 'order' || i.type === 'number' || i.type === 'multi' || i.data ? 0.5 : 0) + (i.kind === 'link' ? 0.3 : 0);
  const ranked = pool.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
  const used = new Set(lastUsed);
  const fresh = ranked.filter((i) => !used.has(i.id));
  return (fresh.length >= BOSS_SIZE ? fresh : [...fresh, ...ranked.filter((i) => used.has(i.id))]).slice(0, BOSS_SIZE);
}
