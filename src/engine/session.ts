/**
 * Session engine. The app decides what comes next; the student only chose the module.
 *  - due reviews first (spaced repetition), then new questions on the weakest ILOs
 *  - interleaved: avoids the same ILO twice in a row and the same lecture back-to-back
 *  - a wrong answer comes back later in the same session, through another question on the same idea if there is one
 *  - a missed idea is asked first at its subtopic's next review
 *  - ILOs you tend to mix up (engine/confusion.ts) are asked back to back, so you have to tell them apart
 */
import { parseNumber } from './itemText';
import { byModule, db, notifyChange, uid } from '../db';
import type { Attempt, Confidence, Ilo, Item, MarkDetail, SessionRecord } from '../types';
import { estimateMastery } from './mastery';
import { capToExam, endOfToday, isDue, retrievability, review, standing } from './scheduler';
import { dueKeys, groupOf, ideaOf, pointCards, pointOf, joinSubtopics, reviewOrder, takesTurns } from '../learn/points';
import { isQuick } from '../learn/progress';
import { REVIEWS_IN_ANKI } from '../anki';
import { levelFor } from './generate';
import { examDate } from '../plan/store';
import { normalise } from '../ingest/text';
import { confusablePairs } from './confusion';
import { historyOf } from '../sync/reset';
import { cardAfter, freshPicks, gradeOf, groupCard, hasWritten, unreviewed } from '../learn/points';

export const SESSION_TARGET_MS = 15 * 60_000;
export const SESSION_MAX_ITEMS = 24;
const RETRY_GAP = 4;
/** A module review asks a missed point again until it's 50% or better, at most this many times in all that day. */
export const REVIEW_TRIES = 3;

export interface SessionCtx {
  record: SessionRecord;
  served: string[]; // item ids in order
  retry: { itemId: string; after: number }[];
  /** the question now on screen, when it stands in for a missed one on the same idea: a retry, not a fresh answer */
  swapped?: string;
  /** limit the session to some questions (e.g. one lecture's recap) */
  filter?: (i: Item) => boolean;
  /** questions picked to follow one on an ILO you mix up with theirs: item id -> that ILO */
  paired?: Record<string, string>;
  /** questions served after their point went stuck, following a fix-it round: half evidence, back tomorrow */
  reread?: string[];
  /** the question now on screen, when a fix-it round comes before it */
  fix?: string;
  /** a module review: only what's due today, with no time or question limit; it ends when all of it is done */
  review?: boolean;
  /** MCQ practice (engine/daily.ts) */
  quick?: boolean;
  /** module review: answers so far per point */
  tries?: Record<string, number>;
  /** module review: points still to do, the one on screen included */
  left?: number;
  /** module review: stop after this many points (what today's target still asks for, see plan/target.ts toDo) */
  limit?: number;
  /** module review: written questions you haven't met, best first (points.ts newWritten), and how many today still brings in */
  fresh?: Item[];
  freshLeft?: number;
  /** module review once its lectures are finished: it carries on past what's due (openNext) */
  open?: boolean;
}

export async function masteryMap(moduleId: string): Promise<Record<string, number>> {
  const [ilos, items, attempts] = await Promise.all([byModule('ilos', moduleId), byModule('items', moduleId), byModule('attempts', moduleId)]);
  const im = new Map(items.map((i) => [i.id, i]));
  const out: Record<string, number> = {};
  for (const ilo of ilos) out[ilo.id] = estimateMastery(attempts.filter((a) => a.iloIds.includes(ilo.id)), im).value;
  return out;
}

/** Every 5th review question is one of the day's new written ones, while any are left. */
const FRESH_EVERY = 5;
/** Recall an open review brings every topic up to before it turns to unseen questions. */
export const OPEN_RECALL = 0.9;

/**
 * An open review with nothing due: topics never asked, then those you're likeliest to have
 * forgotten on your weakest ILOs, then questions you haven't seen (every 4th a written one). Null when there's nothing left.
 */
