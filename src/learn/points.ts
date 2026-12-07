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
import type { Attempt, Item } from '../types';

/** The point a question reviews (itself when it isn't grouped). */
export const pointOf = (i: Pick<Item, 'id' | 'point'>) => i.point ?? i.id;

/** Points you've answered that are due at `at`: each counted once, however many questions it has. */
export function dueKeys(items: Item[], at: Date = new Date()): Set<string> {
  const answered = new Set(items.filter((i) => i.seenCount > 0).map(pointOf));
  return new Set(items.filter((i) => i.status === 'active' && answered.has(pointOf(i)) && isDue(i.card, at)).map(pointOf));
}

/** A group's card, from every answer to any of its questions (a lone question: its own answers). */
function groupCard(members: Item[], byItem: Map<string, Attempt[]>): Item['card'] {
  const hist = members.flatMap((m) => historyOf(m, byItem)).sort((a, b) => a.at - b.at);
  return hist.length ? replayCard(hist, Math.min(...members.map((m) => m.createdAt)), members.some((m) => m.core)) : newCard();
}

/** After a sync merge or a reset: a group whose questions disagree on the schedule gets one, rebuilt from all its answers. */
export function sharePointCards(items: Item[], byItem: Map<string, Attempt[]>): Item[] {
  const groups = new Map<string, Item[]>();
  for (const it of items) if (it.point) groups.set(it.point, [...(groups.get(it.point) ?? []), it]);
  const fix = new Map<string, Item['card']>();
  for (const [k, members] of groups) {
    const same = members.every((m) => String(m.card.due) === String(members[0].card.due) && m.card.reps === members[0].card.reps);
    if (!same) fix.set(k, groupCard(members, byItem));
  }
  return fix.size ? items.map((it) => (it.point && fix.has(it.point) ? { ...it, card: fix.get(it.point)! } : it)) : items;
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

const eligible = (i: Item) => i.status === 'active' && !i.paper && !i.evidence && !i.crossLink?.length;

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
