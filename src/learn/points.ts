/**
 * Review by point, not by question. The write-ahead computer (subscription) groups one ILO's questions at a time
 * by the point they test; a group shares one review schedule (the same card on every question in it), and each
 * time the point comes due you get its least-answered question, so the questions rotate. Questions on an ILO with a
 * lesson join one of the lesson's subtopics (joinSubtopics). A question in no group is its own point, as are past-paper ones.
 */
import { byModule, db, notifyChange } from '../db';
import { callJSON, RefusedError } from '../ai/client';
import { clearGaps, noteGap, waiting } from './gaps';
import { capToExam, gradeFor, isDue, newCard, replayCard, review, standing } from '../engine/scheduler';
import { daysToExam, midnight } from '../plan/deadline';
import { examDate, fastPass } from '../plan/store';
import { closingQuestions, isFolded, isQuick, latestScores, lectureState, lessonSections, liveItems, readToOf } from './progress';
import { sectionsOf } from './lectures';
import { historyOf } from '../sync/reset';
import type { Attempt, Item, Lecture, LearnSection } from '../types';
import { REVIEWS_IN_ANKI } from '../anki';

type Keyed = Pick<Item, 'id' | 'point' | 'sectionId' | 'pointIndex'>;
/** Neighbouring lesson steps reviewed on one schedule (about a third of the reviews of one per step). */
export const STEPS_PER_REVIEW = 3;
/** A question's lesson step, stored on context questions outside the lesson (the group is worked out from it). */
export const stepKey = (sectionId: string, k: number) => `st_${sectionId}_${k}`;
const stepGroup = (sectionId: string, k: number) => `sg_${sectionId}_${Math.floor(k / STEPS_PER_REVIEW)}`;
/** The group a question is reviewed with: about 3 neighbouring lesson steps' questions are one; otherwise the computer's group. */
export function groupOf(i: Keyed): string | undefined {
  if (i.sectionId && (i.pointIndex ?? -1) >= 0) return stepGroup(i.sectionId, i.pointIndex!);
  if (i.point?.startsWith('st_')) { const j = i.point.lastIndexOf('_'); return stepGroup(i.point.slice(3, j), Number(i.point.slice(j + 1))); }
  return i.point;
}
/** The point a question reviews (itself when it isn't grouped). */
export const pointOf = (i: Keyed) => groupOf(i) ?? i.id;

/** The one idea a question tests: its lesson step, or its point when it has no step. */
export const ideaOf = (i: Keyed) => (i.sectionId && (i.pointIndex ?? -1) >= 0 ? stepKey(i.sectionId, i.pointIndex!) : i.point ?? i.id);

/** Each point's schedule: its most-answered question's card (a group's cards agree once they've been answered or synced). */
export function pointCards(items: Item[]): Map<string, Item['card']> {
  const best = new Map<string, Item>();
  for (const i of items) { const k = pointOf(i), b = best.get(k); if (!b || i.seenCount > b.seenCount) best.set(k, i); }
  return new Map([...best].map(([k, i]) => [k, i.card]));
}

/** Points you've answered that are due at `at`: each counted once, however many questions it has. */
export function dueKeys(items: Item[], at: Date = new Date()): Set<string> {
  if (REVIEWS_IN_ANKI) return new Set();
  const answered = new Set(items.filter((i) => i.seenCount > 0).map(pointOf));
  const cards = pointCards(items);
  return new Set(items.filter((i) => i.status === 'active' && answered.has(pointOf(i)) && isDue(cards.get(pointOf(i))!, at)).map(pointOf));
}

/** Lessons written before this had a link-back question after every step; only every 3rd stays in the lesson. */
const LINKBACK_CUTOFF = Date.UTC(2026, 11, 7, 18);
/** An older lesson's link-back that is now asked in review with its step instead of in the lesson. */
export const movedLinkBack = (i: Pick<Item, 'kind' | 'pointIndex' | 'createdAt' | 'sectionId'>) =>
  !!i.sectionId && i.kind === 'link' && (i.pointIndex ?? -1) > 0 && i.pointIndex! % 3 !== 0 && i.createdAt < LINKBACK_CUTOFF;

