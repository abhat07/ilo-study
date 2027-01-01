/** Hints written ahead for active questions, shown only when the student asks. */
import { REVIEWS_IN_ANKI } from '../anki';
import { byModule, db, notifyChange } from '../db';
import { callJSON, RefusedError } from '../ai/client';
import { clearGaps, noteGap, questionGap, waiting } from './gaps';
import type { Item } from '../types';
import { dataText } from '../engine/itemText';

export const HINT_BATCH = 20;

export const HINT_SYSTEM = `You write one hint for each exam-practice question, for a second-year Biological Sciences undergraduate who is stuck. The hint is shown before they answer, so it must help them retrieve the answer themselves and never give it away.

- One sentence, at most 25 words, in plain British English.
- Point to the idea, mechanism or first step to think about, or ask a guiding question. Be specific to this question: "think about the lecture" is useless.
- Never state the answer, a synonym or abbreviation of it, its first letter or its length. For multiple choice or select-all, never say or imply which options are right or wrong, or how many are right. Do not use the distinctive words of a right option or name the features the right options are about (if they are higher throughput and lower cost, mentioning throughput or cost gives it away); point to the underlying principle that separates right from wrong. For a calculation, name the relationship or first step, never a number from the working, and check it against the METHOD: a hint that leads to a different answer is worse than none. For an ordering question, ask about one dependency between two steps (what must already exist before another step can work?); never list or paraphrase the steps in order. For a written question, ask about the area one marking point covers without stating the point; never list what to cover, and a hint copied out as the answer must earn no marks.
- Say only what the question, answer and method support; add no other facts.
- Do not repeat the question, and do not mention the lecture, a slide or these instructions.

Return a hint for every question, with its number n.`;

const SCHEMA = {
  type: 'object',
  properties: { questions: { type: 'array', items: { type: 'object', properties: { n: { type: 'integer' }, hint: { type: 'string' } }, required: ['n', 'hint'], additionalProperties: false } } },
  required: ['questions'],
  additionalProperties: false,
};

const normalise = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}.]+/gu, ' ').replace(/(?<!\d)\.|\.(?!\d)/g, ' ').trim().replace(/\s+/g, ' ');

export function givesAway(it: Item, hint: string): boolean {
  const answers = it.type === 'cloze' ? [it.answer, ...it.acceptedAnswers]
    : it.type === 'number' ? [it.answer]
      : it.type === 'mcq' ? [it.options[it.correctIndex] ?? '']
        : it.type === 'multi' ? (it.correctIndices ?? []).map((i) => it.options[i] ?? '')
          : [];
  const text = ` ${normalise(hint)} `;
  return answers.some((answer) => {
    const word = normalise(answer);
    return !!word && text.includes(` ${word} `);
  });
}

function block(it: Item, n: number): string {
  const answer = it.type === 'mcq' ? (it.options[it.correctIndex] ?? '')
    : it.type === 'multi' ? (it.correctIndices ?? []).map((i) => it.options[i] ?? '').join(' | ')
      : it.type === 'order' ? it.steps.join(' → ')
        : it.answer;
  return `${n}. [${it.type}] ${it.prompt}${it.data ? `\nDATA: ${dataText(it.data)}` : ''}${it.options.length ? `\nOPTIONS: ${it.options.join(' | ')}` : ''}\nANSWER: ${answer}${it.type === 'number' ? `\nMETHOD: ${it.explanation}` : ''}${it.type === 'short' && it.rubric.length ? `\nMARKING POINTS: ${it.rubric.map((p) => p.point).join(' | ')}` : ''}`;
}

/** Hints by question id. A declined batch is halved until only the question that caused it goes without; any left out of a reply are asked for again. */
async function ask(items: Item[], declined: Set<string>): Promise<Map<string, string>> {
  let out: { questions: { n: number; hint: string }[] };
  try {
    out = await callJSON<{ questions: { n: number; hint: string }[] }>({
      purpose: 'question hints', tier: 'BULK', system: HINT_SYSTEM,
      user: items.map((it, i) => block(it, i + 1)).join('\n\n'), schema: SCHEMA, maxTokens: 16_000, expectedOutputTokens: 1500, effort: 'medium',
    });
  } catch (e) {
    if (!(e instanceof RefusedError)) throw e;
    if (items.length === 1) { declined.add(items[0].id); return new Map(); }
    const half = Math.ceil(items.length / 2);
    return new Map([...(await ask(items.slice(0, half), declined)), ...(await ask(items.slice(half), declined))]);
  }
  const got = new Map((out.questions ?? []).filter((q) => items[q.n - 1]).map((q) => [items[q.n - 1].id, q.hint]));
  const missing = items.filter((it) => !got.has(it.id));
  return got.size && missing.length ? new Map([...got, ...(await ask(missing, declined))]) : got;
}

/** Write one batch of hints for a module. Evidence and link questions are only material for Anki cards now, so they get none. Null means there are none left to write. */
export async function writeHints(moduleId: string): Promise<number | null> {
  const wait = await waiting('hint');
  const todo = (await byModule('items', moduleId)).filter((it) => it.status === 'active' && it.hint === undefined && !wait.has(it.id) && !(REVIEWS_IN_ANKI && (it.evidence || it.crossLink?.length)))
    .sort((a, b) => Number(b.seenCount > 0) - Number(a.seenCount > 0)
      || (a.lectureId ? b.lectureId ? a.lectureId.localeCompare(b.lectureId, undefined, { numeric: true }) : -1 : b.lectureId ? 1 : 0))
    .slice(0, HINT_BATCH);
  if (!todo.length) return null;
  const declined = new Set<string>(), replies = await ask(todo, declined);
  const d = await db();
  let written = 0;
  for (let i = 0; i < todo.length; i++) {
    if (declined.has(todo[i].id)) { await noteGap('hint', todo[i].id, questionGap('No hint', todo[i])); continue; }
    const tx = d.transaction('items', 'readwrite');
    const current = await tx.store.get(todo[i].id);
    if (current) {
      const reply = (replies.get(todo[i].id) ?? '').trim();
      const hint = reply && !givesAway(current, reply) ? reply : '';
      await tx.store.put({ ...current, hint, editedAt: Date.now() });
      if (hint) written++;
    }
    await tx.done;
  }
  await clearGaps('hint', todo.filter((i) => !declined.has(i.id)).map((i) => i.id));
  notifyChange();
  return written;
}
