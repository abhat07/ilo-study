/**
 * Three reef extras, all worked out from your answers (nothing extra is stored or synced):
 *  - weather: the more reviews are overdue, the murkier and stormier the water; clearing them clears it
 *  - night dives: answers given between sunset and sunrise bring glowing night creatures (shown only at night)
 *  - souvenirs: every 10 lesson sections you finish leave an object on the seabed, with a memory of them
 */
import { isDue } from '../engine/scheduler';
import { sectionState, type Latest } from '../learn/progress';
import type { Attempt, Item, LearnSection } from '../types';
import { isNightAt } from './sun';

export interface Weather { level: 0 | 1 | 2 | 3; due: number }
export const WEATHER = ['Clear water', 'A bit murky', 'Rain on the surface', 'A storm'] as const;

/** Overdue reviews (questions you've seen whose review date has passed) → 0 clear … 3 storm. */
export function weatherFrom(items: Item[], now = new Date()): Weather {
  const due = items.filter((i) => i.status === 'active' && i.seenCount > 0 && isDue(i.card, now)).length;
  return { due, level: due > 60 ? 3 : due > 30 ? 2 : due > 10 ? 1 : 0 };
}

/** Answers you gave at night (counts towards the night creatures). */
export const nightAnswers = (attempts: Attempt[]) => attempts.filter((a) => !a.elaboration && isNightAt(a.at)).length;

export const SOUVENIR_KINDS = ['bottle', 'anchor', 'amphora', 'chest', 'compass', 'helmet', 'bell', 'wheel'] as const;
export type SouvenirKind = (typeof SOUVENIR_KINDS)[number];
export const SECTIONS_PER_SOUVENIR = 10;

export interface Souvenir { n: number; kind: SouvenirKind; at: number; memory: string }

/**
 * Finished sections in the order you finished them (when their last question was first answered right);
 * every 10th leaves a souvenir remembering those 10.
 */
export function souvenirs(sections: LearnSection[], items: Map<string, Item>, attempts: Attempt[], latest: Latest): Souvenir[] {
  const byItem = new Map<string, Attempt[]>();
  for (const a of attempts) if (!a.elaboration) byItem.set(a.itemId, [...(byItem.get(a.itemId) ?? []), a]);
  const done = sections
    .filter((s) => s.itemIds.length && sectionState(s, items, latest).done)
    .map((s) => {
      const mine = s.itemIds.flatMap((id) => byItem.get(id) ?? []);
      return { s, mine, at: Math.max(0, ...mine.map((a) => a.at)) };
    })
    .sort((a, b) => a.at - b.at || a.s.id.localeCompare(b.s.id));
  const out: Souvenir[] = [];
  for (let k = SECTIONS_PER_SOUVENIR; k <= done.length; k += SECTIONS_PER_SOUVENIR) {
    const group = done.slice(k - SECTIONS_PER_SOUVENIR, k);
    const answers = group.flatMap((g) => g.mine);
    const right = answers.filter((a) => a.score >= 0.7).length;
    // the step you missed most in these sections
    let hardest = '', worst = 0;
    for (const g of group) g.s.points.forEach((p, i) => {
      const misses = g.s.itemIds.filter((id) => items.get(id)?.pointIndex === i).reduce((n, id) => n + (byItem.get(id) ?? []).filter((a) => a.score < 0.7).length, 0);
      if (misses > worst) { worst = misses; hardest = p.label || p.text.slice(0, 40); }
    });
    const at = group[group.length - 1].at;
    const since = new Date(group[0].at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const titles = group.map((g) => g.s.title);
    out.push({
      n: out.length + 1,
      kind: SOUVENIR_KINDS[out.length % SOUVENIR_KINDS.length],
      at,
      memory: `From ${since}: ${titles.slice(0, 3).join(', ')}${titles.length > 3 ? ` and ${titles.length - 3} more` : ''}. ${answers.length} answers, ${answers.length ? Math.round((right / answers.length) * 100) : 0}% right.${hardest ? ` Hardest: ${hardest}.` : ''}`,
    });
  }
  return out;
}