/** The answers that set a group's schedule, oldest first. With a written question in the group, its written answers set the
 *  dates: a right quick answer doesn't count before the first written one or on the same day as one, and otherwise counts as
 *  "Fairly sure" at most. Until there is a written answer it counts as a guess, so the topic comes back sooner (recognising an answer says
 *  little about writing it). A missed quick one always counts. */
export function scheduleHistory(members: Item[], byItem: Map<string, Attempt[]>): Attempt[] {
  const rows = members.flatMap((m) => historyOf(m, byItem).map((a) => ({ a: standing(a), written: m.type === 'short' }))).sort((x, y) => x.a.at - y.a.at);
  if (!hasWritten(members)) return rows.map((r) => r.a);
  const writtenAt = rows.filter((r) => r.written && !r.a.retry).map((r) => r.a.at);
  const days = new Set(writtenAt.map(midnight));
  return rows
    .filter(({ a, written }) => written || a.score < 0.5 || !(a.at < writtenAt[0] || days.has(midnight(a.at))))
    .map(({ a, written }) => { const most = writtenAt.length ? 3 : 2; return written || a.confidence <= most ? a : { ...a, confidence: most }; });
}
export const hasWritten = (members: Item[]) => members.some((m) => m.type === 'short' && m.status === 'active');

/** Topics learnt on an earlier day and not answered on any day since: never reviewed. (A card's `reps` can't tell: a lesson can ask several questions on a topic.) */
export function unreviewed(items: Item[], attempts: Attempt[], now = Date.now()): Set<string> {
  const point = new Map(items.map((i) => [i.id, pointOf(i)])), days = new Map<string, Set<number>>();
  for (const a of attempts) { const k = point.get(a.itemId); if (k && !a.elaboration && !a.retry) days.set(k, (days.get(k) ?? new Set()).add(midnight(a.at))); }
  return new Set([...days].filter(([, d]) => d.size === 1 && !d.has(midnight(now))).map(([k]) => k));
}

/** The day's new written questions: the best `n` of `fresh`, one a topic, none on a topic in `answered`. */
export function freshPicks(fresh: Item[], answered: Set<string>, n: number): Item[] {
  const taken = new Set(answered);
  return fresh.filter((i) => !taken.has(pointOf(i)) && taken.add(pointOf(i))).slice(0, Math.max(0, n));
}

/** The group's card after a new answer (already in `byItem`) to `it`: `base` is the card it had. */
export function cardAfter(it: Item, members: Item[], byItem: Map<string, Attempt[]>, attempt: Attempt, base: Item['card'], exam: string): Item['card'] {
  const counts = scheduleHistory(members, byItem);
  const mine = counts.find((a) => a.id === attempt.id);
  if (!mine) return base; // a right quick answer on a day with a written one
  const without = new Map(byItem).set(it.id, (byItem.get(it.id) ?? []).filter((a) => a.id !== attempt.id));
  const prior = counts.filter((a) => a.id !== attempt.id);
  // a written answer sets aside the right quick ones it replaces: start again from what still counts
  if (prior.length < scheduleHistory(members, without).length) base = replayCard(prior, Math.min(...members.map((m) => m.createdAt)), !!it.core);
  return review(base, mine.score, mine.confidence, new Date(mine.at), !!mine.hinted, !!it.core, exam);
}

/** A group's card, from every answer that counts to any of its questions (a lone question: its own answers). */
export function groupCard(members: Item[], byItem: Map<string, Attempt[]>): Item['card'] {
  const hist = scheduleHistory(members, byItem);
  const from = Math.min(...members.map((m) => m.createdAt)); // not the time now: every sync would see a change and upload again
  return hist.length ? replayCard(hist, from, members.some((m) => m.core)) : newCard(new Date(from));
}

/** The FSRS grade an answer gives its point. */
export const gradeOf = (a: Attempt) => gradeFor(standing(a).score, a.confidence, !!a.hinted);

/**
 * Run on start: a schedule still set by a mark that has since changed (before 31 Dec 2026 a re-mark or dispute left the
 * date alone; a sync brings the new mark but not the date) is rebuilt from the marks that count now. Only when the old
 * mark explains the stored schedule exactly, so one that differs for another reason isn't moved.
 */
