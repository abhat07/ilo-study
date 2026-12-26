/**
 * "Start again": clear all study progress but keep every upload, ILO, lecture, question and lesson.
 *
 * The reset is a timestamp stored in kv['progressResetAt'] and synced. Every device, and every merge,
 * drops answers, sessions and disputes from before it, clears lesson reading progress recorded before it,
 * and rebuilds each question's schedule from the answers that remain (none), so old answers on a device that
 * hasn't synced yet can't bring the progress back. XP, level, streak, badges and mastery are all computed
 * from answers, so they reset too. The spend log is kept (it is real money).
 */
import { db, kvGet, notifyChange } from '../db';
import type { Attempt, Item } from '../types';
import { replayCard } from '../engine/scheduler';
import { sharePointCards } from '../learn/points';

/** A question's answers, including those of repeats folded into it. */
export function historyOf(it: Pick<Item, 'id' | 'mergedFrom'>, byItem: Map<string, Attempt[]>): Attempt[] {
  return [it.id, ...(it.mergedFrom ?? [])].flatMap((id) => byItem.get(id) ?? []);
}

export const RESET_KEY = 'progressResetAt';

/** kv records that sync between devices: reef and valley rewards, rest-day choices, exam dates and module-wide ILOs, the write-ahead computer's last report, core-concept picks, lecture predictions, simple lesson lines, notepad notes, daily MCQ papers, lecture essays */
export const isSyncedGameKey = (k: string) => k.startsWith('reef:') || k.startsWith('valley:') || k.startsWith('streak:') || k.startsWith('plan:') || k.startsWith('target:') || k.startsWith('writer:') || k.startsWith('core:') || k.startsWith('predict:') || k.startsWith('simple:') || k.startsWith('brief:') || k.startsWith('paper') || k.startsWith('notes:') || k.startsWith('mcq:') || k.startsWith('essay:');
/** kv records that come from answering, so "Start again" removes the ones from before it */
export const isProgressKey = (k: string) => k.startsWith('reef:') || k.startsWith('valley:') || k.startsWith('target:') || k.startsWith('mcq:') || k.startsWith('essay:try:');

export async function progressResetAt(): Promise<number> {
  return kvGet<number>(RESET_KEY, 0);
}

/** Apply a reset at time `at` to this device's data. Safe to run repeatedly. Returns how many answers were removed. */
export async function enforceReset(at: number): Promise<number> {
  if (!at) return 0;
  const d = await db();
  const tx = d.transaction(['attempts', 'sessions', 'disputes', 'items', 'sections', 'kv'], 'readwrite');
  let removed = 0, changed = 0;
  const kept = new Map<string, Attempt[]>();
  for (const a of await tx.objectStore('attempts').getAll()) {
    if (a.at < at) {
      await tx.objectStore('attempts').delete(a.id);
      removed++;
    } else if (!a.elaboration) {
      kept.set(a.itemId, [...(kept.get(a.itemId) ?? []), a]);
    }
  }
  for (const s of await tx.objectStore('sessions').getAll()) if (s.startedAt < at) { await tx.objectStore('sessions').delete(s.id); changed++; }
  for (const x of await tx.objectStore('disputes').getAll()) if (x.at < at) { await tx.objectStore('disputes').delete(x.id); changed++; }
  const all = await tx.objectStore('items').getAll();
  const replayed = all.map((it) => {
    const hist = historyOf(it, kept).sort((p, q) => p.at - q.at);
    return it.seenCount !== hist.length ? { ...it, seenCount: hist.length, card: replayCard(hist, it.createdAt, !!it.core) } : it;
  });
  // questions on one point keep one schedule
  for (const [k, it] of sharePointCards(replayed, kept).entries()) if (it !== all[k]) { await tx.objectStore('items').put(it); changed++; }
  for (const s of await tx.objectStore('sections').getAll()) {
    if ((s.seenAt || s.readTo) && s.updatedAt < at) {
      const { seenAt, readTo, ...rest } = s;
      void seenAt;
      void readTo;
      await tx.objectStore('sections').put(rest);
      changed++;
    }
  }
  // reef, valley and target records from before the reset
  for (const k of await tx.objectStore('kv').getAllKeys()) {
    if (!isProgressKey(String(k))) continue;
    const v = (await tx.objectStore('kv').get(k)) as { at?: number } | undefined;
    if (Number(v?.at ?? 0) < at) { await tx.objectStore('kv').delete(k); changed++; }
  }
  const cur = ((await tx.objectStore('kv').get(RESET_KEY)) as number | undefined) ?? 0;
  if (at > cur) await tx.objectStore('kv').put(at, RESET_KEY);
  await tx.done;
  if (removed || changed) notifyChange();
  return removed;
}

/** The "Start again" button: reset now on this device; the next sync carries it to the others. */
export async function resetProgress(): Promise<number> {
  return enforceReset(Date.now());
}
