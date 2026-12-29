/**
 * Exam countdown planner. A rolling plan, worked out afresh every time from what's actually left, so a
 * missed day simply spreads over the days remaining (there is nothing to "fall behind" on).
 *
 *  - Each module's unfinished lectures (in lecture order) are spread evenly over the days before its
 *    review phase: the last few days before the exam are kept for weak spots, recap and mock questions.
 *  - Modules are planned together, so two exams two days apart share the same evenings: the first exam's module gets
 *    more of each day's lessons, then a growing part of the revision (deadline.ts).
 *  - Today's list = today's share of lectures + any recap due + the weakest taught ILOs.
 */
import { dayKey } from '../engine/streak';
import { daysBetween, firstExam, learnUntil as learnUntilFor, midnight, parseDay, reviewDaysFor, revisionDay, reviseShare, splitLessons } from './deadline';

const DAY = 86_400_000;

export interface PlanLecture {
  id: string;
  number: number;
  title: string;
  /** minutes still needed to finish the lesson */
  left: number;
  done: boolean;
  /** total minutes for the whole lecture, and how far through it you are (0..1) */
  total?: number;
  frac?: number;
  /** a lecture not uploaded yet (assumed until uploading is marked complete) */
  placeholder?: boolean;
}

export interface PlanModuleIn {
  id: string;
  short: string;
  exam: string; // YYYY-MM-DD or ''
  lectures: PlanLecture[];
  due: number; // reviews due today
  dueMinutes?: number; // the time they take at your own speed
  /** taught ILOs and their mastery (0..1) */
  weak: { id: string; text: string; mastery: number }[];
}

export interface DayTask {
  moduleId: string;
  short: string;
  kind: 'learn' | 'review' | 'exam';
  /** the questions due today (other review tasks are mixed practice) */
  due?: boolean;
  lectureId?: string;
  placeholder?: boolean;
  label: string;
  minutes: number;
}

export interface PlanDay {
  key: string;
  date: number;
  tasks: DayTask[];
  minutes: number;
}

export interface ModulePlan {
  id: string;
  short: string;
  exam: string;
  examAt: number;
  daysLeft: number; // whole days before the exam day (today counts)
  reviewDays: number;
  learnLeft: number; // minutes of lessons still to do
  perDay: number; // lesson minutes today
  /** the module (short name) whose lessons get more of the day until they're done */
  after?: string;
  lecturesDone: number;
  lecturesTotal: number;
  phase: 'learn' | 'review' | 'past' | 'none';
  /** the day the last lesson is planned (0 if none left) */
  learnEnds: number;
}

export interface Plan {
  modules: ModulePlan[];
  days: PlanDay[];
  today: DayTask[];
  /** minutes a day needed across modules for lessons (before review phases) */
  perDay: number;
  weak: (PlanModuleIn['weak'][number] & { moduleId: string; short: string })[];
}

/** A study day is at least this long, so a light load is done in proper sittings, not 2-minute slices. */
export const MIN_SESSION = 25;

/** Minutes of revision a day once lessons are done, shared between the modules. */
export const REVISION_MIN = 80;

export { reviewDaysFor };

/**
 * @param learnBy finish every lesson by this date (the daily target's deadline); the days after it, up to the
 *   review days, are for review and essay practice.
 */
