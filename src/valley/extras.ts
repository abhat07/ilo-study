/**
 * Three valley extras, all worked out from your answers (nothing extra is stored or synced):
 *  - weather: missed days bring cloud, then rain, then ash; catching up clears it
 *  - night answers: answers given between sunset and sunrise in London, which bring animals
 *  - field notes: every 10 lesson sections you finish leave a note remembering them
 */
import { dueKeys } from '../learn/points';
import { lessonSections, sectionState, type Latest } from '../learn/progress';
import type { Attempt, Item, LearnSection } from '../types';
import { isNightAt } from './sun';

/** `missed`: days in a row without an answer, 0 once you have studied today. */
export interface Weather { level: 0 | 1 | 2 | 3; due: number; missed: number }
export const WEATHER = ['Clear skies', 'Cloud', 'Rain', 'Volcanic ash'] as const;

/** Overdue reviews (questions you've seen whose review date has passed) or missed days, whichever is worse: 0 clear … 3 ash. */
export function weatherFrom(items: Item[], missed = 0, now = new Date()): Weather {
  const due = dueKeys(items, now).size;
  return { due, missed, level: Math.max(due > 60 ? 3 : due > 30 ? 2 : due > 10 ? 1 : 0, Math.min(3, missed)) as Weather['level'] };
}

/** Answers you gave at night. */
export const nightAnswers = (attempts: Attempt[]) => attempts.filter((a) => !a.elaboration && isNightAt(a.at)).length;

export const SECTIONS_PER_NOTE = 10;
export interface FieldNote { n: number; at: number; memory: string }

/**
 * Finished sections in the order you finished them (when their last question was first answered right);
 * every 10th leaves a note remembering those 10.
 */
export function fieldNotes(sections: LearnSection[], items: Map<string, Item>, attempts: Attempt[], latest: Latest): FieldNote[] {
  const byItem = new Map<string, Attempt[]>();
  for (const a of attempts) if (!a.elaboration) byItem.set(a.itemId, [...(byItem.get(a.itemId) ?? []), a]);
  const lessons = lessonSections(sections, items);
  const done = sections
    .filter((s, k) => s.itemIds.length && sectionState(lessons[k], items, latest).done)
    .map((s) => {
      const mine = s.itemIds.flatMap((id) => byItem.get(id) ?? []);
      return { s, mine, at: Math.max(0, ...mine.map((a) => a.at)) };
    })
    .sort((a, b) => a.at - b.at || a.s.id.localeCompare(b.s.id));
  const out: FieldNote[] = [];
  for (let k = SECTIONS_PER_NOTE; k <= done.length; k += SECTIONS_PER_NOTE) {
    const group = done.slice(k - SECTIONS_PER_NOTE, k);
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
      at,
      memory: `From ${since}: ${titles.slice(0, 3).join(', ')}${titles.length > 3 ? ` and ${titles.length - 3} more` : ''}. ${answers.length} answers, ${answers.length ? Math.round((right / answers.length) * 100) : 0}% right.${hardest ? ` Hardest: ${hardest}.` : ''}`,
    });
  }
  return out;
}