export function openNext(items: Item[], ctx: Pick<SessionCtx, 'served' | 'fresh'>, mastery: Record<string, number>, answeredToday: Set<string>, now = new Date()): Item | null {
  const byId = new Map(items.map((i) => [i.id, i])), active = items.filter((i) => i.status === 'active');
  const served = new Set(ctx.served.map((id) => pointOf(byId.get(id) ?? { id })));
  const met = new Set(items.filter((i) => i.seenCount > 0).map(pointOf)), cards = pointCards(items);
  const weak = (i: Item) => (i.iloIds.length ? Math.min(...i.iloIds.map((x) => mastery[x] ?? 0)) : 0.5);
  const jitter = (i: Item) => hashStr(i.id + ctx.served.length);
  const first = (xs: Item[]) => xs.sort((a, b) => weak(a) - weak(b) || reviewOrder(a, b) || jitter(a) - jitter(b))[0];
  const rest = active.filter((i) => !served.has(pointOf(i)) && !answeredToday.has(pointOf(i)));
  const never = first(rest.filter((i) => groupOf(i) && !met.has(pointOf(i))));
  if (never) return never;
  const seen = rest.filter((i) => met.has(pointOf(i))), card = (i: Item) => cards.get(pointOf(i)) ?? i.card;
  const again = first(seen.filter((i) => retrievability(card(i), now) < OPEN_RECALL));
  if (again) return again;
  // by question, not topic: a topic asked already still has others you haven't seen
  const asked = new Set(ctx.served), last = new Set(ctx.served.slice(-2).map((id) => pointOf(byId.get(id) ?? { id })));
  const left = active.filter((i) => i.seenCount === 0 && !asked.has(i.id)), apart = left.filter((i) => !last.has(pointOf(i))), unseen = apart.length ? apart : left;
  const quick = first(unseen.filter(isQuick)), can = new Set(unseen.map((i) => i.id)), written = ctx.fresh?.find((i) => can.has(i.id)) ?? first(unseen.filter((i) => !isQuick(i)));
  return (ctx.served.length % 4 === 3 ? written ?? quick : quick ?? written) ?? null;
}

export async function startSession(moduleId: string, filter?: (i: Item) => boolean, review = false): Promise<SessionCtx> {
  await joinSubtopics(moduleId); // questions that arrived since
  const record: SessionRecord = { id: uid('se_'), moduleId, startedAt: Date.now(), attemptIds: [], masteryBefore: await masteryMap(moduleId) };
  await (await db()).put('sessions', record);
  return { record, served: [], retry: [], filter, review };
}

/**
 * New exam-style questions waiting in mixed review: evidence cards, links between modules, past-paper questions,
 * and context questions (data, calculations, select-all, new scenarios) outside lessons.
 */
export const isNewExamStyle = (it: Item) =>
  it.seenCount === 0 && !it.sectionId &&
  (!!it.evidence || !!it.crossLink || !!it.paper || !!it.data || it.transfer || it.type === 'multi' || it.type === 'number' || it.cacheKey.startsWith('context|'));
/** Every 4th mixed-review question is one of those when any is waiting, so a backlog of due reviews can't starve them. */
export const EXAM_SLOT_EVERY = 4;

/** A point answered under MISSED_UNDER this many times in a row is stuck. */
export const STUCK_AT = 3;

/** An answer under this leaves its idea missed: the next review of its subtopic asks about it. */
export const MISSED_UNDER = 0.6;
const low = (a: Attempt) => a.score < MISSED_UNDER && !a.disputed && !a.elaboration;

/** Stuck points only: point key -> (active question id -> that question's lifetime misses). */
export function stuckPoints(items: Item[], attempts: Attempt[]): Map<string, Map<string, number>> {
  const byItem = new Map<string, Attempt[]>();
  for (const a of attempts) byItem.set(a.itemId, [...(byItem.get(a.itemId) ?? []), a]);
  const groups = new Map<string, Item[]>();
  for (const i of items) groups.set(pointOf(i), [...(groups.get(pointOf(i)) ?? []), i]);
  const out = new Map<string, Map<string, number>>();
  for (const [k, group] of groups) {
    const hist = [...new Map(group.flatMap((i) => historyOf(i, byItem)).map((a) => [a.id, a])).values()].sort((p, q) => p.at - q.at);
    let run = 0;
    for (const a of hist) if (low(a)) run++; else if (!a.disputed && !a.elaboration) run = 0;
    if (run < STUCK_AT) continue;
    out.set(k, new Map(group.filter((i) => i.status === 'active').map((i) => [i.id, historyOf(i, byItem).filter(low).length])));
  }
  return out;
}

/** A missed idea is cleared by this or better on a later review. */
export const CLEARED_AT = 0.5;

/** Missed ideas not yet cleared: idea -> when it was last asked, and the question asked. */
export function missedIdeas(items: Item[], attempts: Attempt[]): Map<string, { at: number; itemId: string }> {
  const byItem = new Map<string, Attempt[]>();
  for (const a of attempts) byItem.set(a.itemId, [...(byItem.get(a.itemId) ?? []), a]);
  const hist = new Map<string, Map<string, { a: Attempt; itemId: string }>>();
  for (const i of items) {
    const h = hist.get(ideaOf(i)) ?? new Map();
    for (const a of historyOf(i, byItem)) if (!h.has(a.id) || i.status === 'active') h.set(a.id, { a, itemId: i.id });
    hist.set(ideaOf(i), h);
  }
  const out = new Map<string, { at: number; itemId: string }>();
  for (const [k, h] of hist) {
    for (const { a, itemId } of [...h.values()].sort((p, q) => p.a.at - q.a.at)) {
      if (a.retry || a.elaboration || a.disputed) continue; // a same-day retry doesn't show it has stuck
      if (a.score < (out.has(k) ? CLEARED_AT : MISSED_UNDER) || (a.hinted && out.has(k))) out.set(k, { at: a.at, itemId });
      else out.delete(k);
    }
  }
  return out;
}

