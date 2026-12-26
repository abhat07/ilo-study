/**
 * Fresh data and scenarios for data and context questions, so review can't be passed from memory of the numbers:
 * once you've answered one right, the write-ahead computer (subscription) writes a new version testing the same
 * idea and skill with different data or context, and a stronger model re-solves it to check the answer key. It replaces the old one in review, keeping its answers (as its
 * history) and its review schedule. Each new version is replaced the same way after you get it right.
 *
 * Also a second question for a lesson step you missed that has only one (writeSiblings), so its next review needn't
 * repeat the question you just got wrong. That one is added beside the original, and takes turns with it.
 */
import { byModule, db, notifyChange, uid } from '../db';
import { callJSON, orSkip } from '../ai/client';
import { EXAM_STYLE, GEN_SCHEMA, QUESTION_QUALITY, type GenItemOut } from '../ai/prompts';
import { MODELS } from '../ai/pricing';
import { itemFields, validateItem } from '../engine/generate';
import { CORRECT } from './progress';
import { ideaOf } from './points';
import { missedIdeas } from '../engine/session';
import type { Attempt, Item } from '../types';

/** Questions built on data, a calculation or a new scenario (past-paper, evidence and module-link questions stay as they are). */
export const isContextual = (i: Item) =>
  !i.paper && !i.evidence && !i.crossLink?.length && (!!i.data || i.transfer || i.type === 'number' || /^(context|variant)\|/.test(i.cacheKey));

const SCHEMA = {
  type: 'object',
  properties: { question: (GEN_SCHEMA as any).properties.items.items },
  required: ['question'],
  additionalProperties: false,
};

export const VARIANT_SYSTEM = `You write a new version of an exam-practice question for a second-year Biological Sciences undergraduate who has already answered the original correctly. The new version must test exactly the same idea and skill at the same difficulty, but with different numbers, data or scenario (a different organism, gene, experiment or values), so it cannot be answered from memory of the original. Keep the same question type and the same number of options or marks. If the original could be answered with simple arithmetic and no biology, make the new version need the science instead (see the number rule below), at second-year level. Work out the new answer carefully: for a calculation, the answer must follow from the new numbers, with the worked method in explanation. Data you invent is labelled hypothetical.

${QUESTION_QUALITY}

${EXAM_STYLE}

source_quote is copied verbatim (8-40 words) from the PASSAGE and supports the idea being tested.`;

export const SIBLING_SYSTEM = `You write a second exam-practice question for a second-year Biological Sciences undergraduate who got the original wrong. It must test exactly the same idea at the same difficulty, but ask about it from a different angle (the cause instead of the effect, a consequence, a comparison, an application or a different part of the same mechanism), so it cannot be answered by remembering the original's answer, and it must not give that answer away. Keep the same question type and the same number of options or marks. Use only what the PASSAGE supports. For a calculation, use different numbers and give the worked method in explanation. Data you invent is labelled hypothetical.

${QUESTION_QUALITY}

${EXAM_STYLE}

source_quote is copied verbatim (8-40 words) from the PASSAGE and supports the idea being tested.`;

export const CHECK_SYSTEM = `You check the answer key of an exam-practice question for a second-year Biological Sciences undergraduate. Work the question out yourself first, from the passage and sound biology, redoing any calculation step by step. Then say whether the given answer (and, for multiple choice, the marked option) is correct. Say correct = false if it is wrong, if more than one option could be right, or if the question can't be answered from what it gives.`;

const CHECK_SCHEMA = {
  type: 'object',
  properties: { working: { type: 'string' }, correct: { type: 'boolean' } },
  required: ['working', 'correct'],
  additionalProperties: false,
};

/** A second, stronger model solves the new version itself; a key it disagrees with is never used. */
async function keyHolds(g: GenItemOut, passage: string): Promise<boolean> {
  const out = await orSkip(callJSON<{ correct: boolean }>({
    purpose: 'variant check',
    tier: 'MARK',
    system: CHECK_SYSTEM,
    user: `PASSAGE:\n${passage}\n\nQUESTION (${g.type}):\n${JSON.stringify({ prompt: g.prompt, data: (g as any).data, options: g.options, correct_index: g.correct_index, correct_indices: g.correct_indices, answer: g.answer, steps: g.steps, rubric: g.rubric })}`,
    schema: CHECK_SCHEMA,
    maxTokens: 8000,
    expectedOutputTokens: 800,
    effort: 'medium',
  }), null);
  return out?.correct === true;
}

/** Write a question from an existing one, of the same type. Undefined if it can't be, or if its answer key doesn't hold. */
async function rewrite(it: Item, system: string, purpose: string, ask: string): Promise<GenItemOut | undefined> {
  const chunk = await (await db()).get('chunks', it.source.chunkId);
  if (!chunk) return undefined;
  const g = (await orSkip(callJSON<{ question: GenItemOut }>({
    purpose,
    tier: 'BULK',
    system,
    user: `PASSAGE:\n${chunk.text}\n\nORIGINAL QUESTION (${it.type}):\n${JSON.stringify({ prompt: it.prompt, data: it.data, options: it.options, answer: it.answer, steps: it.steps, rubric: it.rubric, explanation: it.explanation })}\n\n${ask}`,
    schema: SCHEMA,
    maxTokens: 10_000,
    expectedOutputTokens: 1200,
    effort: 'medium',
  }), null))?.question;
  return g && g.type === it.type && !validateItem(g, chunk.text) && (await keyHolds(g, chunk.text)) ? g : undefined;
}

