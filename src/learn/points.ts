/**
 * Review by point, not by question. The write-ahead computer (subscription) groups one ILO's questions at a time
 * by the point they test; a group shares one review schedule (the same card on every question in it), and each
 * time the point comes due you get its least-answered question, so the questions rotate. A question in no group
 * is its own point, as before. Past-paper questions, evidence cards and module-link questions are never grouped.
 */
import { byModule, db, notifyChange } from '../db';
import { callJSON, orSkip } from '../ai/client';
import { isDue, newCard, replayCard } from '../engine/scheduler';
import { historyOf } from '../sync/reset';
import type { Attempt, Item, Lecture, LearnSection } from '../types';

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

/** Each point's schedule: its most-answered question's card (a group's cards agree once they've been answered or synced). */
export function pointCards(items: Item[]): Map<string, Item['card']> {
  const best = new Map<string, Item>();
  for (const i of items) { const k = pointOf(i), b = best.get(k); if (!b || i.seenCount > b.seenCount) best.set(k, i); }
  return new Map([...best].map(([k, i]) => [k, i.card]));
}

/** Points you've answered that are due at `at`: each counted once, however many questions it has. */
export function dueKeys(items: Item[], at: Date = new Date()): Set<string> {
  const answered = new Set(items.filter((i) => i.seenCount > 0).map(pointOf));
  const cards = pointCards(items);
  return new Set(items.filter((i) => i.status === 'active' && answered.has(pointOf(i)) && isDue(cards.get(pointOf(i))!, at)).map(pointOf));
}

/** Lessons written before this had a link-back question after every step; only every 3rd stays in the lesson. */
const LINKBACK_CUTOFF = Date.UTC(2026, 11, 7, 18);
/** An older lesson's link-back that is now asked in review with its step instead of in the lesson. */
export const movedLinkBack = (i: Pick<Item, 'kind' | 'pointIndex' | 'createdAt' | 'sectionId'>) =>
  !!i.sectionId && i.kind === 'link' && (i.pointIndex ?? -1) > 0 && i.pointIndex! % 3 !== 0 && i.createdAt < LINKBACK_CUTOFF;

/** A group's card, from every answer to any of its questions (a lone question: its own answers). */
function groupCard(members: Item[], byItem: Map<string, Attempt[]>): Item['card'] {
  const hist = members.flatMap((m) => historyOf(m, byItem)).sort((a, b) => a.at - b.at);
  return hist.length ? replayCard(hist, Math.min(...members.map((m) => m.createdAt)), members.some((m) => m.core)) : newCard();
}

/** After a sync merge or a reset: a group whose questions disagree on the schedule gets one, rebuilt from all its answers. */
export function sharePointCards(items: Item[], byItem: Map<string, Attempt[]>): Item[] {
  const groups = new Map<string, Item[]>();
  for (const it of items) { const g = groupOf(it); if (g) groups.set(g, [...(groups.get(g) ?? []), it]); }
  const fix = new Map<string, Item['card']>();
  for (const [k, members] of groups) {
    if (members.length < 2) continue;
    const same = members.every((m) => String(m.card.due) === String(members[0].card.due) && m.card.reps === members[0].card.reps);
    if (!same) fix.set(k, groupCard(members, byItem));
  }
  return fix.size ? items.map((it) => { const g = groupOf(it); return g && fix.has(g) ? { ...it, card: fix.get(g)! } : it; }) : items;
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

/** What review may ask, for every module, from what's stored: covered(), minus lesson questions you haven't reached yet. */
export async function reviewable(): Promise<(i: Item) => boolean> {
  const d = await db();
  const [sections, lectures, items] = await Promise.all([d.getAll('sections'), d.getAll('lectures'), d.getAll('items')]);
  const ok = covered(sections, lectures, new Set(items.filter((i) => i.sectionId && i.seenCount > 0).map((i) => i.sectionId!)));
  // (a link-back moved out of an older lesson joins its step's turns once you've answered that step)
  const reached = new Set(items.filter((i) => i.seenCount > 0).map(pointOf));
  return (i) => ok(i) && !(i.sectionId && i.seenCount === 0 && !(movedLinkBack(i) && reached.has(pointOf(i))));
}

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
  const next = items.find((i) => !i.pointChecked);
  if (!next) return null;
  const ilo = next.iloIds[0] ?? '';
  const qs = items.filter((i) => (i.iloIds[0] ?? '') === ilo);
  const key = new Map<Item, string>();
  if (qs.length > 1) {
    const out = await orSkip(callJSON<{ groups: number[][] }>({
      purpose: 'point groups',
      tier: 'BULK',
      system: POINTS_SYSTEM,
      user: qs.map((i, k) => `${k + 1}. [${i.type}] ${i.prompt}\n   ANSWER: ${i.answer}${i.rubric.length ? `\n   POINTS: ${i.rubric.map((r) => r.point).join('; ')}` : ''}`).join('\n\n'),
      schema: SCHEMA,
      maxTokens: 16_000,
      expectedOutputTokens: 400,
      effort: 'low',
    }), { groups: [] });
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
 * Context questions in mixed review (added after you'd started their section) join the turns of the lesson step
 * they apply, so they don't each need a review of their own. Free: matched by the step's passage and quote.
 * Returns how many joined a step.
 */
export async function foldContext(moduleId: string): Promise<number> {
  const [items, sections] = await Promise.all([byModule('items', moduleId), byModule('sections', moduleId)]);
  const secs = new Map(sections.map((s) => [s.id, s]));
  const d = await db();
  let n = 0;
  for (const it of items) {
    if (it.status !== 'active' || it.sectionId || it.point || !it.cacheKey.startsWith('context|')) continue;
    const s = secs.get(it.cacheKey.split('|')[1]);
    if (!s) continue;
    const q = words(it.source.quote + ' ' + it.prompt);
    let best = -1, score = -1;
    s.points.forEach((p, k) => {
      if (p.chunkId !== it.source.chunkId) return;
      const w = [...words(p.quote + ' ' + p.text)].filter((x) => q.has(x)).length;
      if (w > score) { best = k; score = w; }
    });
    if (best < 0) continue;
    await d.put('items', { ...it, point: stepKey(s.id, best), editedAt: Date.now() });
    n++;
  }
  if (n) notifyChange();
  return n;
}
