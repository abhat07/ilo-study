/**
 * Work every model declined on the write-ahead computer. It is never marked as done: it is listed here (synced, so every
 * device shows it), left out of the queue so it can't block the rest, and asked for again after a day, then less often, at least weekly.
 */
import { kvGet, kvSet } from '../db';
import { RefusedError } from '../ai/client';
import type { Item } from '../types';

export const GAPS_KEY = 'writer:gaps';
export type GapJob = 'audit' | 'rubric' | 'repeat' | 'group' | 'hint' | 'length' | 'drawing' | 'key' | 'lecture repeats' | 'merge' | 'pick' | 'scenes' | 'simple' | 'essay' | 'exam' | 'variant' | 'sibling' | 'written' | 'lesson' | 'review' | 'step';
export interface Gap { what: string; at: number; tries: number }
/** no top-level `at`: the newest `upd` must win a sync */
interface GapRec { upd: number; gaps: Record<string, Gap> }

const DAY = 86_400_000;
const keyOf = (job: GapJob, id: string) => `${job}|${id}`;
/** a little under whole days, so a daily run that starts slightly early still asks */
const dueAt = (g: Gap) => g.at + Math.min(g.tries, 7) * DAY - DAY / 4;
const load = async () => (await kvGet<GapRec | undefined>(GAPS_KEY, undefined))?.gaps ?? {};
const save = (gaps: Record<string, Gap>) => kvSet(GAPS_KEY, { upd: Date.now(), gaps } satisfies GapRec);

export const listGaps = load;
const idsOf = async (job: GapJob, want: (g: Gap) => boolean) =>
  new Set(Object.entries(await load()).filter(([k, g]) => k.startsWith(`${job}|`) && want(g)).map(([k]) => k.slice(job.length + 1)));
/** What to leave out of a job's queue for now. */
export const waiting = (job: GapJob) => idsOf(job, (g) => dueAt(g) > Date.now());
export const due = (job: GapJob) => idsOf(job, (g) => dueAt(g) <= Date.now());

export async function noteGap(job: GapJob, id: string, what: string): Promise<void> {
  const gaps = await load(), key = keyOf(job, id);
  await save({ ...gaps, [key]: { what, at: Date.now(), tries: (gaps[key]?.tries ?? 0) + 1 } });
}

export async function clearGaps(job: GapJob, ids: string[]): Promise<void> {
  const gaps = await load(), gone = ids.map((id) => keyOf(job, id)).filter((k) => k in gaps);
  if (!gone.length) return;
  for (const k of gone) delete gaps[k];
  await save(gaps);
}

/**
 * Drop gaps their job hasn't come back to three days after they were due: the question was retired or the lecture studied.
 * Nothing is lost if it was only slow: the work was never marked as done, so its job still finds it. Simpler lines have no such queue, so they stay.
 */
export async function tidyGaps(): Promise<void> {
  const gaps = await load(), keep = Object.entries(gaps).filter(([k, g]) => k.startsWith('simple|') || dueAt(g) + 3 * DAY > Date.now());
  if (keep.length < Object.keys(gaps).length) await save(Object.fromEntries(keep));
}

/** Work through a batch. If it is declined, halve it until only the question that caused it is left, and list that one as a gap. `work` must save nothing before its last request. */
export async function eachHalf(job: GapJob, label: string, items: Item[], work: (batch: Item[]) => Promise<number>): Promise<number> {
  try {
    const n = await work(items);
    await clearGaps(job, items.map((i) => i.id));
    return n;
  } catch (e) {
    if (!(e instanceof RefusedError)) throw e;
    if (items.length === 1) { await noteGap(job, items[0].id, questionGap(label, items[0])); return 0; }
    const half = Math.ceil(items.length / 2);
    return (await eachHalf(job, label, items.slice(0, half), work)) + (await eachHalf(job, label, items.slice(half), work));
  }
}
export const questionGap = (label: string, i: Item) => `${label}: "${i.prompt.length > 90 ? `${i.prompt.slice(0, 90)}…` : i.prompt}"`;
