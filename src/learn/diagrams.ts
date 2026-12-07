/**
 * Older written questions (written before diagram questions existed): the write-ahead computer (subscription) looks
 * at them 20 at a time and, where the best exam answer would include a labelled diagram, adds one: what to draw, the
 * model diagram, and a marking point for it. Only real scientific drawings count, never a flowchart or table. Every question looked at is marked as checked, so it's asked once.
 */
import { byModule, db, notifyChange } from '../db';
import { callJSON, orSkip } from '../ai/client';
import { DRAWING_MODEL, DRAWING_RULE, VISUAL_OUT, toVisual, type VisualOut } from '../ai/prompts';
import type { Item } from '../types';
import { diagramPoint } from '../engine/generate';

export const DIAGRAM_BATCH = 20;

const SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: { ...VISUAL_OUT, properties: { n: { type: 'integer' }, ask: { type: 'string' }, ...(VISUAL_OUT as any).properties }, required: ['n', 'ask', ...(VISUAL_OUT as any).required] },
    },
  },
  required: ['questions'],
  additionalProperties: false,
};

export const DIAGRAMS_SYSTEM = `You review written exam-practice questions for a second-year Biological Sciences undergraduate. For each question whose best exam answer would include ${DRAWING_RULE} Return: n (its number), ask (what to draw, at most 14 words, e.g. "a labelled diagram of a lac operon, showing where the repressor binds") and the model diagram: kind "parts", title, and items = ${DRAWING_MODEL}, built only from the question and its model answer. Leave out every question that doesn't need a diagram; most won't.`;

/** A drawing's model: only a list of labelled features counts (a flowchart, cycle or table is not a diagram). */
export const drawing = (v: VisualOut | undefined) => (v?.kind === 'parts' ? toVisual(v) : undefined);

/** Questions that asked for a flowchart, cycle or table as their "diagram": drop it and its marking point. No AI. */
export async function dropNonDrawings(moduleId: string): Promise<number> {
  const bad = (await byModule('items', moduleId)).filter((i) => i.diagram && i.diagram.model.kind !== 'parts');
  const d = await db();
  for (const it of bad) {
    const { diagram: _, ...rest } = it;
    await d.put('items', { ...rest, rubric: it.rubric.filter((r) => !r.point.startsWith('Diagram:')), editedAt: Date.now() } as Item);
  }
  if (bad.length) notifyChange();
  return bad.length;
}

/** One batch for a module. Returns how many questions got a diagram (null when none were left to check). */
export async function addDiagrams(moduleId: string): Promise<number | null> {
  const todo = (await byModule('items', moduleId)).filter((i) => i.status === 'active' && i.type === 'short' && !i.diagram && !i.diagramChecked).slice(0, DIAGRAM_BATCH);
  if (!todo.length) return null;
  const out = await orSkip(callJSON<{ questions: (VisualOut & { n: number; ask: string })[] }>({
    purpose: 'diagram questions',
    tier: 'BULK',
    system: DIAGRAMS_SYSTEM,
    user: todo.map((it, k) => `${k + 1}. QUESTION: ${it.prompt}\n   MODEL ANSWER: ${it.answer}`).join('\n\n'),
    schema: SCHEMA,
    maxTokens: 16_000,
    expectedOutputTokens: 1500,
    effort: 'low',
  }), { questions: [] });
  const add = new Map((out.questions ?? []).map((q) => [q.n, q]));
  const d = await db();
  let n = 0;
  for (const [k, it] of todo.entries()) {
    const q = add.get(k + 1);
    const model = q?.ask?.trim() ? drawing(q) : undefined;
    if (model) n++;
    await d.put('items', model
      ? { ...it, diagramChecked: true, diagram: { ask: q!.ask.trim(), model }, rubric: [...it.rubric, diagramPoint(q!.ask)], editedAt: Date.now() }
      : { ...it, diagramChecked: true, editedAt: Date.now() });
  }
  notifyChange();
  return n;
}
