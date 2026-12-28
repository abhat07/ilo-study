/**
 * MCQ practice: one paper a day for each module, like Section 1 of its exam: 20 tick-box questions written for it
 * (learn/examStock.ts), with nothing marked until you finish. No XP: the mark brings an animal instead (valley/state.ts).
 *
 * Record per paper, synced: mcq:<paper id> DailyPaper. (`at` never changes and `upd` grows, so sync keeps the latest copy.)
 * A paper id is <YYYY-MM-DD>:<module id>; the first day's was one mixed paper, <YYYY-MM-DD>.
 * What an answer does to the review schedule is in quickHolds (session.ts).
 */
import type { Item, MarkDetail, Module } from '../types';
import { db, sortedModules } from '../db';
import { reachedPoints } from '../learn/examStock';
import { pointOf, reviewable } from '../learn/points';
import { daysToExam } from '../plan/deadline';
import { examDate } from '../plan/store';
import { checkWord } from './marking';
import { endSession, markCloze, markNumber, markOrder, recordAttempt, startSession, tickScore, type SessionCtx } from './session';
import { dayKey } from './streak';

export const PAPER_PREFIX = 'mcq:';
export const PAPER_SIZE = 20;
/** How many have ONE, TWO and THREE right options, about as in the real papers (while there are enough of each). */
export const PAPER_MIX = [8, 8, 4];
/** Days before a question can be in a paper again: sooner, you'd be remembering the answer. */
export const REST_DAYS = 7;

export const paperId = (now: number, moduleId: string) => `${dayKey(now)}:${moduleId}`;
export const dayOf = (id: string) => id.slice(0, 10);
export const moduleOf = (id: string): string | undefined => id.slice(11) || undefined;
/** The marks that bring a better reward. */
export const TIERS = [60, 70, 80, 90, 100];
/** How long finishing waits for the AI to check a typed word before the app's own mark stands. */
const WORD_WAIT_MS = 8000;

/** Ticks (option indexes), a typed word or number, or steps in order. */
export type Answer = number[] | string | string[];
/** `exam`: what it adds to the paper, below zero for wrong ticks. `mark.score` is the same but never below zero, for the review schedule. */
export interface PaperMark { exam: number; mark: MarkDetail; why?: string }
export interface DailyPaper { at: number; upd: number; ids: string[]; ans: Record<string, Answer>; ms: Record<string, number>; checked?: string[]; done?: number; marks?: Record<string, PaperMark>; pct?: number }

export const isTick = (i: Item) => i.type === 'mcq' || i.type === 'multi';
export const rightOf = (i: Item): number[] => (i.type === 'mcq' ? [i.correctIndex] : i.correctIndices ?? []);
export const answered = (a?: Answer) => !!a && a.length > 0 && (typeof a !== 'string' || !!a.trim());
export const tierOf = (pct: number) => TIERS.filter((t) => pct >= t).at(-1) ?? 0;
/** What a module's paper can be made from: its exam questions on subtopics you've answered, rested since their last paper. Never review's, which you know and are easier. */
export function paperPool(items: Item[], canAsk: (i: Item) => boolean, past: DailyPaper[], moduleId: string, now = Date.now()): Item[] {
  const reached = reachedPoints(items), recent = new Set(past.filter((p) => p.at > now - REST_DAYS * 86_400_000).flatMap((p) => p.ids));
  return items.filter((i) => i.status === 'exam' && i.moduleId === moduleId && !recent.has(i.id) && reached.has(pointOf(i)) && canAsk(i));
}
/** What a right tick adds and a wrong one takes off. */
export const tickValues = (i: Item) => { const n = rightOf(i).length; return { right: 1 / n, wrong: 1 / (i.options.length - n) }; };

