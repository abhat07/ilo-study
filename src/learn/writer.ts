/**
 * The write-ahead computer: `npm run write-ahead` (scripts/write-ahead.mjs) on your Mac or PC writes every
 * lesson and review question still missing, with Claude Code on your Claude subscription, and syncs them
 * here. Its last report is a synced kv record, so every device can show what it did.
 */
import { kvGet } from '../db';

export const WRITER_KEY = 'writer:last';

export interface WriterReport {
  /** when the run finished (newest wins when two devices' copies differ) */
  upd: number;
  device: string;
  lectures: number;
  sections: number;
  questions: number;
  /** why it stopped early, e.g. the Claude usage limit */
  error?: string;
}

export const writerReport = () => kvGet<WriterReport | undefined>(WRITER_KEY, undefined);

/** "3 lectures (11 lessons) and 8 review questions", or "nothing new". */
export function describeRun(r: Pick<WriterReport, 'lectures' | 'sections' | 'questions'>): string {
  const parts = [];
  if (r.sections) parts.push(`${r.lectures} lecture${r.lectures === 1 ? '' : 's'} (${r.sections} lesson section${r.sections === 1 ? '' : 's'})`);
  if (r.questions) parts.push(`${r.questions} review question${r.questions === 1 ? '' : 's'}`);
  return parts.join(' and ') || 'nothing new';
}
