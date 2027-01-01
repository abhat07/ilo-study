import { byModule, db, notifyChange } from '../db';
import { callJSON } from '../ai/client';
import { eachHalf, waiting } from './gaps';
import { DRAWING_WORDS } from '../engine/generate';
import type { Item } from '../types';

export const DIAGRAM_BATCH = 20;

/** Remove drawing marks from legacy questions while keeping model diagrams for feedback. */
export async function dropDrawings(moduleId: string): Promise<number> {
  const items = (await byModule('items', moduleId)).filter((item) => item.rubric.some((point) => point.point.startsWith('Diagram:')));
  if (!items.length) return 0;
  const store = await db();
  for (const item of items) {
    await store.put('items', { ...item, rubric: item.rubric.filter((point) => !point.point.startsWith('Diagram:')), editedAt: Date.now() });
  }
  notifyChange();
  return items.length;
}

const REWORD_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          n: { type: 'integer' },
          action: { type: 'string', enum: ['rewrite', 'retire'] },
          prompt: { type: 'string' },
          answer: { type: 'string' },
          guide: { type: 'string' },
          rubric: { type: 'array', items: { type: 'object', properties: { point: { type: 'string' }, marks: { type: 'integer' } }, required: ['point', 'marks'], additionalProperties: false } },
        },
        required: ['n', 'action', 'prompt', 'answer', 'guide', 'rubric'],
        additionalProperties: false,
      },
    },
  },
  required: ['questions'],
  additionalProperties: false,
};

export const REWORD_DRAWINGS_SYSTEM = `You rewrite exam-practice questions for a second-year Biological Sciences undergraduate so they can be answered entirely in words. Never ask the student to draw, sketch, label a drawing, include a diagram, or rely on information that can only be shown in a picture. For example, change "Draw and label X" to "Describe the structure of X, naming each part and where it sits". Keep the science and question type the same. Return a new prompt, model answer, guide and rubric. Replace every drawing rubric point with an equivalent written point. The rewritten rubric MUST have exactly the same total marks as the original rubric. If a question cannot sensibly be answered in words, retire it. Return one result for every numbered question.`;

/** Rewrite legacy questions whose wording still relies on drawing. Null means none remain to check. */
export async function rewordDrawingQuestions(moduleId: string): Promise<number | null> {
  const wait = await waiting('drawing');
  const todo = (await byModule('items', moduleId))
    .filter((item) => item.status === 'active' && !item.paper && !item.drawingFree && !wait.has(item.id) && [item.prompt, item.answer, item.guide ?? '', ...item.rubric.map((point) => point.point)].some((text) => DRAWING_WORDS.test(text)))
    .slice(0, DIAGRAM_BATCH);
  return todo.length ? eachHalf('drawing', 'Still asks for a drawing', todo, rewordBatch) : null;
}

async function rewordBatch(todo: Item[]): Promise<number> {
  const out = await callJSON<{ questions: { n: number; action: 'rewrite' | 'retire'; prompt: string; answer: string; guide: string; rubric: { point: string; marks: number }[] }[] }>({
    purpose: 'reword drawing questions',
    tier: 'BULK',
    system: REWORD_DRAWINGS_SYSTEM,
    user: todo.map((item, index) => `${index + 1}. [${item.type}] PROMPT: ${item.prompt}\nANSWER: ${item.answer}\nGUIDE: ${item.guide ?? ''}\nRUBRIC (point — marks): ${item.rubric.map((point) => `${point.point} — ${point.marks}`).join('; ')}`).join('\n\n'),
    schema: REWORD_SCHEMA,
    maxTokens: 16_000,
    expectedOutputTokens: 1800,
    effort: 'low',
  });
  const results = new Map((out.questions ?? []).map((question) => [question.n, question]));
  const store = await db();
  let changed = 0;
  for (const [index, item] of todo.entries()) {
    const result = results.get(index + 1);
    if (!result) continue;
    if (result.action === 'retire') {
      await store.put('items', { ...item, status: 'retired', flagReason: 'Could not be rewritten as a written question', drawingFree: true, editedAt: Date.now() });
      changed++;
      continue;
    }
    const oldTotal = item.rubric.reduce((sum, point) => sum + point.marks, 0);
    const newTotal = result.rubric.reduce((sum, point) => sum + point.marks, 0);
    const asksToDraw = [result.prompt, ...result.rubric.map((point) => point.point)].some((text) => DRAWING_WORDS.test(text));
    if (oldTotal !== newTotal || asksToDraw || !result.prompt.trim() || !result.answer.trim()) {
      // a failed rewrite is never retried (it would block the queue): a prompt that still asks for a drawing is retired, anything else stays as it is
      const retire = DRAWING_WORDS.test(item.prompt);
      await store.put('items', { ...item, ...(retire ? { status: 'retired' as const, flagReason: 'Could not be rewritten as a written question' } : {}), drawingFree: true, editedAt: Date.now() });
      changed++;
      continue;
    }
    await store.put('items', {
      ...item,
      hint: undefined,
      prompt: result.prompt.trim(),
      answer: result.answer.trim(),
      guide: result.guide.trim(),
      rubric: result.rubric,
      drawingFree: true,
      editedAt: Date.now(),
    });
    changed++;
  }
  if (changed) notifyChange();
  return changed;
}