export async function mendRemarked(): Promise<number> {
  const d = await db();
  const exams = new Map<string, string>();
  for (const { id } of await d.getAll('modules')) exams.set(id, await examDate(id)); // read before the transaction opens
  const tx = d.transaction(['items', 'attempts', 'disputes'], 'readwrite');
  const first = new Map<string, number>(); // re-marks from before `firstScore` was kept
  for (const x of (await tx.objectStore('disputes').getAll()).sort((p, q) => q.at - p.at)) first.set(x.attemptId, x.originalScore);
  const byItem = new Map<string, Attempt[]>();
  for (const a of await tx.objectStore('attempts').getAll()) if (!a.elaboration) byItem.set(a.itemId, [...(byItem.get(a.itemId) ?? []), a]);
  const groups = new Map<string, Item[]>();
  for (const it of await tx.objectStore('items').getAll()) { const k = it.moduleId + ' ' + pointOf(it); groups.set(k, [...(groups.get(k) ?? []), it]); }
  let n = 0;
  for (const members of groups.values()) {
    const old = new Map<string, Attempt>();
    for (const a of members.flatMap((m) => historyOf(m, byItem))) {
      const was = { ...a, score: a.firstScore ?? first.get(a.id) ?? a.score, disputed: false };
      if (!a.retry && gradeOf(was) !== gradeOf(a)) old.set(a.id, was);
    }
    if (!old.size) continue;
    const had = members.reduce((a, b) => (b.seenCount > a.seenCount ? b : a)).card;
    const same = (c: Item['card']) => c.reps === had.reps && Math.abs(c.stability - had.stability) < 0.01 && Math.abs(c.difficulty - had.difficulty) < 0.01;
    const before = (ids: string[]) => groupCard(members, new Map([...byItem].map(([k, as]) => [k, as.map((a) => (ids.includes(a.id) ? old.get(a.id)! : a))])));
    const now = groupCard(members, byItem);
    if (same(now) || ![[...old.keys()], ...[...old.keys()].map((id) => [id])].some((ids) => same(before(ids)))) continue;
    const card = capToExam(now, exams.get(members[0].moduleId) ?? '', pointOf(members[0]));
    for (const m of members) { await tx.objectStore('items').put({ ...m, card }); n++; }
  }
  await tx.done;
  if (n) notifyChange();
  return n;
}

/** Do these questions hold the same schedule? (A synced card's date is text, a local one's a Date.) */
export const sameSchedule = (ms: Item[]) => ms.every((m) => +new Date(m.card.due) === +new Date(ms[0].card.due) && m.card.reps === ms[0].card.reps);

/** After a sync merge or a reset: a group whose questions disagree on the schedule gets one, rebuilt from all its answers. */
export function sharePointCards(items: Item[], byItem: Map<string, Attempt[]>): Item[] {
  const groups = new Map<string, Item[]>();
  for (const it of items) { const g = groupOf(it); if (g) groups.set(g, [...(groups.get(g) ?? []), it]); }
  const fix = new Map<string, Item['card']>();
  for (const [k, members] of groups) {
    if (members.length < 2) continue;
    if (sameSchedule(members)) continue;
    // a question you haven't answered just takes the schedule the answered ones share: rebuilding it could move the date
    const seen = members.filter((m) => m.seenCount > 0);
    fix.set(k, seen.length && sameSchedule(seen) ? seen[0].card : groupCard(members, byItem));
  }
  return fix.size ? items.map((it) => { const g = groupOf(it); return g && fix.has(g) ? { ...it, card: fix.get(g)! } : it; }) : items;
}

/** The exam deadline on stored schedules: any point next due after its module's exam is pulled into the exam's last week. */
export function capPoints(items: Item[], exams: Record<string, string>): Item[] {
  return items.map((it) => {
    const card = capToExam(it.card, exams[it.moduleId] ?? '', pointOf(it));
    return card === it.card ? it : { ...it, card };
  });
}

/**
 * Review only asks about lectures you've started: a question (answered or not) waits until you've started its lecture
 * (no lecture: the lectures teaching all its ILOs). Ones answered early don't count as due meanwhile.
 */
