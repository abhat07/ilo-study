/**
 * Quick: endless questions the app marks itself, across every module (AI only checks a typed word it can't match). No XP; every QUICK_STEP right answers bring a valley animal.
 * What an answer does to the review schedule is in quickHolds (session.ts).
 */
import type { Attempt, Item } from '../types';
import { hasWritten, pointCards, pointOf } from '../learn/points';
import { endOfToday, isDue } from './scheduler';
import { dayKey } from './streak';

/** Right answers that bring one animal, and the suggested number a day. */
export const QUICK_STEP = 50;
/** How many questions pass before one you missed is asked again, and before a point comes round again. */
const GAP = 6;

/** Counts towards the 50: only an answer Quick called Right, not a partly right one. */
export const quickRight = (a: Attempt): boolean => !!a.quick && a.score >= 0.99;
/** Right answers, each question once a day. */
export const quickCount = (attempts: Attempt[]): number => new Set(attempts.filter(quickRight).map((a) => `${dayKey(a.at)}|${a.itemId}`)).size;

/**
 * The next question: due points Quick can clear, then misses, then ones you haven't seen, then repeats, longest ago first.
 * One already asked today waits until everything else has been, except a miss, which gets one more go.
 * `items` is everything review may ask (`reviewable`), written questions included; `served` is this run's question ids.
 */
export function pickQuick(items: Item[], attempts: Attempt[], served: string[], now = Date.now()): Item | null {
  const day = new Date(now).setHours(0, 0, 0, 0);
  const active = items.filter((i) => i.status === 'active');
  const members = new Map<string, Item[]>();
  for (const i of active) members.set(pointOf(i), [...(members.get(pointOf(i)) ?? []), i]);
  const cards = pointCards(items), last = new Map<string, Attempt>(), today = new Map<string, number>();
  for (const a of attempts) {
    if (a.elaboration) continue;
    if ((last.get(a.itemId)?.at ?? 0) < a.at) last.set(a.itemId, a);
    if (a.at >= day) today.set(a.itemId, (today.get(a.itemId) ?? 0) + 1);
  }
  const byId = new Map(items.map((i) => [i.id, i]));
  const recent = new Set(served.slice(-GAP).map((id) => (byId.get(id) ? pointOf(byId.get(id)!) : id)));
  const lastModule = byId.get(served.at(-1) ?? '')?.moduleId;
  const tier = (i: Item) => {
    const p = pointOf(i), group = members.get(p)!, asked = today.get(i.id) ?? 0, a = last.get(i.id);
    const missed = !!a && !a.disputed && a.score < 0.5;
    if (missed && asked === 1) return 1;
    if (asked) return 4;
    if (group.some((m) => m.seenCount > 0) && !hasWritten(group) && isDue(cards.get(p)!, endOfToday(new Date(now)))) return 0;
    return missed ? 1 : i.seenCount === 0 ? 2 : 3;
  };
  const rank = active.filter((i) => i.type !== 'short').map((i) => ({
    i, recent: recent.has(pointOf(i)), tier: tier(i), same: i.moduleId === lastModule, at: last.get(i.id)?.at ?? 0, mix: hash(i.id + served.length),
  }));
  rank.sort((a, b) => Number(a.recent) - Number(b.recent) || a.tier - b.tier || Number(a.same) - Number(b.same) || a.at - b.at || a.mix - b.mix);
  return rank.find((r) => r.i.id !== served.at(-1))?.i ?? rank[0]?.i ?? null;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
