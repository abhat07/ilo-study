/** The Anki job (started by run.mjs): what each mode does, using the app's own code on a private copy of the synced data. */
import { db } from '../../src/db';
import { ConflictError, type Remote } from '../../src/sync/remote';
import { DATA_PATH, applySnapshot, exportSnapshot, gunzip, syncOnce } from '../../src/sync/sync';
import { validateSnapshot, type Snapshot } from '../../src/sync/merge';
import { buildLectures } from '../../src/learn/lectures';
import { latestScores, lectureState, lessonSections } from '../../src/learn/progress';
import { examsFrom, fastPass } from '../../src/plan/store';
import { ANKI_PATH, type AnkiFile } from '../../src/anki';
import type { Lecture } from '../../src/types';
import type { JsonCall } from '../../src/ai/client';
import { AnkiOffline, assertWritable, reviewsOf, scheduling } from './anki';
import { addWritten, deliver, lecturesOf, statusOf, waiting, type PackageCard } from './deliver';
import { cardProblems, emptyLedger, localDay, setProblems, tidyCard, type Api, type Card, type Ctx, type Ledger } from './core';
import { writeCards } from './writer';
import { improve } from './improve';
import { beforeExams } from './beforeExam';
import { fixQuestions } from './fixQuestions';

export { ankiConnect } from './anki';
export { emptyLedger };

const REASONS = ['finish', 'send', 'refresh', 'upload', 'open'];
const MODES = ['scheduled', ...REASONS, 'load', 'first', 'suspend-old', 'undo', 'fix-questions', 'split'];
/** Command line → mode and arguments. The URL handler can only reach the REASONS (parseAnkiUrl in nodeApp.mjs). */
export function parseArgs(argv: string[]): { mode: string; rest: string[] } {
  const [mode = 'scheduled', ...rest] = argv;
  if (!MODES.includes(mode)) throw new Error(`Unknown Anki job "${mode}".`);
  if (REASONS.includes(mode) && rest.some((x) => !/^[A-Za-z0-9_-]+$/.test(x))) throw new Error('That is not a lecture id.');
  if (((mode === 'load' || mode === 'split') && rest.length !== 1) || (mode === 'first' && rest.length !== 2)) throw new Error(`Usage: ${mode} cards.json${mode === 'first' ? ' card-id' : ''}`);
  return { mode, rest };
}

export interface Deps {
  api: Api;
  remote: Remote;
  ledger: Ledger;
  save(): void;
  build(cards: PackageCard[]): Promise<string>;
  callClaude(call: JsonCall): Promise<unknown>;
  readCards(path: string): Card[];
  /** opens Anki in the background if it's closed; false if it can't */
  openAnki(): Promise<boolean>;
  ankiOpen(): boolean;
  log(m: string): void;
  wait(ms: number): Promise<void>;
  now(): number;
  stop: new (m: string) => Error;
}

let loaded = '';
/** The newest synced data, in this run's private database. Read only: nothing is pushed. */
async function pull(remote: Remote): Promise<boolean> {
  const file = await remote.get(DATA_PATH);
  if (!file) throw new Error('There is no synced ILO data yet.');
  if (file.sha === loaded) return false;
  const snap = JSON.parse(await gunzip(file.bytes));
  validateSnapshot(snap);
  await applySnapshot(snap as Snapshot);
  loaded = file.sha;
  return true;
}

/** Lectures in the app's order with whether each is finished, worked out by the app's own rules. */
export async function lectureRows(now: number): Promise<{ lecture: Lecture; done: boolean; started: boolean }[]> {
  const d = await db();
  const [modules, sections, items, attempts, fast] = await Promise.all([d.getAll('modules'), d.getAll('sections'), d.getAll('items'), d.getAll('attempts'), fastPass()]);
  const out = [];
  for (const m of modules) {
    const byId = new Map(items.filter((i) => i.moduleId === m.id).map((i) => [i.id, i]));
    const active = lessonSections(sections.filter((s) => s.moduleId === m.id), byId, fast);
    const latest = latestScores(attempts.filter((a) => a.moduleId === m.id));
    for (const lecture of (await buildLectures(m.id)).filter((l) => l.iloIds.length)) {
      const st = lectureState(lecture, active, byId, latest, new Date(now));
      out.push({ lecture, done: st.done, started: st.started });
    }
  }
  return out;
}