/** A paper's questions, at random: never-used ones first, in the exam's mix, one per subtopic while there are enough. Fewer than PAPER_SIZE means there is no paper yet. */
export function pickPaper(pool: Item[], past: DailyPaper[], random = Math.random): Item[] {
  const used = new Set(past.flatMap((p) => p.ids));
  const ranked = pool.map((i) => ({ i, used: Number(used.has(i.id)), mix: random() })).sort((a, b) => a.used - b.used || a.mix - b.mix).map((r) => r.i);
  const out = new Set<Item>(), points = new Set<string>();
  const take = (list: Item[], upTo: number, repeats: boolean) => {
    for (const i of list) if (out.size < upTo && !out.has(i) && (repeats || !points.has(pointOf(i)))) { out.add(i); points.add(pointOf(i)); }
  };
  PAPER_MIX.forEach((n, k) => take(ranked.filter((i) => !used.has(i.id) && rightOf(i).length === k + 1), out.size + n, false));
  take(ranked, PAPER_SIZE, false); take(ranked, PAPER_SIZE, true);
  return [...out].map((i) => ({ i, mix: random() })).sort((a, b) => a.mix - b.mix).map((r) => r.i);
}

/** A question's mark. A blank is 0; only ticks can lose marks. */
export function markAnswer(i: Item, a?: Answer): PaperMark {
  if (!answered(a)) return { exam: 0, mark: { by: 'auto', score: 0, reasoning: 'Left blank.' } };
  if (isTick(i)) {
    const picks = a as number[], right = rightOf(i), exam = tickScore(right, i.options.length, picks), hits = picks.filter((p) => right.includes(p)).length;
    return { exam, mark: { by: 'auto', score: Math.max(0, Math.round(exam * 100) / 100), reasoning: `${hits} of ${right.length} right${picks.length > hits ? `, ${picks.length - hits} wrong` : ''}.` } };
  }
  const mark = i.type === 'order' ? markOrder(i, a as string[]) : i.type === 'number' ? markNumber(i, a as string) : markCloze(i, a as string);
  return { exam: mark.score, mark };
}

/** The final mark, to one decimal place and never below 0. */
export const percent = (marks: PaperMark[]) => (marks.length ? Math.max(0, Math.round(marks.reduce((s, m) => s + m.exam, 0) / marks.length * 1000) / 10) : 0);

/** The answer in words, as review stores it. */
export const answerText = (i: Item, a?: Answer): string =>
  !answered(a) ? '' : isTick(i) ? (a as number[]).map((p) => i.options[p]).join('; ') : i.type === 'order' ? JSON.stringify(a) : (a as string).trim();

export async function papers(): Promise<{ id: string; p: DailyPaper }[]> {
  const d = await db(), range = IDBKeyRange.bound(PAPER_PREFIX, PAPER_PREFIX + '\uffff');
  const [keys, recs] = await Promise.all([d.getAllKeys('kv', range), d.getAll('kv', range)]);
  return keys.map((k, i) => ({ id: String(k).slice(PAPER_PREFIX.length), p: recs[i] as DailyPaper }));
}
export const paperFor = async (id: string) => (await (await db()).get('kv', PAPER_PREFIX + id)) as DailyPaper | undefined;

export interface TodayPaper { id: string; m: Module; p?: DailyPaper; /** questions it could be made from */ ready: number }
/** Today's paper for each module whose exam isn't over, soonest exam first. */
export async function todaysPapers(now = Date.now()): Promise<TodayPaper[]> {
  const [canAsk, items, all, mods] = await Promise.all([reviewable(), db().then((d) => d.getAll('items')), papers(), sortedModules()]);
  const rows = await Promise.all(mods.map(async (m) => ({ id: paperId(now, m.id), m, left: daysToExam(await examDate(m.id)), p: all.find((x) => x.id === paperId(now, m.id))?.p, ready: paperPool(items, canAsk, all.map((x) => x.p), m.id, now).length })));
  return rows.filter((r) => r.left >= 0).sort((a, b) => (a.left < b.left ? -1 : a.left > b.left ? 1 : 0)).map(({ left: _, ...r }) => r);
}

