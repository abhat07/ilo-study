/**
 * "Write ahead": every lesson section a module still needs, written now in the background, one lecture at
 * a time, so lessons open instantly later. Each lecture's material is cached after its first section, so
 * the rest of that lecture is cheap.
 *
 * (Anthropic's half-price Message Batches can't be used: the API refuses batch requests that come straight
 * from a web page, and this app has no server of its own.)
 */
import { byModule, notifyChange } from '../db';
import { estimateCall } from '../ai/client';
import { buildLectures } from './lectures';
import { prepareSection, sectionsToWrite, writeLecture } from './sections';
import type { Lecture } from '../types';

/** Roughly what writing the rest of one lecture through the API costs. */
export async function estimateLecture(L: Lecture): Promise<number> {
  const ilos = new Map((await byModule('ilos', L.moduleId)).map((i) => [i.id, i]));
  let estimate = 0;
  for (const id of await sectionsToWrite(L)) {
    const ilo = ilos.get(id);
    const job = ilo && (await prepareSection(L, ilo, L.iloIds.indexOf(id)));
    if (job && 'call' in job) estimate += estimateCall(job.call);
  }
  return estimate;
}

/** What a module still needs written, and roughly what it costs. */
export async function planWriteAhead(moduleId: string): Promise<{ sections: number; lectures: number; estimate: number }> {
  const lectures = (await buildLectures(moduleId)).filter((l) => l.iloIds.length);
  const ilos = new Map((await byModule('ilos', moduleId)).map((i) => [i.id, i]));
  let sections = 0, estimate = 0;
  const touched = new Set<string>();
  for (const L of lectures) {
    for (const id of await sectionsToWrite(L)) {
      const ilo = ilos.get(id);
      if (!ilo) continue;
      const job = await prepareSection(L, ilo, L.iloIds.indexOf(id));
      if ('call' in job) { sections++; estimate += estimateCall(job.call); touched.add(L.id); }
    }
  }
  return { sections, lectures: touched.size, estimate };
}

const running = new Map<string, { done: number; of: number }>();
/** Why the last write-ahead for a module stopped early, kept on the card until the next try. */
const lastError = new Map<string, string>();

/** Progress of a write-ahead running for this module (lectures done / to do), or undefined. */
export const writeAheadProgress = (moduleId: string) => running.get(moduleId);
export const writeAheadError = (moduleId: string) => lastError.get(moduleId);

/** Write every lesson the module still needs. Resolves when finished; `error` if it had to stop early. */
export async function writeAhead(moduleId: string): Promise<{ lectures: number; error?: string }> {
  if (running.has(moduleId)) return { lectures: 0 };
  const lectures = [];
  for (const L of (await buildLectures(moduleId)).filter((l) => l.iloIds.length)) if ((await sectionsToWrite(L)).length) lectures.push(L);
  const p = { done: 0, of: lectures.length };
  running.set(moduleId, p);
  lastError.delete(moduleId);
  notifyChange();
  try {
    for (const L of lectures) {
      const error = await writeLecture(L);
      if (error) { lastError.set(moduleId, error); return { lectures: p.done, error }; }
      p.done++;
      notifyChange();
    }
    return { lectures: p.done };
  } finally {
    running.delete(moduleId);
    notifyChange();
  }
}