export function covered(sections: Pick<LearnSection, 'id' | 'lectureId'>[], lectures: Pick<Lecture, 'id' | 'iloIds'>[], started: Set<string>) {
  const lecs = new Set(sections.filter((s) => started.has(s.id)).map((s) => s.lectureId));
  const ilos = new Set(lectures.filter((l) => lecs.has(l.id)).flatMap((l) => l.iloIds));
  return (i: Item) => (i.lectureId ? lecs.has(i.lectureId) : i.iloIds.every((x) => ilos.has(x)));
}

/** Evidence cards and links between modules wait until you've started the lessons they draw on (in any lecture, as an ILO can move). */
export const unlocked = (i: Item, started: Set<string>) => {
  if (i.seenCount > 0 || !i.needs?.length) return true;
  const iloOf = (sectionId: string) => sectionId.slice(sectionId.lastIndexOf('|') + 1);
  const begun = new Set([...started].map(iloOf));
  return i.needs.every((id) => begun.has(iloOf(id)));
};

/** Lesson sections you've opened (read a step of). Not answered: review and older papers could reach a section's questions before its lesson. */
export const openedSections = (sections: LearnSection[]) => new Set(sections.filter((s) => s.seenAt || readToOf(s) > 0).map((s) => s.id));
/** The lesson section a question belongs to, inside the lesson or joined to one of its steps. */
export const homeOf = (i: Item) => i.sectionId ?? (i.point?.startsWith('st_') ? i.point.slice(3, i.point.lastIndexOf('_')) : undefined);

/** What review may ask, for every module, from what's stored: covered(), minus questions on a lesson section you haven't opened, lesson questions you haven't reached yet (a lesson's held-back written ones are reached once their step is read and their subtopic answered, an end-of-section one held back by merged steps once the section is read), ones still waiting on other lessons, and modules whose exam is over. */
export async function reviewable(): Promise<(i: Item) => boolean> {
  return (await reviewScope()).ok;
}

/** reviewable(), and the unanswered written questions review can bring in, best first (newWritten). In a finished lecture every held-back question is reached. */
export async function reviewScope(): Promise<{ ok: (i: Item) => boolean; fresh: Item[] }> {
  const d = await db();
  const [sections, lectures, items, attempts] = await Promise.all([d.getAll('sections'), d.getAll('lectures'), d.getAll('items'), d.getAll('attempts')]);
  const started = openedSections(sections), stored = new Set(sections.map((s) => s.id));
  const inLecture = covered(sections, lectures, started);
  const ok = (i: Item) => { const home = homeOf(i); return inLecture(i) && (!home || !stored.has(home) || started.has(home)); };
  // (a link-back moved out of an older lesson joins its step's turns once you've answered that step)
  const reached = new Set(items.filter((i) => i.seenCount > 0).map(pointOf));
  const held = new Set<string>(), heldEnd = new Set<string>();
  const map = new Map(items.map((i) => [i.id, i]));
  const lessons = lessonSections(sections, map, await fastPass()), latest = latestScores(attempts);
  const asked = new Set(lessons.flatMap((s) => s.itemIds));
  const done = new Set(lectures.filter((l) => lectureState(l, sectionsOf(l, lessons), map, latest).done).map((l) => l.id));
  for (const s of sections) {
    const n = s.points.length, readTo = readToOf(s);
    for (const i of liveItems(s, map)) {
      const k = i.pointIndex ?? -1;
      if (!asked.has(i.id) && (k >= 0 ? readTo > k : n ? readTo >= n : !!s.seenAt)) { held.add(i.id); if (k < 0 && s.points.some(isFolded)) heldEnd.add(i.id); }
    }
  }
  const over = new Set<string>();
  for (const id of new Set(items.map((i) => i.moduleId))) if (daysToExam(await examDate(id)) < 0) over.add(id);
  const may = (i: Item) => !over.has(i.moduleId) && ok(i) && unlocked(i, started) && !(i.sectionId && i.seenCount === 0 && !((movedLinkBack(i) || held.has(i.id)) && (reached.has(pointOf(i)) || heldEnd.has(i.id) || done.has(i.lectureId ?? ''))));
  return { ok: may, fresh: newWritten(items.filter((i) => done.has(i.lectureId ?? '') && may(i)), items, sections) };
}

/**
 * Written and calculation questions not answered yet, in the order review brings them in: sections whose closing question
 * didn't fit the lesson, then topics with no quick question that haven't been asked at all, then by exam value.
 */
