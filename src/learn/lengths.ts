/**
 * Multiple choice whose options differ noticeably in length (the right one often stands out) is retired, then the
 * write-ahead computer (subscription) rewrites just its four options to a similar length, keeping the question, the
 * order and the right answer. A rewrite that doesn't pass the length check is dropped, so the question stays retired
 * and the next run tries again. Answers already given still count.
 */
import { byModule, db, notifyChange } from '../db';
import { callJSON } from '../ai/client';
import { eachHalf, waiting } from './gaps';
import { QUESTION_QUALITY } from '../ai/prompts';
import { SPOKEN, uneven } from '../engine/generate';
import type { Item } from '../types';

export const LENGTH_REASON = 'Options uneven in length';
/** Retired before this reason existed: the old giveaway rule (same test, right answer only). */
const OLD_REASON = 'Badly written (tested wording, not content)';
export const LENGTH_BATCH = 10;

const SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          n: { type: 'integer' },
          options: {
            type: 'array',
            items: { type: 'object', properties: { n: { type: 'integer' }, text: { type: 'string' }, right: { type: 'boolean' } }, required: ['n', 'text', 'right'], additionalProperties: false },
          },
        },
        required: ['n', 'options'],
        additionalProperties: false,
      },
    },
  },
  required: ['questions'],
  additionalProperties: false,
};

export const LENGTH_SYSTEM = `You rewrite the four answer options of exam multiple-choice questions for a second-year Biological Sciences undergraduate, so that all four are about the same length.

${QUESTION_QUALITY}

Rules:
- Change only the options. Keep the question exactly as it is.
- Return all four options, each with its own number n: text n rewrites option n and still makes option n's claim, so it stays right or wrong for the reason given beside it.
- Then judge each text you wrote: right is true only if it correctly answers the question.
- Make every option similar in length and detail: none may be more than 25% longer than the shortest, nor 8 or more characters longer. Add real content to a short option (a reason, a mechanism, a condition) and trim a long one without losing the science.
- Never make one option the only one with a qualifier such as "only", "always", "never" or "all".
Return the options for each question you were given, in the same order.`;

export interface NewOption { n: number; text: string; right: boolean }
/** The new texts in their options' stored places; null unless each number comes once and exactly the marked options are judged right. */
export function inPlace(right: number[], count: number, options: NewOption[]): string[] | null {
  const sorted = [...options].sort((a, b) => a.n - b.n);
  return sorted.length === count && sorted.every((o, k) => o.n === k + 1 && o.right === right.includes(k)) ? sorted.map((o) => o.text) : null;
}

/** Applies a rewrite if it keeps the same four options and they now pass the length check; null otherwise. */
export function applyEvenOptions(it: Item, options: string[]): Item | null {
  if (options.length !== 4 || options.some((o) => !o.trim())) return null;
  if (new Set(options.map((o) => o.trim().toLowerCase())).size !== 4) return null;
  if (uneven(options)) return null;
  const { flagReason: _dropped, ...rest } = it;
  return { ...rest, hint: undefined, options: options.map((o) => o.trim()), answer: options[it.correctIndex].trim(), status: 'active', editedAt: Date.now() };
}

/** Retires uneven multiple choice still in use, then rewrites the options of a batch of retired ones. Null when none are left to rewrite. */
export async function evenOptions(moduleId: string): Promise<number | null> {
  const d = await db();
  const [items, ilos] = await Promise.all([byModule('items', moduleId), byModule('ilos', moduleId)]);
  const known = new Set(ilos.map((i) => i.id));
  const orphan = (i: Item) => !i.iloIds.some((id) => known.has(id)); // every ILO it tested was removed
  for (const it of items) {
    if (it.status !== 'active' || it.type !== 'mcq' || it.paper) continue;
    if (orphan(it)) { // also puts back ones an earlier version reactivated
      await d.put('items', { ...it, status: 'retired', flagReason: 'ILO removed', editedAt: Date.now() });
      continue;
    }
    if (!uneven(it.options)) continue;
    await d.put('items', { ...it, status: 'retired', flagReason: LENGTH_REASON, editedAt: Date.now() });
  }
  const wait = await waiting('length');
  const todo = (await byModule('items', moduleId))
    .filter((i) => !wait.has(i.id) && i.status === 'retired' && i.type === 'mcq' && !i.paper && !orphan(i) && !SPOKEN.test(i.prompt) && uneven(i.options) && (i.flagReason === LENGTH_REASON || i.flagReason === OLD_REASON))
    .slice(0, LENGTH_BATCH);
  return todo.length ? eachHalf('length', 'Out of use until its options are evened', todo, evenBatch) : null;
}

async function evenBatch(todo: Item[]): Promise<number> {
  const d = await db();
  const out = await callJSON<{ questions: { n: number; options: NewOption[] }[] }>({
    purpose: 'multiple choice option lengths',
    tier: 'BULK',
    system: LENGTH_SYSTEM,
    user: todo.map((it, k) => `${k + 1}. ${it.prompt}\n   OPTIONS (the right one is ${it.correctIndex + 1}): \n${it.options.map((o, j) => `   ${j + 1}) ${o} [${it.distractorWhy[j] ?? ''}]`).join('\n')}`).join('\n\n'),
    schema: SCHEMA,
    maxTokens: 8_000,
    expectedOutputTokens: 1000,
    effort: 'low',
  });
  const given = new Map((out.questions ?? []).map((q) => [q.n, q.options]));
  let n = 0;
  for (const [k, it] of todo.entries()) {
    const next = applyEvenOptions(it, inPlace([it.correctIndex], 4, given.get(k + 1) ?? []) ?? []);
    if (!next) continue;
    await d.put('items', next);
    n++;
  }
  notifyChange();
  return n;
}