const readFile = async (remote: Remote): Promise<{ data: AnkiFile | null; sha: string | null }> => {
  const f = await remote.get(ANKI_PATH);
  if (!f) return { data: null, sha: null };
  try { return { data: JSON.parse(new TextDecoder().decode(f.bytes)), sha: f.sha }; } catch { return { data: null, sha: f.sha }; }
};
/** Write sync/anki.json, keeping the last known counts and when they were read if Anki wasn't read this time. */
export async function publish(remote: Remote, part: Partial<AnkiFile> & Pick<AnkiFile, 'lectures' | 'problem'>, now: number): Promise<void> {
  for (let i = 0; ; i++) {
    const { data, sha } = await readFile(remote);
    const next: AnkiFile = { v: 1, at: now, readAt: part.days ? now : data?.readAt ?? 0, ok: !part.problem, problem: part.problem, days: part.days ?? data?.days ?? {}, due: part.due ?? data?.due ?? {}, lectures: part.lectures };
    try { await remote.put(ANKI_PATH, new TextEncoder().encode(JSON.stringify(next)), sha, 'Anki status'); return; } catch (e) {
      if (!(e instanceof ConflictError) || i >= 4) throw e;
    }
  }
}

/** The next three lectures with no cards yet: ones you've started first, then turn about between modules, nearest exam first. */
export function nextToWrite(rows: { lecture: Lecture; done: boolean; started: boolean }[], ledger: Ledger, exams: Record<string, string>, n = 3): Lecture[] {
  const have = new Set(ledger.entries.filter((e) => e.card.kind !== 'link').flatMap((e) => e.card.lectureIds));
  const open = rows.filter((r) => !r.done && r.lecture.number > 0 && !have.has(r.lecture.id));
  const rank = new Map<string, number>();
  const place = open.map((r) => { const k = rank.get(r.lecture.moduleId) ?? 0; rank.set(r.lecture.moduleId, k + 1); return { ...r, k }; });
  return place.sort((a, b) => Number(b.started) - Number(a.started) || a.k - b.k || (exams[a.lecture.moduleId] ?? '9').localeCompare(exams[b.lecture.moduleId] ?? '9'))
    .slice(0, n).map((r) => r.lecture);
}

