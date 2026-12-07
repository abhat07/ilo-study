/**
 * Quality check of older questions (written before the self-contained rules): the write-ahead computer
 * (subscription) reads them 20 at a time. A question that leans on the lecture (refers to "the passage", "the
 * lecturer" or a slide, copies spoken phrasing, or blanks a word only the lecture pins down) is rewritten to stand
 * on its own with the context it needs; one that can't be saved is retired. Its answers so far still count.
 * Every question looked at is marked, so each is checked once. Past-paper questions are left as they are.
 */
import { byModule, db, notifyChange } from '../db';
import { callJSON, orSkip } from '../ai/client';
import { QUESTION_QUALITY } from '../ai/prompts';
import { DRAWING_WORDS } from '../engine/generate';
import type { Item } from '../types';

export const AUDIT_BATCH = 20;

const SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          n: { type: 'integer' },
          action: { type: 'string', enum: ['fix', 'retire'] },
          prompt: { type: 'string' },
          answer: { type: 'string' },
          accepted_answers: { type: 'array', items: { type: 'string' } },
          options: { type: 'array', items: { type: 'string' } },
        },
        required: ['n', 'action', 'prompt', 'answer', 'accepted_answers', 'options'],
        additionalProperties: false,
      },
    },
  },
  required: ['questions'],
  additionalProperties: false,
};

export const AUDIT_SYSTEM = `You check exam-practice questions for a second-year Biological Sciences undergraduate. The student sees only the question, never the lecture, so each must stand on its own.

${QUESTION_QUALITY}

Return only the questions that break these rules: they mention the passage, lecture, lecturer or a slide; copy spoken phrasing; leave out context the answer depends on; test the lecturer's own words, metaphors or examples rather than the science; or ask for a diagram, drawing, sketch or flowchart without a drawing box (reword it to ask for a written answer; a question marked "has a drawing box" may ask for its drawing).
- action "fix": rewrite it so it stands on its own and tests the same science, adding the context it needs from the SOURCE. Keep the same type. For a cloze, the prompt keeps exactly one "____" and its answer must fit with only one scientifically correct answer. Give prompt; answer and accepted_answers only if they change (else "" and []); options only if they change, in the same order and number (else []).
- action "retire": it can't be saved, e.g. it only tests the lecturer's wording or an aside (prompt "", answer "", [] for the rest).
Most questions are fine; return questions: [] when none break the rules.`;

/** One batch for a module. Returns how many questions were fixed or retired (null: none left to check). */
export async function auditQuestions(moduleId: string): Promise<number | null> {
  const todo = (await byModule('items', moduleId)).filter((i) => i.status === 'active' && !i.paper && !i.qualityChecked).slice(0, AUDIT_BATCH);
  if (!todo.length) return null;
  const out = await orSkip(callJSON<{ questions: { n: number; action: 'fix' | 'retire'; prompt: string; answer: string; accepted_answers: string[]; options: string[] }[] }>({
    purpose: 'question audit',
    tier: 'BULK',
    system: AUDIT_SYSTEM,
    user: todo.map((it, k) => `${k + 1}. [${it.type}${it.diagram ? ', has a drawing box' : ''}] ${it.prompt}${it.options.length ? `\n   OPTIONS: ${it.options.join(' | ')}` : ''}\n   ANSWER: ${it.answer}\n   SOURCE: ${it.source.quote}`).join('\n\n'),
    schema: SCHEMA,
    maxTokens: 16_000,
    expectedOutputTokens: 1500,
    effort: 'low',
  }), { questions: [] });
  const verdict = new Map((out.questions ?? []).map((q) => [q.n, q]));
  const d = await db();
  let n = 0;
  for (const [k, it] of todo.entries()) {
    const q = verdict.get(k + 1);
    // no drawing box: no marking point for a drawing
    let next: Item = { ...it, qualityChecked: true, editedAt: Date.now(), ...(it.diagram ? {} : { rubric: it.rubric.filter((r) => !DRAWING_WORDS.test(r.point)) }) };
    if (q?.action === 'retire') {
      next = { ...next, status: 'retired', flagReason: 'Needed the lecture to answer (quality check)' };
      n++;
    } else if (q?.action === 'fix' && q.prompt.trim() && (it.type !== 'cloze' || q.prompt.split('____').length === 2)) {
      next = {
        ...next,
        prompt: q.prompt.trim(),
        ...(q.answer.trim() ? { answer: q.answer.trim() } : {}),
        ...(q.accepted_answers.length ? { acceptedAnswers: q.accepted_answers } : {}),
        ...(q.options.length === it.options.length && q.options.length ? { options: q.options } : {}),
      };
      n++;
    }
    await d.put('items', next);
  }
  notifyChange();
  return n;
}