/** Write new versions for up to `max` questions you've just got right. Returns how many were replaced. */
export async function writeVariants(moduleId: string, max = 10): Promise<number> {
  const [items, attempts] = await Promise.all([byModule('items', moduleId), byModule('attempts', moduleId)]);
  const latest = new Map<string, Attempt>();
  for (const a of attempts) if (!a.elaboration && (latest.get(a.itemId)?.at ?? 0) < a.at) latest.set(a.itemId, a);
  const todo = items.filter((i) => {
    const a = latest.get(i.id);
    // right last time, and not already tried since that answer
    return i.status === 'active' && isContextual(i) && !!a && a.score >= CORRECT && (i.variantAt ?? 0) < a.at;
  }).slice(0, max);
  const d = await db();
  let n = 0;
  for (const it of todo) {
    const now = Date.now();
    const g = await rewrite(it, VARIANT_SYSTEM, 'question variant', 'Write the new version.');
    if (!g) {
      await d.put('items', { ...it, variantAt: now }); // try again only after your next right answer
      continue;
    }
    const v: Item = {
      ...it, id: uid('it_'), transfer: !!g.transfer || it.transfer, prompt: g.prompt.trim(), ...itemFields(g),
      hint: undefined,
      answer: g.answer.trim(), acceptedAnswers: g.accepted_answers ?? [], explanation: g.explanation,
      elaborationPrompt: g.elaboration_prompt, elaborationAnswer: g.elaboration_answer, beyondMaterials: g.beyond_materials ?? '',
      source: { ...it.source, quote: g.source_quote }, cacheKey: `variant|${it.id}|${now}`, model: MODELS.BULK, createdAt: now, editedAt: now,
      // the old version's answers are its history, so the schedule (copied) and answer count stay right after a sync
      mergedFrom: [it.id, ...(it.mergedFrom ?? [])], variantAt: undefined,
      qualityChecked: true, dupChecked: true, pointChecked: true,
    };
    delete v.rubricChecked;
    const tx = d.transaction('items', 'readwrite');
    await tx.store.put(v);
    await tx.store.put({ ...it, status: 'retired', flagReason: 'Replaced by a new version with different data or context', editedAt: now });
    await tx.done;
    n++;
  }
  if (todo.length) notifyChange();
  return n;
}

/** Cache-key start of the questions writeSiblings adds. */
export const SIBLING = 'sibling|';

/** Write a second question for up to `max` missed lesson steps that have only one, soonest due first. Returns how many were added. */
export async function writeSiblings(moduleId: string, max = 10): Promise<number> {
  const [items, attempts] = await Promise.all([byModule('items', moduleId), byModule('attempts', moduleId)]);
  const missed = missedIdeas(items, attempts);
  const onIdea = new Map<string, Item[]>();
  for (const i of items) if (i.status === 'active') onIdea.set(ideaOf(i), [...(onIdea.get(ideaOf(i)) ?? []), i]);
  const todo = [...missed].flatMap(([k, m]) => {
    const [it, other] = onIdea.get(k) ?? [];
    // not one already tried since that miss
    return k.startsWith('st_') && it && !other && !it.paper && !it.evidence && !it.crossLink?.length && (it.variantAt ?? 0) < m.at ? [{ it, point: k }] : [];
  }).sort((a, b) => +new Date(a.it.card.due) - +new Date(b.it.card.due)).slice(0, max);
  const d = await db();
  let n = 0;
  for (const { it, point } of todo) {
    const g = await rewrite(it, SIBLING_SYSTEM, 'question sibling', 'Write the second question.');
    const now = Date.now();
    if (!g) {
      await d.put('items', { ...it, variantAt: now, editedAt: now }); // try again only after another miss
      continue;
    }
    await d.put('items', {
      id: uid('it_'), moduleId, iloIds: it.iloIds, type: g.type, level: it.level, transfer: !!g.transfer, prompt: g.prompt.trim(), ...itemFields(g),
      answer: g.answer.trim(), acceptedAnswers: g.accepted_answers ?? [], explanation: g.explanation,
      elaborationPrompt: g.elaboration_prompt, elaborationAnswer: g.elaboration_answer, beyondMaterials: g.beyond_materials ?? '',
      source: { ...it.source, quote: g.source_quote }, cacheKey: `${SIBLING}${it.id}|${now}`, model: MODELS.BULK, createdAt: now, status: 'active',
      // outside the lesson (a finished lesson stays finished), on its step's schedule
      point, card: it.card, seenCount: 0, ...(it.lectureId ? { lectureId: it.lectureId } : {}), ...(it.core ? { core: true } : {}),
      qualityChecked: true, dupChecked: true, pointChecked: true,
    });
    n++;
  }
  if (todo.length) notifyChange();
  return n;
}
