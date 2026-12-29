/** Gather what the planner needs from your data (see plan.ts). */
import { byModule } from '../db';
import { estimateMastery } from '../engine/mastery';
import { lectureOverview, type LectureRow } from '../learn/overview';
import { reviewable } from '../learn/points';
import { sortedModules } from '../db';
import { computePlan, type Plan, type PlanLecture, type PlanModuleIn } from './plan';
import { ESTIMATED_LECTURES, examDate, learnByDate, uploadsComplete } from './store';
import { reviewCounts } from './target';

/** Minutes assumed for a lecture not uploaded yet: the average of yours so far, else 40. */
export const DEFAULT_LECTURE_MIN = 40;

/**
 * The module's lectures for planning: the uploaded ones, plus (until you tick "all lectures uploaded")
 * placeholders up to ESTIMATED_LECTURES so the pace is right before everything is in.
 */
export async function plannedLectures(moduleId: string, rows?: LectureRow[]): Promise<{ lectures: PlanLecture[]; complete: boolean; estimated: number }> {
  rows ??= await lectureOverview(moduleId);
  const known = rows.filter((r) => r.lecture.iloIds.length);
  const lectures: PlanLecture[] = known.map((r) => ({
    id: r.lecture.id, number: r.lecture.number, title: r.lecture.title, left: r.mins.left, done: r.st.done, total: r.mins.total, frac: r.st.frac,
  }));
  const complete = await uploadsComplete(moduleId);
  if (!complete) {
    const avg = known.length ? known.reduce((s, r) => s + r.mins.total, 0) / known.length : DEFAULT_LECTURE_MIN;
    const have = new Set(known.map((r) => r.lecture.number));
    for (let n = 1; lectures.length < ESTIMATED_LECTURES && n <= 99; n++) {
      if (have.has(n)) continue;
      lectures.push({ id: `est-${n}`, number: n, title: 'not uploaded yet', left: Math.round(avg), done: false, total: Math.round(avg), frac: 0, placeholder: true });
    }
  }
  return { lectures, complete, estimated: lectures.length };
}

export async function loadPlan(now = Date.now()): Promise<Plan> {
  const mods: PlanModuleIn[] = [];
  const ok = await reviewable();
  for (const m of await sortedModules()) {
    const [rows, ilos, items, attempts] = await Promise.all([
      lectureOverview(m.id), byModule('ilos', m.id), byModule('items', m.id), byModule('attempts', m.id),
    ]);
    const im = new Map(items.map((i) => [i.id, i]));
    const { dueNow, dueMinutes } = reviewCounts(items.filter(ok), attempts, now, m.id); // the same count as Home
    const taught = new Set(attempts.flatMap((a) => a.iloIds));
    mods.push({
      id: m.id,
      short: m.short,
      exam: await examDate(m.id),
      lectures: (await plannedLectures(m.id, rows)).lectures,
      due: dueNow, dueMinutes,
      weak: ilos.filter((i) => taught.has(i.id)).map((i) => ({
        id: i.id, text: i.text, mastery: estimateMastery(attempts.filter((a) => a.iloIds.includes(i.id)), im).value,
      })),
    });
  }
  return computePlan(mods, now, await learnByDate());
}
