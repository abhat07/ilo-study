/**
 * Quality and marking-point checks of older questions: the write-ahead computer
 * (subscription) reads them 20 at a time. A question that leans on the lecture (refers to "the passage", "the
 * lecturer" or a slide, copies spoken phrasing, or blanks a word only the lecture pins down) is rewritten to stand
 * on its own with the context it needs; one that can't be saved is retired. Its answers so far still count.
 * Every question looked at is marked, so each is checked once. Past-paper questions are left as they are.
 * A second check (auditRubrics) drops marking points the question never asks for. The cheap model only suggests; the
 * stronger one must agree to each, and a question that would lose over half its points is left alone. An evidence card's
 * points are first split into one sentence each, so the marker has no bundle of facts to split up itself.
 */
import { byModule, db, notifyChange } from '../db';
import { callJSON } from '../ai/client';
import { eachHalf, waiting } from './gaps';
import { QUESTION_QUALITY } from '../ai/prompts';
import type { Item } from '../types';
import { dataText } from '../engine/itemText';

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
        },
        required: ['n', 'action', 'prompt', 'answer', 'accepted_answers'],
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
- action "fix": rewrite it so it stands on its own and tests the same science, adding the context it needs from the SOURCE. Keep the same type. For a cloze, the prompt keeps exactly one "____" and its answer must fit with only one scientifically correct answer. Give prompt; answer and accepted_answers only if they change (else "" and []). A question's options can't be changed: fix its prompt only if every option still fits it and stays right or wrong, else retire it.
- action "retire": it can't be saved, e.g. it only tests the lecturer's wording or an aside (prompt "", answer "", [] for the rest).
Most questions are fine; return questions: [] when none break the rules.`;

const listOf = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties: { questions: { type: 'array', items: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } } },
  required: ['questions'],
  additionalProperties: false,
});
const RUBRIC_SCHEMA = listOf({ n: { type: 'integer' }, drop: { type: 'array', items: { type: 'integer' } } });
// asked_by comes first, so the question is searched for the point before anything is decided
const CONFIRM_SCHEMA = listOf({ n: { type: 'integer' }, point: { type: 'integer' }, asked_by: { type: 'string' }, remove: { type: 'boolean' } });

const ASKED = `The student sees only the question (and its data, if given). A marking point is asked for if a well-prepared student reading only the question would know that idea is wanted. It need not be named: a direct answer to any part of the question, or a step needed to explain what was asked, counts as asked. An extra fact, further consequence, named example or technique detail the question never asks for does not.`;

export const RUBRIC_AUDIT_SYSTEM = `${ASKED}

Check each question part by part (each "and", "why", "how", "state", "compare" is its own part). Return only questions with at least one marking point that is not asked for, with those point numbers in drop. Most questions are fine: return [].`;

export const RUBRIC_CONFIRM_SYSTEM = `You are the second check before a marking point is permanently removed from an exam-practice question. ${ASKED}