/** Pure selection so it can be unit-tested. */
export function selectNext(
  items: Item[],
  ctx: Pick<SessionCtx, 'served' | 'retry' | 'review' | 'open'>,
  mastery: Record<string, number>,
  fileOf: (it: Item) => string,
  now = new Date(),
  confusable: Map<string, Set<string>> = new Map(),
  stuck: Map<string, Map<string, number>> = new Map(),
  missed: Map<string, { at: number; itemId: string }> = new Map(),
  waiting: Set<string> = new Set(), // topics never reviewed
): Item | null {
  const byId = new Map(items.map((i) => [i.id, i]));
  const n = ctx.served.length;
  const dueBy = ctx.review ? endOfToday(now) : now;
  const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0);
  const lastItems = ctx.served.slice(-2).map((id) => byId.get(id)).filter(Boolean) as Item[];
  const recentIlos = new Set(lastItems.flatMap((i) => i.iloIds));
  const lastFile = lastItems.length ? fileOf(lastItems[lastItems.length - 1]) : '';
  const partnersOf = (it?: Item) => new Set((it?.iloIds ?? []).flatMap((x) => [...(confusable.get(x) ?? [])]));
  const [prev2, prev] = lastItems.length === 2 ? lastItems : [undefined, lastItems[0]];
  // pair the last question with one on an ILO you mix it up with (unless the last two were already a pair)
  const partners = prev && !prev2?.iloIds.some((x) => partnersOf(prev).has(x)) ? partnersOf(prev) : new Set<string>();

  // a stuck point skips its retry: it comes back through its least-missed question, after a fix-it round
  // (in a module review that happens in the same sitting, since the review isn't done until the point is)
  const retryItem = (r: { itemId: string }): Item | undefined => {
    const it = byId.get(r.itemId);
    if (it?.status !== 'active') return undefined;
    const misses = stuck.get(pointOf(it));
    if (misses && !ctx.review) return undefined;
    // another question on the same idea if there is one: the least missed when stuck, else the least practised
    const others = items.filter((x) => x.status === 'active' && x.id !== it.id && ideaOf(x) === ideaOf(it));
    return others.sort((a, b) => (ctx.review ? Number(isQuick(b)) - Number(isQuick(a)) : 0) || (misses?.get(a.id) ?? 0) - (misses?.get(b.id) ?? 0) || a.seenCount - b.seenCount)[0] ?? it;
  };
  const retries = ctx.retry.map((r) => ({ after: r.after, it: retryItem(r) })).filter((r) => !!r.it) as { after: number; it: Item }[];
  const ready = retries.find((r) => r.after <= n)?.it;
  if (ready && (!ready.iloIds.some((x) => recentIlos.has(x)) || items.length < 4)) return ready;

  // one question per point a session; a point you've answered offers only its least-answered question (they take turns)
  const served = new Set(ctx.served.map((id) => (byId.get(id) ? pointOf(byId.get(id)!) : id)));
  const answered = new Set(items.filter((i) => i.seenCount > 0).map(pointOf));
  // a missed idea comes first, the one waiting longest, through a different question if it has one
  const focus = new Map<string, string>();
  for (const it of items) {
    const k = ideaOf(it), g = pointOf(it), m = missed.get(k), f = focus.get(g);
    if (it.status === 'active' && m && (!f || m.at < missed.get(f)!.at)) focus.set(g, k);
  }
  const offIdea = (x: Item) => { const f = focus.get(pointOf(x)); return !f ? 0 : ideaOf(x) !== f ? 2 : missed.get(f)!.itemId === x.id ? 1 : 0; };
  const turn = new Map<string, Item>();
  for (const it of items) {
    const g = groupOf(it);
    if (!g || it.status !== 'active') continue;
    const t = turn.get(g);
    const miss = (x: Item) => stuck.get(g)?.get(x.id) ?? 0; // a stuck point asks its least-missed question
    if (!t || ((ctx.review ? Number(takesTurns(t)) - Number(takesTurns(it)) : 0) || offIdea(it) - offIdea(t) || miss(it) - miss(t) || it.seenCount - t.seenCount || hashStr(it.id + n) - hashStr(t.id + n)) < 0) turn.set(g, it);
  }
  const cards = pointCards(items);
  const examSlot = (n + 1) % EXAM_SLOT_EVERY === 0;
  let best: Item | null = null;
  let bestScore = -Infinity;
  for (const it of items) {
    if (it.status !== 'active' || served.has(pointOf(it))) continue;
    const g = groupOf(it);
    if (g && answered.has(g) && turn.get(g) !== it) continue;
    const never = waiting.has(pointOf(it)), early = !!ctx.open && never; // an unlimited review doesn't wait for its date, which can fall after the exam
    if (ctx.review && !(answered.has(pointOf(it)) && (early || isDue(cards.get(pointOf(it)) ?? it.card, dueBy)))) continue;
    // (a question matched to no ILO, e.g. some past-paper ones, counts as middling, not as never-pick)
    const m = it.iloIds.length ? Math.min(...it.iloIds.map((x) => mastery[x] ?? 0)) : 0.5;
    let s: number;
    if (answered.has(pointOf(it))) {
      const card = cards.get(pointOf(it)) ?? it.card; // the point's schedule
      if (!early && !isDue(card, dueBy)) s = 0.1; // filler only
      // a module review's day is limited: topics never reviewed, then what you got wrong, then your weakest ILOs
      else if (ctx.review) s = 3 + (never ? 11 : 0) + (focus.has(pointOf(it)) ? 6 : 0) + (1 - m) * 2 + (1 - retrievability(card, now)) + (isDue(card, dayStart) ? 1 : 0);
      else s = 3 + (1 - retrievability(card, now)) * 2 + (isDue(card, dayStart) ? 3 : 0); // the backlog (due before today) first
    } else {
      s = 2 + (1 - m) * 1.5;
      if (it.level !== levelFor(m)) s -= 1;
    }
    if (it.iloIds.some((x) => recentIlos.has(x))) s -= 2;
    if (s > 0.5 && it.iloIds.some((x) => partners.has(x))) s += 2.5; // anything but a not-due filler
    if (fileOf(it) === lastFile) s -= 0.75;
    if (examSlot && isNewExamStyle(it)) s += 10;
    // small deterministic jitter so ties don't always resolve the same way
    s += (hashStr(it.id + n) % 100) / 1000;
    if (s > bestScore) {
      bestScore = s;
      best = it;
    }
  }
  if (ctx.review) return best ?? retries[0]?.it ?? null; // nothing else due: don't wait out a retry's gap
  if (best && bestScore <= 0.2 && n >= 6) return null; // only not-due repeats left: end rather than over-drill
  return best;
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export async function nextItem(ctx: SessionCtx): Promise<Item | null> {
  if (REVIEWS_IN_ANKI && ctx.review) return null;
  const moduleId = ctx.record.moduleId;
  if (!ctx.review && ctx.served.length >= SESSION_MAX_ITEMS) return null;
  if (!ctx.review && Date.now() - ctx.record.startedAt >= SESSION_TARGET_MS && ctx.served.length > 0) return null;
  const [all, mastery, attempts] = await Promise.all([byModule('items', moduleId), masteryMap(moduleId), byModule('attempts', moduleId)]);
  let items = ctx.filter ? all.filter(ctx.filter) : all;
  const room = (ctx.limit ?? Infinity) - Object.keys(ctx.tries ?? {}).length;
  if (room <= 0) { // only the misses still to be asked again
    const again = new Set(ctx.retry.map((r) => pointOf(all.find((x) => x.id === r.itemId) ?? { id: r.itemId })));
    items = items.filter((i) => again.has(pointOf(i)));
  }
  const confusable = confusablePairs(attempts, all);
  const stuck = stuckPoints(all, attempts);
  const missed = missedIdeas(all, attempts);
  const never = ctx.review ? unreviewed(all, attempts) : undefined;
  let it = selectNext(items, ctx, mastery, (i) => i.source.fileName, new Date(), confusable, stuck, missed, never);
  if (ctx.review && room > 0) {
    const asked = new Set(ctx.served.map((id) => pointOf(all.find((x) => x.id === id) ?? { id }))), today = new Date().setHours(0, 0, 0, 0);
    const answeredToday = new Set(attempts.filter((a) => a.at >= today).map((a) => pointOf(all.find((x) => x.id === a.itemId) ?? { id: a.itemId })));
    const unseen = new Map(all.filter((x) => x.status === 'active' && x.seenCount === 0).map((x) => [x.id, x]));
    const pool = freshPicks((ctx.fresh ?? []).flatMap((f) => unseen.get(f.id) ?? []), new Set([...asked, ...answeredToday]), Infinity), picks = pool.slice(0, ctx.freshLeft ?? 0), now = it;
    const slot = (ctx.served.length + 1) % FRESH_EVERY === 0;
    // a waiting topic with a new written question planned today is asked through it, so each topic is one of the day's number
    const fresh = (now && picks.find((f) => pointOf(f) === pointOf(now))) ?? (!it || slot ? picks[0] : undefined);
    if (fresh) { it = all.find((x) => x.id === fresh.id)!; ctx.freshLeft!--; }
    // lectures finished and every topic reviewed once: new written questions have no daily limit, each in place of a waiting topic's usual question
    else if (it && ctx.open && slot && !items.some((i) => i.status === 'active' && never!.has(pointOf(i)) && !asked.has(pointOf(i)))) {
      const due = dueKeys(items, endOfToday());
      it = pool.find((f) => due.has(pointOf(f))) ?? it;
    }
    else if (!it && ctx.open) it = openNext(items, ctx, mastery, answeredToday);
  }
  if (it) {
    const point = pointOf(it);
    ctx.fix = stuck.has(point) && !ctx.reread?.some((id) => pointOf(all.find((x) => x.id === id) ?? { id }) === point) ? it.id : undefined; // one fix-it round a point
    if (ctx.fix) (ctx.reread ??= []).push(it.id);
    const prev = all.find((x) => x.id === ctx.served[ctx.served.length - 1]);
    const partner = prev?.iloIds.find((x) => it.iloIds.some((y) => confusable.get(y)?.has(x)));
    if (partner) (ctx.paired ??= {})[it.id] = partner;
    const now = it, missOf = (r: { itemId: string }) => all.find((x) => x.id === r.itemId) ?? now;
    ctx.swapped = ctx.retry.some((r) => r.itemId !== it.id && ideaOf(missOf(r)) === ideaOf(it)) ? it.id : undefined;
    ctx.retry = ctx.retry.filter((r) => ideaOf(missOf(r)) !== ideaOf(it) && !(ctx.review && pointOf(missOf(r)) === point));
    if (ctx.review) {
      const open = dueKeys(items, endOfToday());
      ctx.left = Math.min(open.size + (ctx.freshLeft ?? 0), Math.max(0, room)) + ctx.retry.length + (open.has(point) ? 0 : 1);
    }
    ctx.served.push(it.id);
  }
  return it;
}

