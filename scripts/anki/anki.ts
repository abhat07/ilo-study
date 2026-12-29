/** Talking to Anki through the AnkiConnect add-on on this Mac. */
import { DECKS, type Api, type Entry, type Memory } from './core';

/** Anki closed or not answering: nothing was changed, try next time. */
export class AnkiOffline extends Error {}

export const ankiConnect = (url = 'http://127.0.0.1:8765'): Api => {
  const post = async (path: string, body: unknown, timeout: number) => {
    try {
      const r = await fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout) });
      return await r.json() as { result?: unknown; error?: unknown };
    } catch (e) { throw new AnkiOffline(`Anki is not answering (${(e as Error).message}).`); }
  };
  const text = (e: unknown) => (typeof e === 'string' ? e : JSON.stringify(e));
  return {
    async invoke<T>(action: string, params: Record<string, unknown> = {}) {
      const r = await post('', { action, version: 6, params }, 120_000);
      if (r.error) throw new Error(`Anki refused ${action}: ${text(r.error)}`);
      return r.result as T;
    },
    async rpc<T>(method: string, params: Record<string, unknown> = {}) {
      const r = await post('/api/v1', { jsonrpc: '2.0', id: 1, method, params }, 120_000);
      if (r.error) throw new Error(`Anki refused ${method}: ${text(r.error)}`);
      return r.result as T;
    },
  };
};

/** Before every write or sync: the right profile, and no card open for review. */
export async function assertWritable(api: Api): Promise<void> {
  const profile = await api.invoke<string | null>('getActiveProfile');
  if (profile !== 'User 1') throw new Error(`Anki has the profile "${profile}" open, not "User 1". Nothing was changed.`);
  if (await api.invoke<boolean>('guiReviewActive')) throw new Error('A card is open for review in Anki. Finish or close the review; the cards will be added next time.');
}

export const PRESET = 'Year 2 exams';
const SETTINGS = {
  desiredRetention: 0.9, learnStepsMinutes: [10], relearnStepsMinutes: [10], maximumIntervalDays: 36500,
  newPerDay: 9999, reviewsPerDay: 9999, buryNew: false, buryReviews: false, buryDayLearning: false,
};
/**
 * The decks and their preset, made before the first import (assigning a preset afterwards rounds the carried-over memory).
 * An existing preset is never touched: changing its retention would do the same.
 */
export async function ensureDecks(api: Api): Promise<void> {
  const have = await api.rpc<{ name: string }[]>('deckPresets.list');
  if (!have.some((p) => p.name === PRESET)) {
    await api.rpc('deckPresets.create', { name: PRESET });
    await api.rpc('deckPresets.update', { preset: { name: PRESET }, settings: SETTINGS });
  }
  const { settings } = await api.rpc<{ settings: { desiredRetention: number } }>('deckPresets.get', { preset: { name: PRESET } });
  if (Math.abs(settings.desiredRetention - 0.9) > 0.001) throw new Error(`The "${PRESET}" preset in Anki is no longer at 90% retention, so no cards were added. Set it back to 90%.`);
  const names = new Set(await api.invoke<string[]>('deckNames'));
  const fresh = Object.values(DECKS).filter((d) => !names.has(d));
  for (const name of fresh) await api.rpc('decks.create', { name });
  if (fresh.length) await api.rpc('deckPresets.assign', { decks: fresh.map((name) => ({ name })), preset: { name: PRESET } });
}

export interface Note { noteId: number; cards: number[]; tags: string[]; fields: Record<string, { value: string }> }
/** Every ILO card in Anki by its permanent ID. */
export async function notesById(api: Api): Promise<Map<string, Note>> {
  const ids = await api.invoke<number[]>('findNotes', { query: 'note:ILO' });
  const notes = ids.length ? await api.invoke<Note[]>('notesInfo', { notes: ids }) : [];
  const out = new Map<string, Note>();
  for (const n of notes) {
    const id = n.fields?.ID?.value;
    if (!id) throw new Error('An ILO card in Anki has no ID, so nothing was changed.');
    if (out.has(id)) throw new Error(`Anki has two copies of ${id}, so nothing was changed.`);
    out.set(id, n);
  }
  return out;
}

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * 0.001;
export interface Scheduling { repetitions: number; fsrsMemory: { stabilityDays: number; difficulty: number } | null; type: string }
export async function scheduling(api: Api, cardIds: number[]): Promise<Map<number, Scheduling>> {
  const out = new Map<number, Scheduling>();
  for (let i = 0; i < cardIds.length; i += 100) {
    const r = await api.rpc<{ items: { result?: { id: string; scheduling: Scheduling } }[] }>('cards.getMany', { ids: cardIds.slice(i, i + 100).map(String) });
    for (const x of r.items) if (x.result) out.set(Number(x.result.id), x.result.scheduling);
  }
  return out;
}
/** null when Anki holds exactly the memory it was given; otherwise what differs. A card answered since can't be compared. */
export function memoryProblem(seed: Memory | null | undefined, got: Scheduling | undefined): string | null {
  if (!got) return 'its card is missing';
  if (!seed) return got.type === 'new' || got.repetitions > 0 ? null : `it should be new but is ${got.type}`;
  if (got.repetitions > seed.reps) return null;
  const m = got.fsrsMemory;
  if (!m) return 'it has no memory in Anki';
  return near(m.stabilityDays, seed.stability) && Math.abs(m.difficulty - seed.difficulty) <= 0.01 ? null
    : `memory is ${m.stabilityDays}/${m.difficulty}, should be ${seed.stability}/${seed.difficulty}`;
}

export interface Review { id: number; ease: number; time: number; type: number }
/** The student's own answers on sent cards: the carried-over checkpoint row is older than the sending, so it never counts. */
export async function reviewsOf(api: Api, entries: Entry[]): Promise<Map<string, Review[]>> {
  const sent = entries.filter((e) => (e.state === 'confirmed' || e.state === 'replaced') && e.cardId && e.sentAt);
  const out = new Map<string, Review[]>();
  for (let i = 0; i < sent.length; i += 200) {
    const part = sent.slice(i, i + 200);
    const r = await api.invoke<Record<string, Review[]>>('getReviewsOfCards', { cards: part.map((e) => e.cardId) });
    for (const e of part) out.set(e.id, (r[String(e.cardId)] ?? []).filter((x) => x.id > e.sentAt! && x.ease >= 1 && x.type <= 3));
  }
  return out;
}
