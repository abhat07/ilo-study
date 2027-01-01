/**
 * Repeats: questions on the same ILO that test exactly the same thing in different words (same marking points, same
 * format and level, no new scenario or data). The write-ahead computer (subscription) looks at one ILO's questions
 * at a time and folds each group of repeats into one: the one you've answered most is kept, the others are retired,
 * and their answers become the kept question's history (its review schedule is rebuilt from all of them).
 * Past-paper questions, evidence cards and module-link questions are never touched.
 */
import { byModule, db, notifyChange } from '../db';
import { callJSON, RefusedError } from '../ai/client';
import { clearGaps, noteGap, waiting } from './gaps';
import { replayCard } from '../engine/scheduler';
import { historyOf } from '../sync/reset';
import type { Attempt, Item } from '../types';

const SCHEMA = {
  type: 'object',
  properties: { groups: { type: 'array', items: { type: 'array', items: { type: 'integer' } } } },
  required: ['groups'],
  additionalProperties: false,
};

export const DEDUPE_SYSTEM = `You check exam-practice questions on one learning outcome for repeats. A repeat group is 2 or more questions that test exactly the same thing: the same marking points, with only the wording different. Questions are NOT repeats if they differ in any of: the points they test, the scenario, organism, experiment, data or numbers they use, the level (L1 recall, L2 explain, L3 apply), or the format (the [type]). Return each repeat group as a list of question numbers. Most questions are not repeats; return groups: [] when there are none.`;

// (a second question written for a missed step tests the same idea on purpose)
const eligible = (i: Item) => i.status === 'active' && !/^(sibling|written)\|/.test(i.cacheKey) && !i.paper && !i.evidence && !i.crossLink?.length;

/** Fold a group of repeats into the one answered most (ties: the oldest). Pure; returns the records to save. */
export function fold(group: Item[], byItem: Map<string, Attempt[]>): Item[] {
  const [keep, ...rest] = [...group].sort((a, b) => b.seenCount - a.seenCount || a.createdAt - b.createdAt);
  const mergedFrom = [...new Set([...(keep.mergedFrom ?? []), ...rest.flatMap((r) => [r.id, ...(r.mergedFrom ?? [])])])];
  const hist = historyOf({ id: keep.id, mergedFrom }, byItem).sort((a, b) => a.at - b.at);
  return [
    { ...keep, mergedFrom, ...(hist.length ? { seenCount: hist.length, card: replayCard(hist, keep.createdAt, !!keep.core) } : {}) },
    ...rest.map((r) => ({ ...r, status: 'retired' as const, flagReason: `Repeat of another question (kept ${keep.id})` })),
  ];
}

/** Check the next ILO with unchecked questions. Returns how many repeats were folded away (null: nothing left to check). */
export async function foldRepeats(moduleId: string): Promise<number | null> {
  // an unanswered question from a lesson no longer shown (its ILO changed lecture) must not absorb one you can see
  const lectures = new Map((await byModule('lectures', moduleId)).map((l) => [l.id, l]));
  const hidden = (i: Item) => !!i.sectionId && i.seenCount === 0 && lectures.get(i.lectureId ?? '')?.iloIds.includes(i.iloIds[0]) === false;
  const items = (await byModule('items', moduleId)).filter((i) => eligible(i) && !hidden(i));
  const wait = await waiting('repeat');
  const next = items.find((i) => !i.dupChecked && !wait.has(i.iloIds[0] ?? ''));
  if (!next) return null;
  const ilo = next.iloIds[0] ?? '';
  const qs = items.filter((i) => (i.iloIds[0] ?? '') === ilo);
  let gone = 0;
  const save: Item[] = [];
  if (qs.length > 1) {
    const out = await callJSON<{ groups: number[][] }>({
      purpose: 'repeat check',
      tier: 'BULK',
      system: DEDUPE_SYSTEM,
      user: qs.map((i, k) => `${k + 1}. [${i.type}, L${i.level}${i.data ? ', with data' : ''}${i.transfer ? ', new scenario' : ''}] ${i.prompt}\n   ANSWER: ${i.answer}${i.rubric.length ? `\n   POINTS: ${i.rubric.map((r) => r.point).join('; ')}` : ''}`).join('\n\n'),
      schema: SCHEMA,
      maxTokens: 16_000,
      expectedOutputTokens: 300,
      effort: 'low',
    }).catch((e) => { if (!(e instanceof RefusedError)) throw e; return null; });
    if (!out) { await noteGap('repeat', ilo, `Questions on ${ilo} not checked for repeats`); return 0; }
    await clearGaps('repeat', [ilo]);
    const byItem = new Map<string, Attempt[]>();
    for (const a of await byModule('attempts', moduleId)) if (!a.elaboration) byItem.set(a.itemId, [...(byItem.get(a.itemId) ?? []), a]);
    const used = new Set<Item>();
    for (const g of out.groups ?? []) {
      // same format and level only, each question in one group at most
      const members = [...new Set(g)].map((n) => qs[n - 1]).filter((m) => m && !used.has(m));
      const same = members.filter((m) => m.type === members[0]?.type && m.level === members[0]?.level);
      if (same.length < 2) continue;
      same.forEach((m) => used.add(m));
      save.push(...fold(same, byItem));
      gone += same.length - 1;
    }
  }
  const saved = new Map(save.map((i) => [i.id, i]));
  const d = await db();
  const tx = d.transaction('items', 'readwrite');
  for (const q of qs) await tx.store.put({ ...(saved.get(q.id) ?? q), dupChecked: true, editedAt: Date.now() });
  await tx.done;
  notifyChange();
  return gone;
}