A first check suggested removing the points listed under SUGGESTED. It is often wrong. For each suggested point return n (the question), point (its number) and:
- asked_by: the exact words of the question that ask for this idea, or "" if none do. Look at every part of the question. If the point answers a part that no remaining point answers, quote that part.
- remove: true only if asked_by is "" and the remaining points still make a complete, sensible mark scheme for every part of the question. If in doubt, false.`;

const rubricBlock = (it: Item, n: number) =>
  `${n}. QUESTION: ${it.prompt}${it.data ? `\nDATA: ${dataText(it.data)}` : ''}\nMODEL ANSWER: ${it.answer}\nMARKING POINTS:\n${it.rubric.map((p, k) => `${k + 1}. ${p.point} (${p.marks})`).join('\n')}`;

/** An evidence card's "What was done" and "What it found and showed" points, one sentence each (not split after an initial: T. H. Morgan). */
export const splitEvidence = (rubric: Item['rubric']): Item['rubric'] => rubric.flatMap((r) => {
  const [, head, text] = /^(What was done: |What it found and showed: )(.+)$/s.exec(r.point) ?? [];
  return text ? text.split(/(?<!\b[A-Z]\.)(?<=[.?!])\s+(?=[A-Z0-9'"])/).map((s) => ({ ...r, point: head + s })) : [r];
});

/** Drop marking points a written question never asks for. Returns how many questions changed (null: none left to check). */
export async function auditRubrics(moduleId: string): Promise<number | null> {
  const [items, wait] = await Promise.all([byModule('items', moduleId), waiting('rubric')]);
  const todo = items.filter((i) => !wait.has(i.id) && i.status === 'active' && i.type === 'short' && !i.paper && i.rubric.length > 0 && (!i.rubricChecked || i.guide)) // one with an old "consider" line was checked as if that line were still shown: check it again
    .sort((a, b) => Number(b.seenCount > 0) - Number(a.seenCount > 0) || Number(!!a.sectionId) - Number(!!b.sectionId)).slice(0, AUDIT_BATCH)
    .map((i) => (i.evidence ? { ...i, rubric: splitEvidence(i.rubric) } : i));
  return todo.length ? eachHalf('rubric', 'Marking points not checked', todo, rubricBatch) : null;
}

async function rubricBatch(todo: Item[]): Promise<number> {
  const out = await callJSON<{ questions: { n: number; drop: number[] }[] }>({
    purpose: 'marking point check', tier: 'BULK', system: RUBRIC_AUDIT_SYSTEM,
    user: todo.map((it, k) => rubricBlock(it, k + 1)).join('\n\n'),
    schema: RUBRIC_SCHEMA, maxTokens: 16_000, expectedOutputTokens: 1500, effort: 'medium',
  });
  // losing over half the points means the mark scheme doesn't fit the question: thinning it out would leave a worse one
  const suggested = new Map((out.questions ?? []).map((q): [number, number[]] => {
    const size = todo[q.n - 1]?.rubric.length ?? 0;
    return [q.n, [...new Set(q.drop)].filter((p) => Number.isInteger(p) && p >= 1 && p <= size)];
  }).filter(([n, drop]) => drop.length && drop.length * 2 <= todo[n - 1].rubric.length));
  const confirmed = suggested.size ? await callJSON<{ questions: { n: number; point: number; asked_by: string; remove: boolean }[] }>({
    purpose: 'marking point second check', tier: 'MARK', system: RUBRIC_CONFIRM_SYSTEM,
    user: [...suggested].map(([n, drop]) => `${rubricBlock(todo[n - 1], n)}\nSUGGESTED: ${drop.join(', ')}`).join('\n\n'),
    schema: CONFIRM_SCHEMA, maxTokens: 8000, expectedOutputTokens: 600, effort: 'medium',
  }) : { questions: [] };
  const d = await db();
  let changed = 0;
  for (const [k, it] of todo.entries()) {
    // both must agree, and the second must have found nothing in the question that asks for it
    const agreed = new Set((confirmed.questions ?? []).filter((c) => c.n === k + 1 && c.remove && !c.asked_by.trim()).map((c) => c.point));
    const drops = (suggested.get(k + 1) ?? []).filter((p) => agreed.has(p));
    const next: Item = { ...it, rubricChecked: true, editedAt: Date.now() };
    delete next.guide; // checked without it, so it isn't checked again
    if (drops.length) {
      next.rubric = it.rubric.filter((_, p) => !drops.includes(p + 1));
      changed++;
    }
    await d.put('items', next);
  }
  notifyChange();
  return changed;
}

/** One batch for a module. Returns how many questions were fixed or retired (null: none left to check). */
export async function auditQuestions(moduleId: string): Promise<number | null> {
  const wait = await waiting('audit');
  const todo = (await byModule('items', moduleId)).filter((i) => i.status === 'active' && !i.paper && !i.qualityChecked && !wait.has(i.id)).slice(0, AUDIT_BATCH);
  return todo.length ? eachHalf('audit', 'Question not checked', todo, auditBatch) : null;
}

async function auditBatch(todo: Item[]): Promise<number> {
  const out = await callJSON<{ questions: { n: number; action: 'fix' | 'retire'; prompt: string; answer: string; accepted_answers: string[] }[] }>({
    purpose: 'question audit',
    tier: 'BULK',
    system: AUDIT_SYSTEM,
    user: todo.map((it, k) => `${k + 1}. [${it.type}] ${it.prompt}${it.options.length ? `\n   OPTIONS: ${it.options.join(' | ')}` : ''}\n   ANSWER: ${it.answer}\n   SOURCE: ${it.source.quote}`).join('\n\n'),
    schema: SCHEMA,
    maxTokens: 16_000,
    expectedOutputTokens: 1500,
    effort: 'low',
  });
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
        hint: undefined,
        prompt: q.prompt.trim(),
        ...(q.answer.trim() && !it.options.length ? { answer: q.answer.trim() } : {}),
        ...(q.accepted_answers.length ? { acceptedAnswers: q.accepted_answers } : {}),
      };
      n++;
    }
    await d.put('items', next);
  }
  notifyChange();
  return n;
}
