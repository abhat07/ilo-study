/**
 * Boss quiz: after you finish a lecture, its 5 hardest questions in one go. All 5 right wins a valley animal: a rare kind while there are any you don't have.
 * Miss one and the boss is back the next day with a fresh set (questions not used last time, where
 * the lecture has enough). Answers count like any other answer (schedule, mastery, XP).
 *
 * Record per lecture, synced (the saved key stays under reef: for compatibility; "Start again" clears it):
 *   reef:boss:<lectureId>  { at: first try, upd: latest try, won, used: [item ids of the latest try] }
 * (`at` never changes and `upd` grows, so sync keeps the latest try on every device: see kvWinner in sync/merge.ts.)
 */
import { retrievability } from './scheduler';
import type { Attempt, Item } from '../types';

export const BOSS_PREFIX = 'reef:boss:';
export const BOSS_SIZE = 5;
export interface BossRec { at: number; upd: number; won: boolean; used: string[] }

/** A wrong answer that counts: not disputed, not an elaboration. */
export const isMiss = (a: Attempt) => a.score < 0.7 && !a.disputed && !a.elaboration;

const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** 'ready' to fight, 'won' already, or 'wait' (lost today; back tomorrow). */
export function bossStatus(rec: BossRec | undefined, now = Date.now()): 'ready' | 'won' | 'wait' {
  if (!rec) return 'ready';
  if (rec.won) return 'won';
  return dayStart(rec.upd) === dayStart(now) ? 'wait' : 'ready';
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
