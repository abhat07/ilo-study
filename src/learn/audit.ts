/**
 * Quality and marking-point checks of older questions: the write-ahead computer
 * (subscription) reads them 20 at a time. A question that leans on the lecture (refers to "the passage", "the
 * lecturer" or a slide, copies spoken phrasing, or blanks a word only the lecture pins down) is rewritten to stand
 * on its own with the context it needs; one that can't be saved is retired. Its answers so far still count.
 * Every question looked at is marked, so each is checked once. Past-paper questions are left as they are.
 * A second check (auditRubrics) drops marking points the question never asks for, or rewords the question to ask for them.
 */
import { byModule, db, notifyChange } from '../db';
import { callJSON, orSkip } from '../ai/client';
import { QUESTION_QUALITY } from '../ai/prompts';
import type { Item } from '../types';
import { dataText } from '../engine/itemText';
import { DRAWING_WORDS } from '../engine/generate';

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

Return only questions that mention the passage, lecture, lecturer or a slide; copy spoken phrasing; leave out context the answer depends on; or test the lecturer's own words, metaphors or examples rather than the science.
- action "fix": rewrite it so it stands on its own and tests the same science, adding the context it needs from the SOURCE. Keep the same type. For a cloze, the prompt keeps exactly one "____" and its answer must fit with only one scientifically correct answer. Give prompt; answer and accepted_answers only if they change (else "" and []); options only if they change, in the same order and number (else []).
- action "retire": it can't be saved, e.g. it only tests the lecturer's wording or an aside (prompt "", answer "", [] for the rest).
Most questions are fine; return questions: [] when none break the rules.`;

const RUBRIC_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: { n: { type: 'integer' }, drop: { type: 'array', items: { type: 'integer' } }, prompt: { type: 'string' } },
        required: ['n', 'drop', 'prompt'],
        additionalProperties: false,
      },
    },
  },
  required: ['questions'],
  additionalProperties: false,
};

export const RUBRIC_AUDIT_SYSTEM = `The student sees only the question and guide. For each marking point decide whether the question's wording asks for it: a well-prepared student reading only the question would know that idea is wanted. It need not be named, and a direct answer or a step needed to explain what was asked counts as asked; an extra fact, further consequence, named example, or technique detail the question never asks for does not. Return only questions with at least one point that is not asked for. Normally list those points in drop and leave prompt "". Only if dropping would leave no point, or would lose the main idea being tested, instead reword the prompt so it plainly asks for those points, without giving any answer away, keeping all data, scenario and scope, and leave drop []. Never do both. Most questions are fine: return [].`;

/** Check whether short-question marking points are clearly requested by the question. */
export async function auditRubrics(moduleId: string): Promise<number | null> {
  const items = await byModule('items', moduleId);
  const todo = items.filter((i) => i.status === 'active' && i.type === 'short' && !i.paper && !i.evidence && i.rubric.length > 0 && !i.rubricChecked)
    .sort((a, b) => Number(b.seenCount > 0) - Number(a.seenCount > 0) || Number(!!a.sectionId) - Number(!!b.sectionId)).slice(0, AUDIT_BATCH);
  if (!todo.length) return null;
  const out = await orSkip(callJSON<{ questions: { n: number; drop: number[]; prompt: string }[] }>({
    purpose: 'marking point check', tier: 'BULK', system: RUBRIC_AUDIT_SYSTEM,
    user: todo.map((it, k) => `${k + 1}. QUESTION: ${it.prompt}${it.data ? `\nSHOWN WITH IT (never copy into prompt): ${dataText(it.data)}` : ''}${it.guide ? `\nGUIDE: ${it.guide}` : ''}\nMODEL ANSWER: ${it.answer}\nMARKING POINTS:\n${it.rubric.map((p, n) => `${n + 1}. ${p.point} (${p.marks})`).join('\n')}`).join('\n\n'),
    schema: RUBRIC_SCHEMA, maxTokens: 16000, expectedOutputTokens: 1500, effort: 'medium',
  }), { questions: [] });
  const verdict = new Map((out.questions ?? []).map((q) => [q.n, q]));
  const d = await db();
  let changed = 0;
  for (const [k, it] of todo.entries()) {
    const q = verdict.get(k + 1);
    const drops = [...new Set((q?.drop ?? []).filter((n) => Number.isInteger(n) && n >= 1 && n <= it.rubric.length))];
    const rubric = drops.length ? it.rubric.filter((_, n) => !drops.includes(n + 1)) : it.rubric;
    const validDrops = rubric.length > 0 && rubric.length !== it.rubric.length;
    // the data is shown separately: a rewording that copied it in loses the copy
    const prompt = (it.data ? (q?.prompt ?? '').split(dataText(it.data).split('\n')[0])[0] : q?.prompt ?? '').trim();
    const rewrite = !validDrops && !!prompt && !DRAWING_WORDS.test(prompt);
    const next: Item = { ...it, rubricChecked: true, editedAt: Date.now(), ...(validDrops ? { rubric } : {}), ...(rewrite ? { prompt } : {}) };
    if (validDrops && rubric.reduce((n, p) => n + p.marks, 0) < 3) delete next.guide; // a guide is only for 3+ marks
    await d.put('items', next);
    if (validDrops || rewrite) changed++;
  }
  notifyChange();
  return changed;
}

/** One batch for a module. Returns how many questions were fixed or retired (null: none left to check). */
export async function auditQuestions(moduleId: string): Promise<number | null> {
  const todo = (await byModule('items', moduleId)).filter((i) => i.status === 'active' && !i.paper && !i.qualityChecked).slice(0, AUDIT_BATCH);
  if (!todo.length) return null;
  const out = await orSkip(callJSON<{ questions: { n: number; action: 'fix' | 'retire'; prompt: string; answer: string; accepted_answers: string[]; options: string[] }[] }>({
    purpose: 'question audit',
    tier: 'BULK',
    system: AUDIT_SYSTEM,
    user: todo.map((it, k) => `${k + 1}. [${it.type}] ${it.prompt}${it.options.length ? `\n   OPTIONS: ${it.options.join(' | ')}` : ''}\n   ANSWER: ${it.answer}\n   SOURCE: ${it.source.quote}`).join('\n\n'),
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
    let next: Item = { ...it, qualityChecked: true, editedAt: Date.now() };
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
