import { nextRewards } from './next';
import type { ValleyState } from './state';

export interface Milestone { key: string; what: string; animal?: string; left: number; progress: number; answers: number }
export interface Seen { xp: number; level: number; at: Record<string, number> }

const answers = (left: number, perAnswer: number) => Math.max(1, Math.ceil(left / Math.max(1, perAnswer)));

export function milestones(v: ValleyState): Milestone[] {
  const out: Milestone[] = [];
  const animal = nextRewards(v, []).find((r) => r.key.startsWith('valley:got:xp:'));
  if (animal) out.push({ key: animal.key, what: animal.what, animal: animal.animal, left: v.toNext!, progress: animal.progress ?? 0, answers: answers(v.toNext!, v.toward.perAnswer) });
  const left = v.game.level.next - v.game.xp;
  out.push({ key: `level:${v.game.level.level + 1}`, what: `level ${v.game.level.level + 1}`, left, progress: v.game.level.progress, answers: answers(left, v.toward.perAnswer) });
  return out.sort((a, b) => a.left - b.left);
}

export function seenOf(v: ValleyState): Seen {
  return { xp: v.toward.xp, level: v.game.level.level, at: Object.fromEntries(milestones(v).map((m) => [m.key, m.progress])) };
}

export function earnedSince(s: Seen, v: ValleyState): string[] {
  const arrivals = v.recent.filter((r) => r.key.startsWith('valley:got:xp:') && (() => {
    const k = Number(r.key.slice('valley:got:xp:'.length));
    return s.xp <= k && k < v.toward.xp;
  })());
  const names = arrivals.map((r) => r.name || 'A new animal');
  if (v.toward.xp > s.xp && !names.length) names.push('A new animal');
  if (v.game.level.level > s.level) for (let n = s.level + 1; n <= v.game.level.level; n++) names.push(`Level ${n}`);
  return names;
}

export function nudgeFor(v: ValleyState, o: { asked: boolean; answered: number; left?: number }): Milestone | undefined {
  const m = milestones(v)[0];
  return !o.asked && o.answered > 0 && m && m.answers <= 3 && (o.left === undefined || o.left >= m.answers) ? m : undefined;
}
