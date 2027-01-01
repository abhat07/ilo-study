/**
 * The write-ahead computer: `npm run write-ahead` (scripts/write-ahead.mjs) on your Mac or PC writes every
 * lesson and review question still missing, with Claude Code on your Claude subscription, and syncs them
 * here. Its last report is a synced kv record, so every device can show what it did.
 */
import { kvGet, kvSet } from '../db';
import { dayKey } from '../engine/streak';

export const WRITER_KEY = 'writer:last';
export const ESSAYS_PER_RUN = 4;
export const essayBatch = <T>(items: T[], remaining = ESSAYS_PER_RUN): T[] => items.slice(0, Math.max(0, Math.min(ESSAYS_PER_RUN, remaining)));

export interface WriterReport {
  /** when the run finished (newest wins when two devices' copies differ) */
  upd: number;
  device: string;
  lectures: number;
  sections: number;
  questions: number;
  /** "predict before you learn" questions written for this many lectures */
  predictions?: number;
  /** lecture essays written ahead */
  essays?: number;
  /** lesson sections given simple lines and key-term meanings */
  simple?: number;
  /** wrote today's morning briefing */
  briefing?: boolean;
  /** past papers read for the style guide */
  papers?: number;
  /** older lesson sections given context questions */
  context?: number;
  /** evidence cards written (also counted in questions) */
  evidence?: number;
  /** questions linking two modules (also counted in questions) */
  links?: number;
  /** questions written for MCQ practice */
  exam?: number;
  /** why it stopped early, e.g. the Claude usage limit */
  error?: string;
  /** work every model declined for the first time in this run (see gaps.ts) */
  newGaps?: number;
  /** every unread step has been merged and given its scene, or needs none: the lessons-only run can stop */
  lessonsDone?: boolean;
}

/** What each run did on its latest day (synced; the next day's first run replaces it, so it never grows). */
export const WRITER_LOG_KEY = 'writer:today';
export interface WriterRun { at: number; lines: string[]; error?: string }
export interface WriterDay { upd: number; day: string; runs: WriterRun[] }

/** Today's runs, newest first; undefined if the computer has never saved any. */
export async function runsToday(now = Date.now()): Promise<WriterRun[] | undefined> {
  const d = await kvGet<WriterDay | undefined>(WRITER_LOG_KEY, undefined);
  return d && (d.day === dayKey(now) ? [...d.runs].sort((a, b) => b.at - a.at) : []);
}

export async function addRun(run: WriterRun): Promise<void> {
  const runs = (await runsToday(run.at)) ?? [];
  await kvSet(WRITER_LOG_KEY, { upd: run.at, day: dayKey(run.at), runs: [...runs, run] } satisfies WriterDay);
}

export const writerReport = () => kvGet<WriterReport | undefined>(WRITER_KEY, undefined);

/** "3 lectures (11 lessons) and 8 review questions", or "nothing new". */
export function describeRun(r: Pick<WriterReport, 'lectures' | 'sections' | 'questions' | 'predictions' | 'essays' | 'briefing' | 'papers' | 'context' | 'simple' | 'exam'>): string {
  const parts = [];
  if (r.briefing) parts.push('the morning briefing');
  if (r.sections) parts.push(`${r.lectures} lecture${r.lectures === 1 ? '' : 's'} (${r.sections} lesson section${r.sections === 1 ? '' : 's'})`);
  if (r.questions) parts.push(`${r.questions} review question${r.questions === 1 ? '' : 's'}`);
  if (r.exam) parts.push(`${r.exam} MCQ practice question${r.exam === 1 ? '' : 's'}`);
  if (r.papers) parts.push(`the style of ${r.papers} past paper${r.papers === 1 ? '' : 's'}`);
  if (r.context) parts.push(`context questions for ${r.context} older section${r.context === 1 ? '' : 's'}`);
  if (r.predictions) parts.push(`predictions for ${r.predictions} lecture${r.predictions === 1 ? '' : 's'}`);
  if (r.essays) parts.push(`${r.essays} lecture essay${r.essays === 1 ? '' : 's'}`);
  if (r.simple) parts.push(`simple explanations for ${r.simple} section${r.simple === 1 ? '' : 's'}`);
  return parts.join(' and ') || 'nothing new';
}