/** Changes a paper unless it is finished, in one transaction so two tabs can't undo each other's. Returns what is saved. */
async function change<T extends DailyPaper | undefined>(id: string, fn: (p?: DailyPaper) => T): Promise<DailyPaper | T> {
  const tx = (await db()).transaction('kv', 'readwrite'), old = (await tx.store.get(PAPER_PREFIX + id)) as DailyPaper | undefined;
  const p = old?.done ? old : fn(old);
  if (p && p !== old) await tx.store.put(p, PAPER_PREFIX + id);
  await tx.done;
  return p;
}

/** A module's paper for today, chosen the first time you start it. Nothing if too few questions are ready. */
export async function startPaper(moduleId: string, now = Date.now()): Promise<DailyPaper | undefined> {
  const id = paperId(now, moduleId), saved = await paperFor(id);
  if (saved) return saved;
  const [canAsk, items, all] = await Promise.all([reviewable(), db().then((d) => d.getAll('items')), papers()]);
  const past = all.map((x) => x.p), picked = pickPaper(paperPool(items, canAsk, past, moduleId, now), past);
  if (picked.length < PAPER_SIZE) return undefined;
  return change(id, (old) => old ?? { at: now, upd: now, ids: picked.map((i) => i.id), ans: {}, ms: {} });
}

/** Nothing is saved for a paper that hasn't been started. */
export const saveAnswers = (id: string, ans: DailyPaper['ans'], ms: DailyPaper['ms'], checked: string[] = []) => change(id, (old) => {
  if (!old) return old;
  // A checked answer cannot be changed by another open tab or an older save.
  const next = { ...ans };
  for (const key of old.checked ?? []) if (old.ans[key] !== undefined) next[key] = old.ans[key];
  const locked = [...new Set([...(old.checked ?? []), ...checked.filter((key) => old.ids.includes(key) && answered(next[key]))])];
  return { ...old, ans: next, ms, checked: locked, upd: Date.now() };
});

export async function paperItems(p: DailyPaper): Promise<Item[]> {
  const d = await db();
  return (await Promise.all(p.ids.map((id) => d.get('items', id)))).filter((i): i is Item => !!i);
}

/** Marks the whole paper once. A typed word the app doesn't know goes to the AI, if it is on. Call logPaper after it. */
export async function finishPaper(id: string): Promise<DailyPaper> {
  const p = (await paperFor(id))!;
  if (p.done) return p;
  const items = await paperItems(p);
  const rows = await Promise.all(items.map(async (i): Promise<[string, PaperMark]> => {
    const m = markAnswer(i, p.ans[i.id]), text = answerText(i, p.ans[i.id]);
    const ai = await Promise.race([checkWord(i, text, m.mark), new Promise<null>((r) => { if (i.type === 'cloze') setTimeout(r, WORD_WAIT_MS, null); })]);
    return [i.id, ai ? { exam: ai.mark.score, mark: ai.mark, ...(ai.why ? { why: ai.why } : {}) } : m];
  }));
  const now = Date.now();
  return change(id, () => ({ ...p, upd: now, done: now, marks: Object.fromEntries(rows), pct: percent(rows.map(([, m]) => m)) }));
}

const logging = new Map<string, Promise<void>>();
/** Records a finished paper's answers for review. Skips those already recorded, so one cut short is completed next time it is opened. */
export function logPaper(id: string): Promise<void> {
  const run = logging.get(id) ?? (async () => {
    const p = await paperFor(id);
    if (!p?.done || !p.marks) return;
    const had = new Set((await (await db()).getAll('attempts')).filter((a) => a.quick && a.at >= p.done!).map((a) => a.itemId));
    const ctxs = new Map<string, SessionCtx>();
    for (const i of await paperItems(p)) {
      if (had.has(i.id) || !p.marks[i.id]) continue;
      let ctx = ctxs.get(i.moduleId);
      if (!ctx) { ctx = { ...await startSession(i.moduleId), quick: true }; ctxs.set(i.moduleId, ctx); }
      const text = answerText(i, p.ans[i.id]);
      await recordAttempt(ctx, i, text, text ? 3 : 1, p.marks[i.id].mark, p.ms[i.id] ?? 0);
    }
    for (const ctx of ctxs.values()) await endSession(ctx);
  })().finally(() => logging.delete(id));
  logging.set(id, run);
  return run;
}