export function newWritten(can: Item[], items: Item[], sections: LearnSection[]): Item[] {
  const left = new Set([...closingQuestions(sections, new Map(items.map((i) => [i.id, i]))).values()].filter((c) => !c.asked).map((c) => c.item.id));
  const met = new Set(items.filter((i) => i.seenCount > 0 || (i.status === 'active' && isQuick(i))).map(pointOf));
  const place = new Map(sections.flatMap((s) => (s.repeats?.ask ?? []).map((id, n) => [id, n] as const)));
  const tier = (i: Item) => (left.has(i.id) ? 0 : groupOf(i) && !met.has(pointOf(i)) ? 1 : 2);
  return can.filter((i) => i.status === 'active' && i.seenCount === 0 && !isQuick(i))
    .sort((a, b) => tier(a) - tier(b) || (place.get(a.id) ?? 999) - (place.get(b.id) ?? 999) || b.level - a.level || (a.id < b.id ? -1 : 1));
}

/** The questions a topic's reviews take turns with: its quick ones, and a long end-of-section one once you've answered it. */
export const takesTurns = (i: Item) => isQuick(i) || (i.type === 'short' && !!i.sectionId && (i.pointIndex ?? -1) < 0 && i.seenCount > 0);
/** Which question on a topic review asks: one of those where it has one, then the least answered. */
export const reviewOrder = (a: Item, b: Item) => Number(takesTurns(b)) - Number(takesTurns(a)) || a.seenCount - b.seenCount;

const SCHEMA = {
  type: 'object',
  properties: { groups: { type: 'array', items: { type: 'array', items: { type: 'integer' } } } },
  required: ['groups'],
  additionalProperties: false,
};

export const POINTS_SYSTEM = `You group exam-practice questions on one learning outcome by the point they test, so each point can be reviewed on one schedule, rotating between its questions. A point is one idea a mark scheme would credit: a fact, mechanism, definition, piece of evidence or method. Put questions in the same group only when they mainly test the same point, whatever their format, wording, scenario or data: a student who can answer one could answer the others from the same knowledge. Be narrow: questions on the same topic that need different knowledge are different points. A group has at most 4 questions. Each question goes in at most one group; leave out any question whose point no other question tests. Return the groups as lists of question numbers.`;

/** Most questions sharing one schedule. */
export const MAX_GROUP = 4;

// lesson steps are grouped by step already
const eligible = (i: Item) => i.status === 'active' && !i.paper && !i.evidence && !i.crossLink?.length && !(i.sectionId && (i.pointIndex ?? -1) >= 0) && !i.point?.startsWith('st_');

/** Group the next ILO with ungrouped questions. Returns how many questions are now in a group (null: nothing left). */
export async function groupPoints(moduleId: string): Promise<number | null> {
  const items = (await byModule('items', moduleId)).filter(eligible);
  const wait = await waiting('group');
  const next = items.find((i) => !i.pointChecked && !wait.has(i.iloIds[0] ?? ''));
  if (!next) return null;
  const ilo = next.iloIds[0] ?? '';
  const qs = items.filter((i) => (i.iloIds[0] ?? '') === ilo);
  const key = new Map<Item, string>();
  if (qs.length > 1) {
    const out = await callJSON<{ groups: number[][] }>({
      purpose: 'point groups',
      tier: 'BULK',
      system: POINTS_SYSTEM,
      user: qs.map((i, k) => `${k + 1}. [${i.type}] ${i.prompt}\n   ANSWER: ${i.answer}${i.rubric.length ? `\n   POINTS: ${i.rubric.map((r) => r.point).join('; ')}` : ''}`).join('\n\n'),
      schema: SCHEMA,
      maxTokens: 16_000,
      expectedOutputTokens: 400,
      effort: 'low',
    }).catch((e) => { if (!(e instanceof RefusedError)) throw e; return null; });
    if (!out) { await noteGap('group', ilo, `Questions on ${ilo} not grouped by point`); return 0; }
    await clearGaps('group', [ilo]);
    for (const g of out.groups ?? []) {
      const members = [...new Set(g)].map((n) => qs[n - 1]).filter((m) => m && !key.has(m));
      // at most MAX_GROUP to a schedule: if the grouping was too broad, the cost is a few extra reviews, not a forgotten idea
      for (let c = 0; c < members.length; c += MAX_GROUP) {
        const part = members.slice(c, c + MAX_GROUP);
        if (part.length < 2) continue;
        const k = 'pt_' + part.map((m) => m.id).sort()[0];
        part.forEach((m) => key.set(m, k));
      }
    }
  }
  // each question's schedule: rebuilt from its group's answers when its group changed
  const byItem = new Map<string, Attempt[]>();
  for (const a of await byModule('attempts', moduleId)) if (!a.elaboration) byItem.set(a.itemId, [...(byItem.get(a.itemId) ?? []), a]);
  const members = new Map<string, Item[]>();
  for (const q of qs) { const k = key.get(q) ?? q.id; members.set(k, [...(members.get(k) ?? []), q]); }
  const d = await db();
  const tx = d.transaction('items', 'readwrite');
  for (const q of qs) {
    const k = key.get(q);
    const group = members.get(k ?? q.id)!;
    const changed = group.some((m) => m.point !== key.get(m));
    const { point: _, ...rest } = q;
    await tx.store.put({ ...rest, ...(k ? { point: k } : {}), pointChecked: true, editedAt: Date.now(), ...(changed ? { card: groupCard(group, byItem) } : {}) } as Item);
  }
  await tx.done;
  notifyChange();
  return key.size;
}

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);