export async function runAnki(mode: string, rest: string[], d: Deps): Promise<void> {
  const { api, remote, ledger, log } = d;
  const click = REASONS.includes(mode);
  await pull(remote);
  const store = await db();

  if (mode === 'fix-questions') {
    const fixed = fixQuestions(await store.getAll('items'), Date.now());
    for (const i of fixed) log(`${i.id}: ${i.prompt}\n  ${i.explanation}\n  ${JSON.stringify(i.rubric)}`);
    if (!rest.includes('--apply')) return log(`${fixed.length} to fix (add --apply to save).`);
    for (const i of fixed) await store.put('items', i);
    if (fixed.length) await syncOnce(remote, 'Anki helper');
    return log(`${fixed.length} fixed.`);
  }

  let ready = new Set<string>();
  let rows = await lectureRows(d.now());
  const refresh = async () => {
    rows = await lectureRows(d.now());
    const asked = (await store.getAllKeys('kv')).map(String).filter((k) => k.startsWith('anki:send:')).map((k) => k.slice('anki:send:'.length));
    const done = rows.filter((r) => r.done).map((r) => r.lecture.id);
    for (const id of done) ledger.finishedAt[id] ??= d.now();
    ready = new Set([...done, ...asked.filter((id) => rows.some((r) => r.lecture.id === id))]);
  };
  await refresh();
  let problem: string | null = null;
  // the click reaches this Mac before ILO's own sync does: wait for it
  if ((mode === 'finish' || mode === 'send') && rest[0]) {
    for (const until = d.now() + 180_000; !ready.has(rest[0]) && d.now() < until;) { await d.wait(8_000); if (await pull(remote)) await refresh(); }
    if (!ready.has(rest[0])) problem = 'ILO had not synced that lecture within 3 minutes. Its cards will be added at the next run.';
  }

  const deliverDeps = async () => ({ api, ledger, save: d.save, items: await store.getAll('items'), ready, now: d.now(), build: d.build, log });
  const ctx = async (): Promise<Ctx> => ({ snapshot: await exportSnapshot(), ledger, api, callClaude: d.callClaude, log, now: d.now(), save: d.save });
  const write = async (lecture: Lecture) => { log(`Writing cards for ${lecture.id}…`); log(`${addWritten(ledger, await writeCards(await ctx(), lecture), d.now())} cards written for ${lecture.id}.`); d.save(); };
  let counts: Partial<AnkiFile> = {};
  const sync = async () => { await assertWritable(api); await api.invoke('sync'); };
  const report = () => publish(remote, { ...counts, lectures: lecturesOf(ledger, ready, d.now()), problem }, d.now());

  if (mode === 'load' || mode === 'first') {
    const cards = d.readCards(rest[0]).map(tidyCard);
    const valid = new Set([...(await store.getAll('items')).map((i) => i.id), ...(await store.getAll('ilos')).map((i) => i.id)]);
    const bad = cards.flatMap((c) => cardProblems(c, c.lectureIds[0], valid).map((p) => `${c.id}: ${p}`));
    for (const r of rows.filter((x) => cards.some((c) => c.lectureIds.includes(x.lecture.id)))) {
      bad.push(...setProblems(cards.filter((c) => c.lectureIds.includes(r.lecture.id)), r.lecture.iloIds, 14, 20).map((p) => `${r.lecture.id}: ${p}`));
    }
    if (bad.length) throw new Error(`The cards need fixing first:\n${bad.join('\n')}`);
    const chosen = mode === 'first' ? cards.filter((c) => c.id === rest[1]) : cards;
    if (!chosen.length) throw new Error('No such card.');
    await sync();
    addWritten(ledger, chosen, d.now(), true);
    log(`${await deliver(await deliverDeps())} added or confirmed.`);
    await sync();
    return;
  }
  if (mode === 'split') {
    // short cards replace the long ones they came from (from = the old id), starting from the old card's memory in Anki
    const cards = d.readCards(rest[0]).map(tidyCard) as (Card & { from: string })[];
    const old = new Map(ledger.entries.map((e) => [e.id, e]));
    const bad = cards.flatMap((c) => [...cardProblems(c, c.lectureIds[0], new Set([...c.iloIds, ...c.questionIds, ...c.seedQuestionIds])), ...(old.has(c.from) ? [] : ['unknown long card'])].map((p) => `${c.id}: ${p}`));
    if (bad.length || new Set(cards.map((c) => c.id)).size !== cards.length) throw new Error(`The cards need fixing first:\n${bad.join('\n') || 'repeated id'}`);
    await sync();
    const parents = [...new Set(cards.map((c) => c.from))].map((id) => old.get(id)!);
    const sent = parents.filter((e) => e.state === 'confirmed' && e.cardId);
    const memory = await scheduling(api, sent.map((e) => e.cardId!)), reviews = await reviewsOf(api, sent);
    for (const { from, ...card } of cards) {
      const e = old.get(from)!, m = e.cardId ? memory.get(e.cardId) : undefined;
      if (old.has(card.id) || !['written', 'confirmed'].includes(e.state)) continue;
      const last = Math.max(e.seed?.lastReview ?? 0, ...(reviews.get(from) ?? []).map((r) => Math.floor(r.id / 1000)));
      ledger.entries.push({ id: card.id, state: 'written', at: d.now(), card, ...(e.force || e.state === 'confirmed' ? { force: true } : {}),
        ...(m?.fsrsMemory && last ? { memory: { stability: m.fsrsMemory.stabilityDays, difficulty: m.fsrsMemory.difficulty, lastReview: last, reps: Math.max(1, m.repetitions), lapses: e.seed?.lapses ?? 0 } } : {}) });
    }
    for (const e of parents) if (e.state === 'written') e.state = 'replaced';
    log(`${await deliver(await deliverDeps())} short cards added and checked.`);
    // only once the short ones are safely in: the long ones are kept, suspended
    await assertWritable(api);
    if (sent.length) await api.invoke('suspend', { cards: sent.map((e) => e.cardId) });
    for (const e of sent) e.state = 'replaced';
    d.save();
    await sync();
    return log(`${sent.length} long cards suspended.`);
  }
  if (mode === 'suspend-old') {
    await assertWritable(api);
    const cards = await api.invoke<number[]>('findCards', { query: 'deck:"Year 2::*" -note:ILO' });
    const notes = await api.invoke<number[]>('findNotes', { query: 'deck:"Year 2::*" -note:ILO' });
    if (cards.length !== 195) throw new Error(`Expected 195 old Year 2 cards, found ${cards.length}. Nothing was changed.`);
    ledger.old = { cards, notes };
    d.save();
    await api.invoke('suspend', { cards });
    await api.invoke('addTags', { notes, tags: 'ilo-old' });
    const left = await api.invoke<number[]>('findCards', { query: 'deck:"Year 2::*" -note:ILO -is:suspended' });
    if (left.length) throw new Error(`${left.length} old cards are still active.`);
    await sync();
    return log(`${cards.length} old cards suspended and tagged ilo-old.`);
  }
  if (mode === 'undo') {
    if (!ledger.old) throw new Error('No old cards were suspended.');
    await assertWritable(api);
    await api.invoke('unsuspend', { cards: ledger.old.cards });
    await api.invoke('removeTags', { notes: ledger.old.notes, tags: 'ilo-old' });
    await sync();
    return log(`${ledger.old.cards.length} old cards are active again.`);
  }

  // scheduled runs leave a closed Anki closed unless there's something to add or the counts are a day old
  const lacking = () => [...ready].filter((id) => !ledger.entries.some((e) => e.card.kind !== 'link' && e.card.lectureIds.includes(id)));
  try {
    if (lacking().length) await report(); // "Writing cards…" in the app
    for (const id of lacking()) await write(rows.find((r) => r.lecture.id === id)!.lecture);
  } catch (e) {
    problem ??= e instanceof d.stop ? 'Your Claude usage limit was reached, so the new cards will be written at the next run.' : (e as Error).message;
    log(problem);
  }
  try {
    const needed = click || waiting(await deliverDeps()).length > 0 || d.now() - (ledger.statusAt ?? 0) > 20 * 3600_000;
    if (d.ankiOpen() || (needed && await d.openAnki())) {
      await sync(); // reviews done on the phone
      let changed = await deliver(await deliverDeps());
      if (mode === 'scheduled' && ledger.improvementDays[`checked ${localDay(d.now())}`] === undefined) {
        const r = await improve(await ctx());
        for (const n of r.notes) log(n);
        ledger.improvementDays[`checked ${localDay(d.now())}`] = 1;
        d.save();
        changed += r.changed;
        if (r.changed) await deliver(await deliverDeps());
      }
      const early = await beforeExams(api, ledger, examsFrom((await exportSnapshot()).stores.kv), d.now());
      if (early) log(`${early} ${early === 1 ? 'card' : 'cards'} moved to before the exam.`);
      changed += early;
      if (changed) await sync();
      counts = await statusOf(api, ledger);
      ledger.statusAt = d.now();
    } else if (needed) problem ??= 'Anki could not be opened on your Mac. The cards will be added at the next run.';
  } catch (e) {
    if (e instanceof d.stop) log(e.message);
    else problem ??= e instanceof AnkiOffline ? 'Anki is closed or not answering on your Mac. The cards will be added at the next run.' : (e as Error).message;
  }
  d.save();
  await report();
  if (problem) log(problem);
  if (!click) {
    try {
      for (const l of nextToWrite(rows, ledger, examsFrom((await exportSnapshot()).stores.kv))) {
        try { await write(l); } catch (e) { if (e instanceof d.stop) throw e; log((e as Error).message); }
      }
    } catch (e) { log((e as Error).message); }
  }
  if (problem) throw new Error(problem);
}
