/**
 * Older written questions (written before diagram questions existed): the write-ahead computer (subscription) looks
 * at them 20 at a time and, where the best exam answer would include a labelled diagram, adds one: what to draw, the
 * model diagram, and a marking point for it. Only real scientific drawings count, never a flowchart or table. Every question looked at is marked as checked, so it's asked once.
 * Drawings that only repeat the written answer are removed again (dropRedundantDrawings), so the box is kept for real diagrams.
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

/** The question as a plain written answer: no drawing box, no marking point for a drawing. */
const withoutDrawing = (it: Item): Item => {
  const { diagram: _, ...rest } = it;
  return { ...rest, rubric: it.rubric.filter((r) => !r.point.startsWith('Diagram:')), editedAt: Date.now() } as Item;
};

/** Questions that asked for a flowchart, cycle or table as their "diagram": drop it and its marking point. No AI. */
export async function dropNonDrawings(moduleId: string): Promise<number> {
  const bad = (await byModule('items', moduleId)).filter((i) => i.diagram && i.diagram.model.kind !== 'parts');
  const d = await db();
  for (const it of bad) await d.put('items', withoutDrawing(it));
  if (bad.length) notifyChange();
  return bad.length;
}

export const REDUNDANT_SYSTEM = `You review exam-practice questions for a second-year Biological Sciences undergraduate that ask for a drawing as well as a written answer. A drawing earns its place only when it shows something words convey poorly: spatial layout, orientation, where things sit on a molecule, map or cell, the shape of a graph, or a pedigree. Return the numbers of the questions whose drawing adds nothing: the model diagram is just a labelled list of the points the model answer already makes in words. Most real structural drawings stay.`;

const REDUNDANT_SCHEMA = { type: 'object', properties: { redundant: { type: 'array', items: { type: 'integer' } } }, required: ['redundant'], additionalProperties: false };

/** One batch: drawings that only repeat the written answer are removed, the rest are kept for good. Null when none are left. */
export async function dropRedundantDrawings(moduleId: string): Promise<number | null> {
  const todo = (await byModule('items', moduleId)).filter((i) => i.status === 'active' && i.diagram && !i.drawingKept).slice(0, DIAGRAM_BATCH);
  if (!todo.length) return null;
  const out = await orSkip(callJSON<{ redundant: number[] }>({
    purpose: 'redundant drawings',
    tier: 'BULK',
    system: REDUNDANT_SYSTEM,
    user: todo.map((it, k) => `${k + 1}. QUESTION: ${it.prompt}\n   DRAW: ${it.diagram!.ask}\n   MODEL DIAGRAM: ${it.diagram!.model.items.map((x) => `${x.label} (${x.detail})`).join('; ')}\n   MODEL ANSWER: ${it.answer}`).join('\n\n'),
    schema: REDUNDANT_SCHEMA,
    maxTokens: 4000,
    expectedOutputTokens: 200,
    effort: 'low',
  }), null);
  if (!out) return 0; // try again next run
  const cut = new Set(out.redundant ?? []);
  const d = await db();
  for (const [k, it] of todo.entries()) await d.put('items', cut.has(k + 1) ? withoutDrawing(it) : { ...it, drawingKept: true, editedAt: Date.now() });
  notifyChange();
  return cut.size;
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
      ? { ...it, diagramChecked: true, drawingKept: true, diagram: { ask: q!.ask.trim(), model }, rubric: [...it.rubric, diagramPoint(q!.ask)], editedAt: Date.now() }
      : { ...it, diagramChecked: true, editedAt: Date.now() });
  }
  notifyChange();
  return n;
}

export const DRAW_SYSTEM = `You draw the model diagram for an exam answer, for a second-year Biological Sciences undergraduate: the labelled scientific drawing a strong student would sketch, as clean textbook-style SVG. Draw the biology itself (molecules, chromosomes, cells, gels, graphs, pedigrees: whatever the question asks for) in a clear schematic style, never a list of boxes or a flowchart. Show every feature listed, each labelled with a short label and a thin leader line to the exact part it names. Get the science right: positions, orientations, order and proportions must match the model answer.

SVG rules: one <svg> element with xmlns="http://www.w3.org/2000/svg" and viewBox="0 0 640 420" (taller up to 640 if needed); first child a white rect filling it; flat fills in a few muted colours with dark (#1f2937) outlines; text in font-family="Helvetica, Arial, sans-serif", at least 13px, dark, never overlapping other text or crossing the drawing; a short title at the top. No scripts, images, links, foreignObject, CSS animations or external fonts. Keep it under 14,000 characters.`;

const DRAW_SCHEMA = { type: 'object', properties: { svg: { type: 'string' } }, required: ['svg'], additionalProperties: false };

/** A drawing is kept only if it is one self-contained SVG with nothing that could run or load. */
export const safeSvg = (s: string | undefined): string => {
  const t = (s ?? '').trim();
  return /^<svg[\s>]/.test(t) && /<\/svg>$/.test(t) && t.length < 20_000 && !/<script|<foreignObject|<image|\son[a-z]+\s*=|href\s*=|@import|url\(\s*['"]?(https?:|\/\/)/i.test(t) ? t : '';
};

/** Draw the model diagram for up to `max` kept drawing questions that don't have one yet. Returns how many were drawn, and how many tried (null: none left). */
export async function drawModels(moduleId: string, max = 6): Promise<{ drawn: number; tried: number } | null> {
  const todo = (await byModule('items', moduleId)).filter((i) => i.status === 'active' && i.diagram && i.drawingKept && i.diagram.svg === undefined).slice(0, max);
  if (!todo.length) return null;
  const d = await db();
  let n = 0, tried = 0;
  for (const it of todo) {
    const out = await orSkip(callJSON<{ svg: string }>({
      purpose: 'model drawing',
      tier: 'MARK',
      system: DRAW_SYSTEM,
      user: `QUESTION: ${it.prompt}\n\nDRAW: ${it.diagram!.ask}\n\nFEATURES TO SHOW:\n${it.diagram!.model.items.map((x) => `- ${x.label}: ${x.detail}`).join('\n')}\n\nMODEL ANSWER: ${it.answer}`,
      schema: DRAW_SCHEMA,
      maxTokens: 12_000,
      expectedOutputTokens: 4000,
      effort: 'medium',
    }), null);
    if (!out) continue; // try again next run
    const svg = safeSvg(out.svg);
    await d.put('items', { ...it, diagram: { ...it.diagram!, svg }, editedAt: Date.now() });
    tried++;
    if (svg) n++;
  }
  notifyChange();
  return { drawn: n, tried };
}