/**
 * Spaced repetition is by subtopic (about 3 neighbouring lesson steps), not by question. Every question written outside
 * the steps (context, evidence, module links, end-of-section, extras) joins the subtopic of its own ILO it fits best, so a
 * review that comes due can ask any of them. Free: matched by passage, then by shared words. Past-paper questions stay
 * on their own, as does a question whose ILO has no lesson yet. Also holds every schedule to the exam deadline (capPoints).
 * Returns how many joined.
 */
export async function joinSubtopics(moduleId: string): Promise<number> {
  const d = await db();
  const exam = await examDate(moduleId); // awaited before the transaction opens
  const tx = d.transaction(['items', 'sections', 'attempts'], 'readwrite'); // one go, so an answer given meanwhile isn't overwritten
  const [items, sections, attempts] = await Promise.all([
    tx.objectStore('items').index('byModule').getAll(moduleId), tx.objectStore('sections').index('byModule').getAll(moduleId), tx.objectStore('attempts').index('byModule').getAll(moduleId),
  ]);
  const joined = new Map<string, Item>();
  for (const it of items) {
    if (it.status !== 'active' || it.paper || (it.sectionId && (it.pointIndex ?? -1) >= 0) || it.point?.startsWith('st_')) continue;
    const home = it.sectionId ?? (it.cacheKey.startsWith('context|') ? it.cacheKey.split('|')[1] : undefined);
    const q = words([it.source.quote, it.prompt, it.answer].join(' '));
    let best: string | undefined, score = -1;
    for (const s of sections) {
      if (home ? s.id !== home : !it.iloIds.includes(s.iloId)) continue;
      s.points.forEach((p, k) => {
        const v = [...words(p.quote + ' ' + p.text)].filter((x) => q.has(x)).length + (p.chunkId === it.source.chunkId ? 1000 : 0);
        if (v > score) { best = stepKey(s.id, k); score = v; }
      });
    }
    if (best) joined.set(it.id, { ...it, point: best, editedAt: Date.now() });
  }
  let next = items.map((it) => joined.get(it.id) ?? it);
  if (joined.size) {
    const byItem = new Map<string, Attempt[]>();
    for (const a of attempts) if (!a.elaboration) byItem.set(a.itemId, [...(byItem.get(a.itemId) ?? []), a]);
    const groups = new Set([...joined.values()].map(groupOf));
    const shared = new Map(sharePointCards(next.filter((it) => groups.has(groupOf(it))), byItem).map((it) => [it.id, it]));
    next = next.map((it) => shared.get(it.id) ?? it);
  }
  next = capPoints(next, { [moduleId]: exam });
  let changed = false;
  for (const [k, it] of next.entries()) if (it !== items[k]) { await tx.objectStore('items').put(it); changed = true; }
  await tx.done;
  if (changed) notifyChange();
  return joined.size;
}