/** How many questions this session would ask after the one on screen, up to `max`: picked on a copy, so the session itself doesn't move. */
export async function askable(ctx: SessionCtx, max: number): Promise<number> {
  const copy: SessionCtx = { ...ctx, served: [...ctx.served], reread: [...(ctx.reread ?? [])], paired: { ...ctx.paired } };
  if (ctx.review) max = Math.min(max, (ctx.left ?? 1) - 1); // left already keeps to the day's limit
  let n = 0;
  while (n < max && await nextItem(copy)) n++;
  return n;
}

/** Module review: what is still to do, from what's stored now (answering a point moves it past today). */
export async function reviewLeft(ctx: SessionCtx): Promise<number> {
  const items = (await byModule('items', ctx.record.moduleId)).filter(ctx.filter ?? (() => true));
  return Math.min(dueKeys(items, endOfToday()).size + (ctx.freshLeft ?? 0), Math.max(0, (ctx.limit ?? Infinity) - Object.keys(ctx.tries ?? {}).length));
}

// ---------------- marking (local, free) ----------------

function lev(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/** Parts of a term that a letter or two turns into a different one. */
const LOOKALIKES = [['endo', 'exo'], ['homo', 'hemi'], ['hyper', 'hypo'], ['intra', 'inter'], ['para', 'peri'], ['philic', 'phobic'], ['nucleoside', 'nucleotide'], ['phosphatase', 'phosphate']];
/** Close in spelling but another term: a different number (5' and 3', eIF4A and eIF4E, polymerase I and II), a different first letter (expression, repression), or a lookalike part. */
function otherTerm(a: string, b: string): boolean {
  const numbers = (s: string) => String(s.match(/\d+(?:[a-z]\b)?|\b(?:i{1,3}|iv|vi{0,3}|ix|x)\b/g));
  if (numbers(a) !== numbers(b)) return true;
  const split = (s: string) => s.split(/[\s-]+/);
  const [p, q] = split(a).length === split(b).length ? [split(a), split(b)] : [[a], [b]];
  const swaps = (x: string, y: string, w: string, v: string) => w.includes(x) && !w.includes(y) && v.includes(y) && !v.includes(x);
  return p.some((w, i) => w[0] !== q[i][0] || LOOKALIKES.some(([x, y]) => swaps(x, y, w, q[i]) || swaps(y, x, w, q[i])));
}

export function markCloze(it: Item, response: string): MarkDetail {
  const r = normalise(response).replace(/[^\w\s'-]/g, '');
  const accepted = [it.answer, ...it.acceptedAnswers].map((x) => normalise(x).replace(/[^\w\s'-]/g, '')).filter(Boolean);
  const exact = accepted.includes(r);
  const near = !exact && accepted.some((a) => a.length >= 5 && lev(a, r) <= (a.length >= 10 ? 2 : 1) && !otherTerm(a, r));
  return {
    by: 'auto',
    score: exact || near ? 1 : 0,
    reasoning: exact ? 'Matches the term in the lecture.' : near ? `Accepted as a spelling variant of "${it.answer}".` : `The lecture's term is "${it.answer}".`,
  };
}

/** Fraction of adjacent pairs placed in the right relative order. */
export function markOrder(it: Item, order: string[]): MarkDetail {
  const pos = new Map(it.steps.map((s, i) => [s, i]));
  let good = 0;
  for (let i = 0; i + 1 < order.length; i++) if ((pos.get(order[i]) ?? 0) < (pos.get(order[i + 1]) ?? 0)) good++;
  const allRight = order.every((s, i) => it.steps[i] === s);
  const score = allRight ? 1 : good / Math.max(1, order.length - 1);
  return { by: 'auto', score: allRight ? 1 : Math.round(score * 100) / 100 * 0.8, reasoning: allRight ? 'All steps in the right order.' : `${good} of ${order.length - 1} neighbouring pairs in the right order.` };
}

/**
 * The exam's rule for tick boxes: a right tick adds 1 ÷ the number of right options, a wrong one takes off 1 ÷ the number
 * of wrong options. So ticking everything is 0, like a blank, and only wrong ticks go below zero.
 */
export function tickScore(right: number[], options: number, picks: number[]): number {
  if (!right.length) return 0;
  const hits = picks.filter((p) => right.includes(p)).length;
  return hits / right.length - (picks.length > hits ? (picks.length - hits) / (options - right.length) : 0);
}

/** Select all that apply, by the exam's rule but never below zero, which the review schedule has no use for. */
export function markMulti(it: Item, picks: number[]): MarkDetail {
  const right = it.correctIndices ?? [];
  const hits = picks.filter((p) => right.includes(p)).length;
  const wrong = picks.length - hits;
  const score = Math.max(0, tickScore(right, it.options.length, picks));
  return {
    by: 'auto',
    score: Math.round(score * 100) / 100,
    reasoning: `${hits} of ${right.length} right${wrong ? `, ${wrong} wrong (each wrong tick costs ${(1 / (it.options.length - right.length)).toFixed(2)} of a mark, like the exam)` : ''}.`,
  };
}


/** A calculation: right if within the tolerance (at least half the last decimal place the answer is given to). */
export function markNumber(it: Item, response: string): MarkDetail {
  const want = parseNumber(it.answer);
  const got = parseNumber(response);
  if (want === null) return { by: 'auto', score: 0, reasoning: `The answer is ${it.answer}.` };
  if (got === null) return { by: 'auto', score: 0, reasoning: `No number found in your answer. The answer is ${it.answer}.` };
  const decimals = (it.answer.match(/\.(\d+)/)?.[1].length ?? 0);
  const halfUnit = /e|10\^/i.test(it.answer) ? Math.abs(want) * 0.005 : 0.5 * 10 ** -decimals;
  const tol = Math.max(it.tolerance ?? 0, halfUnit, Math.abs(want) * 1e-9);
  const ok = Math.abs(got - want) <= tol;
  return { by: 'auto', score: ok ? 1 : 0, reasoning: ok ? `Right: ${it.answer}.` : `You got ${got}; the answer is ${it.answer}.` };
}

export function markMcq(it: Item, choice: number): MarkDetail {
  return { by: 'auto', score: choice === it.correctIndex ? 1 : 0, reasoning: it.distractorWhy[choice] ?? '' };
}

// ---------------- recording ----------------

/**
 * Whether an MCQ practice answer leaves its point's schedule alone (stored as a retry, so syncs and the review target skip it too).
 * A right one only clears a due point that has no written question: picking an answer doesn't show you can write it.
 * A miss brings the point back sooner, once a day, unless its written review is due today anyway.
 */
export function quickHolds(members: Item[], card: Item['card'], score: number, attempts: Attempt[], now = new Date()): boolean {
  if (!members.some((m) => m.seenCount > 0)) return false; // first time met: it gets a schedule
  const due = isDue(card, endOfToday(now));
  if (score >= 0.5) return hasWritten(members) || !due;
  const ids = new Set(members.map((m) => m.id)), start = new Date(now).setHours(0, 0, 0, 0);
  return (hasWritten(members) && due) || attempts.some((a) => ids.has(a.itemId) && a.at >= start && !a.elaboration && a.score < 0.5);
}

/** Answers from this visit: how each set its point's schedule, so a changed mark can set it again from the same start. */
const live = new Map<string, { ctx: SessionCtx; card: Item['card']; cardFor: (a: Attempt) => Item['card'] }>();

export async function recordAttempt(
  ctx: SessionCtx,
  it: Item,
  response: string,
  confidence: Confidence,
  mark: MarkDetail,
  durationMs: number,
  hinted = false,
): Promise<Attempt> {
  hinted ||= !!ctx.reread?.includes(it.id); // answered straight after re-reading the passage: half evidence, like the helper
  const d = await db();
  // a retry is the same session's re-ask of a miss (under 70%): same-day practice, so it neither reschedules the card nor is retried again
  const prev = (await d.getAllFromIndex('attempts', 'byItem', it.id)).filter((a) => !a.elaboration).sort((a, b) => b.at - a.at)[0];
  // (a module review re-asks by point, maybe through a different question, so it counts its own tries)
  const point = pointOf(it);
  const tries = ctx.tries?.[point] ?? 0;
  const fresh = (await d.get('items', it.id)) ?? it;
  // the other questions on its point share its schedule: the answer moves the point's schedule (its most-answered question's)
  const g = groupOf(fresh);
  const siblings = g ? (await byModule('items', fresh.moduleId)).filter((i) => groupOf(i) === g && i.id !== fresh.id) : [];
  const members = [fresh, ...siblings];
  const base = members.reduce((a, b) => (b.seenCount > a.seenCount ? b : a)).card;
  const isRetry = ctx.quick ? quickHolds(members, base, mark.score, await byModule('attempts', it.moduleId)) : ctx.review ? tries > 0 : ctx.swapped === it.id || !!prev && prev.sessionId === ctx.record.id && prev.score < 0.7 && !prev.retry;
  const attempt: Attempt = {
    id: uid('at_'),
    itemId: it.id,
    moduleId: it.moduleId,
    iloIds: it.iloIds,
    sessionId: ctx.record.id,
    at: Date.now(),
    confidence,
    unrated: true,
    response,
    score: mark.score,
    firstExposure: it.seenCount === 0,
    transfer: it.transfer,
    level: it.level,
    durationMs,
    mark,
    ...(hinted ? { hinted: true } : {}),
    ...(isRetry ? { retry: true } : {}),
    ...(ctx.quick ? { quick: true } : {}),
    ...(ctx.review && fresh.seenCount === 0 ? { extra: true } : {}),
  };
  const exam = await examDate(fresh.moduleId); // awaited before the transaction opens
  const byItem = new Map<string, Attempt[]>();
  if (hasWritten(members)) for (const a of [...(await byModule('attempts', fresh.moduleId)), attempt]) if (!a.elaboration) byItem.set(a.itemId, [...(byItem.get(a.itemId) ?? []), a]);
  const fixed = ctx.fix === it.id;
  const cardFor = (given: Attempt) => {
    const a = standing(given);
    if (byItem.size) byItem.set(it.id, byItem.get(it.id)!.map((x) => (x.id === a.id ? a : x)));
    let card = isRetry ? base : byItem.size ? cardAfter(fresh, members, byItem, a, base, exam) : review(base, a.score, confidence, new Date(a.at), hinted, !!fresh.core, exam);
    if (ctx.quick && !isRetry && a.score < 0.5 && members.some((m) => m.seenCount > 0) && new Date(base.due) < new Date(card.due)) card = { ...card, due: base.due }; // a miss never puts a review off
    if (fixed) { // after a fix-it round the point comes back tomorrow, to check it stuck
      const tomorrow = new Date(a.at); tomorrow.setHours(24, 0, 0, 0);
      if (new Date(card.due) > tomorrow) card = { ...card, due: tomorrow };
    }
    return card;
  };
  const card = cardFor(attempt);
  const updated: Item = { ...fresh, card, seenCount: fresh.seenCount + 1 };
  const tx = d.transaction(['attempts', 'items', 'sessions'], 'readwrite');
  await tx.objectStore('attempts').put(attempt);
  await tx.objectStore('items').put(updated);
  for (const sib of siblings) await tx.objectStore('items').put({ ...sib, card: updated.card });
  ctx.record.attemptIds.push(attempt.id);
  await tx.objectStore('sessions').put(ctx.record);
  await tx.done;
  live.set(attempt.id, { ctx, card, cardFor });
  if (ctx.review) (ctx.tries ??= {})[point] = tries + 1;
  if (mark.score < 0.5 && (ctx.review ? tries + 1 < REVIEW_TRIES : !ctx.reread?.includes(it.id) && !isRetry)) ctx.retry.push({ itemId: it.id, after: ctx.served.length + RETRY_GAP });
  notifyChange();
  return attempt;
}

export async function recordElaboration(ctx: SessionCtx, it: Item, response: string, selfScore: number): Promise<void> {
  const d = await db();
  await d.put('attempts', {
    id: uid('at_'), itemId: it.id, moduleId: it.moduleId, iloIds: it.iloIds, sessionId: ctx.record.id, at: Date.now(),
    confidence: 2, response, score: selfScore, firstExposure: false, transfer: false, level: it.level, durationMs: 0,
    mark: { by: 'self', score: selfScore }, elaboration: true,
  });
}

/** Saves an answer whose mark changed or is disputed. If that changes its FSRS grade, its point's review date follows. */
async function saveMark(next: Attempt): Promise<void> {
  const d = await db(), exam = await examDate(next.moduleId); // awaited before the transaction opens
  const tx = d.transaction(['attempts', 'items'], 'readwrite');
  const attempts = tx.objectStore('attempts'), items = tx.objectStore('items');
  const was = (await attempts.get(next.id)) ?? next, l = live.get(next.id);
  await attempts.put(next);
  if (!next.retry && gradeOf(was) !== gradeOf(next)) {
    const all = await items.index('byModule').getAll(next.moduleId), it = all.find((i) => i.id === next.itemId);
    const members = it ? all.filter((i) => pointOf(i) === pointOf(it)) : [];
    if (it) {
      const had = members.reduce((a, b) => (b.seenCount > a.seenCount ? b : a)).card;
      let card: Item['card'];
      if (l && +new Date(had.due) === +new Date(l.card.due) && had.reps === l.card.reps) card = l.card = l.cardFor(next);
      else { // the point has moved on since (or the app was reopened): work it out from all its answers
        const byItem = new Map<string, Attempt[]>();
        for (const a of await attempts.index('byModule').getAll(next.moduleId)) if (!a.elaboration) byItem.set(a.itemId, [...(byItem.get(a.itemId) ?? []), a]);
        card = capToExam(groupCard(members, byItem), exam, pointOf(it));
      }
      for (const m of members) await items.put({ ...m, card });
    }
  }
  await tx.done;
  if (l && standing(next).score >= 0.5) l.ctx.retry = l.ctx.retry.filter((r) => r.itemId !== next.itemId); // no longer a miss to ask again
  notifyChange();
}

export async function disputeMark(attempt: Attempt, reason: string): Promise<void> {
  const d = await db();
  await d.put('disputes', {
    id: uid('dp_'), attemptId: attempt.id, itemId: attempt.itemId, moduleId: attempt.moduleId, at: Date.now(),
    reason, originalScore: attempt.score, status: 'open',
  });
  await saveMark({ ...attempt, disputed: true });
}

/**
 * A disputed written answer was marked again by the stronger marker: its new mark counts (towards mastery too,
 * so it's no longer set aside as disputed) and sets the review date, and the dispute is accepted if the mark went up.
 */
export async function applyRemark(attempt: Attempt, mark: MarkDetail): Promise<Attempt> {
  const d = await db();
  const updated: Attempt = { ...attempt, score: mark.score, mark, disputed: false, markedAt: Date.now(), firstScore: attempt.firstScore ?? attempt.score };
  await saveMark(updated);
  const open = (await d.getAll('disputes')).filter((x) => x.attemptId === attempt.id && x.status === 'open');
  if (mark.score > attempt.score) for (const x of open) await d.put('disputes', { ...x, status: 'accepted' });
  notifyChange();
  return updated;
}

export interface SessionSummary {
  answered: number;
  correct: number;
  minutes: number;
  changes: { ilo: Ilo; before: number; after: number }[];
  nextDue: Date | null;
}

export async function endSession(ctx: SessionCtx): Promise<SessionSummary> {
  const d = await db();
  const moduleId = ctx.record.moduleId;
  const after = await masteryMap(moduleId);
  ctx.record.endedAt = Date.now();
  ctx.record.masteryAfter = after;
  await d.put('sessions', ctx.record);
  const attempts = (await Promise.all(ctx.record.attemptIds.map((id) => d.get('attempts', id)))).filter(Boolean) as Attempt[];
  const ilos = await byModule('ilos', moduleId);
  const changes = ilos
    .map((ilo) => ({ ilo, before: ctx.record.masteryBefore[ilo.id] ?? 0, after: after[ilo.id] ?? 0 }))
    .filter((c) => Math.abs(c.after - c.before) >= 0.01)
    .sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before));
  const items = await byModule('items', moduleId);
  const due = items.filter((i) => i.seenCount > 0 && i.status === 'active').map((i) => new Date(i.card.due).getTime());
  return {
    answered: attempts.length,
    correct: attempts.filter((a) => a.score >= 0.7).length,
    minutes: Math.max(1, Math.round((ctx.record.endedAt - ctx.record.startedAt) / 60_000)),
    changes,
    nextDue: due.length ? new Date(Math.min(...due)) : null,
  };
}