export function computePlan(mods: PlanModuleIn[], now = Date.now(), learnBy?: number): Plan {
  const today = midnight(now);
  const modules: ModulePlan[] = [];
  const queues = new Map<string, { lec: PlanLecture; left: number }[]>();
  const learnUntilOf = new Map<string, number>();
  for (const m of mods) {
    const todo = m.lectures.filter((l) => !l.done).sort((a, b) => (a.number || 999) - (b.number || 999));
    const learnLeft = todo.reduce((s, l) => s + l.left, 0);
    const base = { id: m.id, short: m.short, exam: m.exam, learnLeft, lecturesDone: m.lectures.filter((l) => l.done).length, lecturesTotal: m.lectures.length };
    if (!m.exam) { modules.push({ ...base, examAt: 0, daysLeft: 0, reviewDays: 0, perDay: 0, phase: 'none', learnEnds: 0 }); continue; }
    const examAt = parseDay(m.exam);
    const daysLeft = daysBetween(today, examAt);
    if (daysLeft <= 0) { modules.push({ ...base, examAt, daysLeft, reviewDays: 0, perDay: 0, phase: 'past', learnEnds: 0 }); continue; }
    const reviewDays = daysLeft > 1 ? reviewDaysFor(daysLeft) : 0;
    const learnUntil = learnUntilFor(m.exam, learnBy, now);
    learnUntilOf.set(m.id, learnUntil);
    modules.push({ ...base, examAt, daysLeft, reviewDays, perDay: 0, phase: daysLeft <= reviewDays ? 'review' : 'learn', learnEnds: 0 });
    queues.set(m.id, todo.map((lec) => ({ lec, left: lec.left })));
  }

  // day by day until the last exam
  const last = Math.max(0, ...modules.filter((m) => m.examAt).map((m) => m.examAt));
  const days: PlanDay[] = [];
  for (let t = today; t <= last; t += DAY) {
    const tasks: DayTask[] = [];
    // an even share of what's left over the learning days left (catching up if the review phase has begun), then split
    const first = firstExam(modules, t);
    const even = modules.filter((m) => m.examAt > t && queues.get(m.id)?.length).map((m) => {
      const left = queues.get(m.id)!.reduce((s, x) => s + x.left, 0);
      return { id: m.id, left, rate: left / Math.max(1, daysBetween(t, learnUntilOf.get(m.id)!)) };
    });
    const lessons = splitLessons(even, first);
    const revising = modules.filter((m) => m.examAt > t);
    const share = (m: ModulePlan) => {
      if (!first) return 1 / revising.length;
      const s = reviseShare(modules.find((x) => x.id === first)!.exam, learnBy, t);
      return m.id === first ? s : (1 - s) / (revising.length - 1);
    };
    const revision = (m: ModulePlan) => Math.max(5, Math.round((REVISION_MIN * share(m)) / 5) * 5);
    for (const m of modules) {
      if (!m.examAt || t > m.examAt) continue;
      if (t === midnight(m.examAt)) { tasks.push({ moduleId: m.id, short: m.short, kind: 'exam', label: `${m.short} exam`, minutes: 0 }); continue; }
      const daysToExam = daysBetween(t, m.examAt);
      const q = queues.get(m.id) ?? [];
      const learnUntil = learnUntilOf.get(m.id) ?? m.examAt;
      const toDeadline = daysBetween(t, learnUntil);
      const learning = toDeadline > 0 || (q.length > 0 && daysToExam > 0);
      if (learning && q.length) {
        const rest = q.reduce((s, x) => s + x.left, 0);
        let budget = Math.max(Math.ceil(lessons[m.id]), Math.min(MIN_SESSION, Math.ceil(rest)));
        if (t === today) {
          m.perDay = budget;
          const lead = first && first !== m.id && even.some((x) => x.id === first) && modules.find((x) => x.id === first);
          if (lead) m.after = lead.short;
        }
        m.learnEnds = t;
        while (budget > 0 && q.length) {
          const head = q[0];
          const take = Math.min(head.left, budget);
          tasks.push({ moduleId: m.id, short: m.short, kind: 'learn', lectureId: head.lec.id, placeholder: head.lec.placeholder, label: `${m.short} L${head.lec.number || '?'} · ${head.lec.title}`, minutes: Math.max(1, Math.round(take)) });
          head.left -= take;
          budget -= take;
          if (head.left <= 0.5) q.shift();
        }
      } else if (daysToExam > m.reviewDays) {
        // lessons done early: keep it fresh until the review days
        const afterDeadline = revisionDay(learnBy, t) > 0;
        tasks.push({ moduleId: m.id, short: m.short, kind: 'review', label: afterDeadline ? `${m.short} review and essay practice` : `${m.short} keep-up: recap and weak spots`, minutes: afterDeadline ? revision(m) : 15 });
      } else {
        tasks.push({ moduleId: m.id, short: m.short, kind: 'review', label: `${m.short} review and essay practice`, minutes: revision(m) });
      }
    }
    // merge repeated lecture slices on the same day
    const merged: DayTask[] = [];
    for (const x of tasks) {
      const same = merged.find((y) => y.kind === 'learn' && y.lectureId && y.lectureId === x.lectureId && y.moduleId === x.moduleId);
      if (same) same.minutes += x.minutes; else merged.push(x);
    }
    days.push({ key: dayKey(t), date: t, tasks: merged, minutes: merged.reduce((s, x) => s + x.minutes, 0) });
  }

  // today: its share of lessons, plus recap due and the weakest taught ILOs
  const todayTasks: DayTask[] = [...(days[0]?.tasks ?? [])];
  const over = new Set(modules.filter((m) => m.phase === 'past').map((m) => m.id));
  const ahead = mods.filter((m) => !over.has(m.id));
  for (const m of ahead) {
    if (m.due > 0) todayTasks.push({ moduleId: m.id, short: m.short, kind: 'review', due: true, label: `${m.short} recap: ${m.due} question${m.due === 1 ? '' : 's'} due`, minutes: Math.max(2, Math.round(m.dueMinutes ?? 0)) });
  }
  const weak = ahead
    .flatMap((m) => m.weak.filter((w) => w.mastery < 0.6).map((w) => ({ ...w, moduleId: m.id, short: m.short })))
    .sort((a, b) => a.mastery - b.mastery);
  return {
    modules,
    days,
    today: todayTasks,
    perDay: modules.filter((m) => m.phase === 'learn').reduce((s, m) => s + m.perDay, 0),
    weak,
  };
}
