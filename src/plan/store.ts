/**
 * Small settings that sync between devices, stored as kv records with one key per change so devices
 * merge cleanly (newest wins), like rest-day choices:
 *   plan:exam:<moduleId>:<at>  {moduleId, date, at}   the module's exam date ('' = none)
 *   plan:aims:<moduleId>:<at>  {moduleId, list, at}   the module-wide (overarching) ILOs
 *   plan:fast:<at>             {on, at}               fast pass lessons (quick questions only) on or off
 * These are settings, so "Start again" leaves them alone.
 */
import { db, notifyChange } from '../db';

/** Module-wide ("overarching") learning outcome. Ids look like AMB-M1. */
export interface Aim { id: string; text: string }
interface ExamRec { moduleId: string; date: string; at: number }
interface AimsRec { moduleId: string; list: Aim[]; at: number }

/** Exam dates you gave, used until you change them in the app. */
export const DEFAULT_EXAMS: Record<string, string> = {
  LIFE50016: '2027-01-12', // AMB
  LIFE50011: '2027-01-14', // Genetics
};

/** Every module's exam date from a set of synced records (sync merges before anything is stored). */
export function examsFrom(kv: { key: string; value: unknown }[]): Record<string, string> {
  const best = new Map<string, ExamRec>();
  for (const { key, value } of kv) {
    if (!key.startsWith('plan:exam:')) continue;
    const v = value as ExamRec;
    if (!best.has(v.moduleId) || v.at > best.get(v.moduleId)!.at) best.set(v.moduleId, v);
  }
  return { ...DEFAULT_EXAMS, ...Object.fromEntries([...best].map(([id, v]) => [id, v.date])) };
}

async function latest<T extends { at: number }>(prefix: string): Promise<T | undefined> {
  const d = await db();
  const keys = (await d.getAllKeys('kv')).map(String).filter((k) => k.startsWith(prefix));
  let best: T | undefined;
  for (const k of keys) {
    const v = (await d.get('kv', k)) as T | undefined;
    if (v && (!best || v.at > best.at)) best = v;
  }
  return best;
}

async function put(key: string, value: unknown): Promise<void> {
  await (await db()).put('kv', value, key);
  notifyChange();
}

/** The exam date (YYYY-MM-DD) for a module, or '' if it has none. */
export async function examDate(moduleId: string): Promise<string> {
  const rec = await latest<ExamRec>(`plan:exam:${moduleId}:`);
  return rec ? rec.date : DEFAULT_EXAMS[moduleId] ?? '';
}

export async function setExamDate(moduleId: string, date: string): Promise<void> {
  const at = Date.now();
  await put(`plan:exam:${moduleId}:${at}`, { moduleId, date, at } satisfies ExamRec);
}

export async function moduleAims(moduleId: string): Promise<Aim[]> {
  return (await latest<AimsRec>(`plan:aims:${moduleId}:`))?.list ?? [];
}

/** Save the module-wide ILOs. An aim whose text is unchanged keeps its id, so lessons that cite it still match. */
export async function setModuleAims(moduleId: string, short: string, texts: string[]): Promise<Aim[]> {
  const old = await moduleAims(moduleId);
  const byText = new Map(old.map((a) => [a.text.trim().toLowerCase(), a.id]));
  let next = old.reduce((m, a) => Math.max(m, Number(a.id.split('-M').pop()) || 0), 0) + 1;
  const list = texts
    .map((t) => t.trim())
    .filter((t) => t.length > 3)
    .map((text) => ({ id: byText.get(text.toLowerCase()) ?? `${short}-M${next++}`, text }));
  const at = Date.now();
  await put(`plan:aims:${moduleId}:${at}`, { moduleId, list, at } satisfies AimsRec);
  return list;
}

/** Lectures assumed per module until you mark its uploading complete. */
export const ESTIMATED_LECTURES = 20;
interface CompleteRec { moduleId: string; complete: boolean; at: number }

/** True once you've ticked "all this module's lectures are uploaded" (synced). */
export async function uploadsComplete(moduleId: string): Promise<boolean> {
  return (await latest<CompleteRec>(`plan:complete:${moduleId}:`))?.complete ?? false;
}

export async function setUploadsComplete(moduleId: string, complete: boolean): Promise<void> {
  const at = Date.now();
  await put(`plan:complete:${moduleId}:${at}`, { moduleId, complete, at } satisfies CompleteRec);
}

/** Finish learning every lecture by this date (the days after it are for review and essay practice). */
export const DEFAULT_LEARN_BY = '2027-01-05';
interface LearnByRec { date: string; at: number }

export async function learnByIso(): Promise<string> {
  return (await latest<LearnByRec>('plan:learnby:'))?.date || DEFAULT_LEARN_BY;
}
export async function learnByDate(): Promise<number> {
  const [y, m, d] = (await learnByIso()).split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}
export async function setLearnBy(date: string): Promise<void> {
  const at = Date.now();
  await put(`plan:learnby:${at}`, { date, at } satisfies LearnByRec);
}

interface FastRec { on: boolean; at: number }

/** Fast pass is off for everyone and its switch hidden, whatever setting is stored or synced. Set to true to bring it back (tests do). */
export const fastPassOffered = { on: false };

/** Fast pass: lessons ask only their quick questions; the written ones come back in review (learn/progress.ts fastSections). */
export async function fastPass(): Promise<boolean> {
  return fastPassOffered.on && ((await latest<FastRec>('plan:fast:'))?.on ?? false);
}
export async function setFastPass(on: boolean): Promise<void> {
  const at = Date.now();
  await put(`plan:fast:${at}`, { on, at } satisfies FastRec);
}
