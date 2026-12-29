/** Putting written cards into Anki, once each, and proving they arrived with the right memory. */
import { assertWritable, ensureDecks, memoryProblem, notesById, reviewsOf, scheduling } from './anki';
import { DECKS, fieldsOf, lectureNumber, linkReady, localDay, seedFor, svgName, type Api, type Card, type Entry, type Fields, type Ledger, type Memory } from './core';
import type { AnkiFile } from '../../src/anki';
import type { Item } from '../../src/types';

export interface PackageCard { id: string; deck: string; tags: string[]; fields: Fields; svg?: { name: string; data: string }; state: Memory | null }
export interface DeliverDeps {
  api: Api;
  ledger: Ledger;
  save(): void;
  items: Item[];
  /** finished in ILO, or asked for with "Send to Anki" */
  ready: Set<string>;
  now: number;
  /** builds an .apkg and returns its absolute path */
  build(cards: PackageCard[]): Promise<string>;
  log(m: string): void;
}

export const addWritten = (ledger: Ledger, cards: Card[], now: number, force = false): number => {
  const have = new Map(ledger.entries.map((e) => [e.id, e]));
  let n = 0;
  for (const card of cards) {
    const e = have.get(card.id);
    if (!e) { ledger.entries.push({ id: card.id, state: 'written', at: now, card, ...(force ? { force } : {}) }); n++; }
    else if (force && e.state === 'written') e.force = true;
  }
  return n;
};

const isReady = (e: Entry, d: DeliverDeps) => e.force
  || (e.card.kind === 'link' ? linkReady(e.card, d.ledger.finishedAt, d.now) : e.card.lectureIds.every((id) => d.ready.has(id)));
export const waiting = (d: DeliverDeps) => d.ledger.entries.filter((e) => e.state === 'pending' || (e.state === 'written' && isReady(e, d)));

/** Returns how many cards were added or found again. Throws (leaving them pending) if anything doesn't match. */
export async function deliver(d: DeliverDeps): Promise<number> {
  const { api, ledger } = d;
  await assertWritable(api);
  let inAnki = await notesById(api);

  const missing = ledger.entries.filter((e) => e.state === 'confirmed' && !inAnki.has(e.id));
  const confirmed = ledger.entries.filter((e) => e.state === 'confirmed').length;
  // a few missing = the student deleted them; most missing = another collection or a restored backup
  if (missing.length > 5 && missing.length > confirmed / 2) throw new Error(`${missing.length} of ${confirmed} ILO cards are missing from Anki (a restored backup?), so nothing was changed.`);
  for (const e of missing) { e.state = 'deleted'; e.at = d.now; d.log(`${e.id} was deleted in Anki and won't be added again.`); }

  const todo = waiting(d);
  const fresh = todo.filter((e) => !inAnki.has(e.id));
  if (fresh.length) {
    await ensureDecks(api);
    const byId = new Map(d.items.map((i) => [i.id, i]));
    const pack = fresh.map((e): PackageCard => {
      const svg = e.card.diagramItemId ? byId.get(e.card.diagramItemId)?.diagram?.svg : undefined;
      e.seed = e.memory ?? seedFor(e.card, d.items.filter((i) => i.moduleId === e.card.moduleId), d.now);
      e.fields = fieldsOf(e.card, !!svg);
      e.state = 'pending';
      e.at = d.now;
      return {
        id: e.id, deck: DECKS[e.card.moduleId], fields: e.fields, state: e.seed,
        tags: ['ilo', ...e.card.lectureIds.map((id) => `${DECKS[id.replace(/-L\d+$/, '')]?.split('::')[1] ?? 'ILO'}::L${lectureNumber(id)}`)],
        ...(svg ? { svg: { name: svgName(e.card), data: svg } } : {}),
      };
    });
    const path = await d.build(pack);
    // saved before the import: a crash in between is repaired next time by looking the IDs up
    for (const e of fresh) e.sentAt = Date.now();
    d.save();
    await assertWritable(api);
    if (await api.invoke('importPackage', { path }) === false) throw new Error('Anki could not import the cards.');
    inAnki = await notesById(api);
  }
  const state = await scheduling(api, todo.flatMap((e) => inAnki.get(e.id)?.cards ?? []));
  const wrong: string[] = [];
  for (const e of todo) {
    const note = inAnki.get(e.id);
    const problem = note?.cards.length === 1 ? memoryProblem(e.seed, state.get(note.cards[0])) : 'it is not in Anki';
    if (problem) { wrong.push(`${e.id}: ${problem}`); continue; }
    Object.assign(e, { state: 'confirmed', at: d.now, noteId: note!.noteId, cardId: note!.cards[0], sentAt: e.sentAt ?? d.now });
  }
  d.save();
  if (wrong.length) throw new Error(`${wrong.length} card${wrong.length === 1 ? '' : 's'} did not arrive correctly in Anki. ${wrong.slice(0, 3).join('; ')}`);
  if (todo.length) d.log(`${todo.length} card${todo.length === 1 ? '' : 's'} in Anki and checked.`);
  return todo.length;
}

/** The status the app reads: genuine answers a day, what's waiting today, and each lecture's cards. */
export async function statusOf(api: Api, ledger: Ledger): Promise<Pick<AnkiFile, 'days' | 'due'>> {
  const days: AnkiFile['days'] = {};
  const reviews = await reviewsOf(api, ledger.entries);
  for (const e of ledger.entries) for (const r of reviews.get(e.id) ?? []) {
    const day = (days[localDay(r.id)] ??= {});
    day[e.card.moduleId] = (day[e.card.moduleId] ?? 0) + 1;
  }
  const due: AnkiFile['due'] = {};
  for (const [moduleId, deck] of Object.entries(DECKS)) {
    due[moduleId] = (await api.invoke<number[]>('findCards', { query: `deck:"${deck}" note:ILO (is:due OR is:new) -is:suspended` })).length;
  }
  return { days, due };
}
export function lecturesOf(ledger: Ledger, ready: Set<string>, now: number): AnkiFile['lectures'] {
  const out: AnkiFile['lectures'] = {};
  const own = ledger.entries.filter((e) => e.card.kind !== 'link' && e.state !== 'replaced');
  for (const id of new Set([...ready, ...own.flatMap((e) => e.card.lectureIds)])) {
    const mine = own.filter((e) => e.card.lectureIds.includes(id));
    const sent = mine.filter((e) => e.state === 'confirmed' || e.state === 'deleted');
    if (!mine.length) out[id] = { state: 'writing', cards: 0, at: now };
    else if (sent.length === mine.length) out[id] = { state: 'sent', cards: mine.filter((e) => e.state === 'confirmed').length, at: Math.max(...sent.map((e) => e.sentAt ?? e.at)) };
    else if (ready.has(id) || sent.length) out[id] = { state: 'pending', cards: sent.length, at: now };
  }
  return out;
}
