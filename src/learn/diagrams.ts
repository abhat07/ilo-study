import { byModule, db, notifyChange } from '../db';
import { callJSON, orSkip } from '../ai/client';
import { DRAWING_WORDS } from '../engine/generate';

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
  const todo = (await byModule('items', moduleId))
    .filter((item) => item.status === 'active' && !item.paper && !item.drawingFree && [item.prompt, item.answer, item.guide ?? '', ...item.rubric.map((point) => point.point)].some((text) => DRAWING_WORDS.test(text)))
    .slice(0, DIAGRAM_BATCH);
  if (!todo.length) return null;
  const out = await orSkip(callJSON<{ questions: { n: number; action: 'rewrite' | 'retire'; prompt: string; answer: string; guide: string; rubric: { point: string; marks: number }[] }[] }>({
    purpose: 'reword drawing questions',
    tier: 'BULK',
    system: REWORD_DRAWINGS_SYSTEM,
    user: todo.map((item, index) => `${index + 1}. [${item.type}] PROMPT: ${item.prompt}\nANSWER: ${item.answer}\nGUIDE: ${item.guide ?? ''}\nRUBRIC (point — marks): ${item.rubric.map((point) => `${point.point} — ${point.marks}`).join('; ')}`).join('\n\n'),
    schema: REWORD_SCHEMA,
    maxTokens: 16_000,
    expectedOutputTokens: 1800,
    effort: 'low',
  }), null);
  if (!out) return 0;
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

export const DRAW_SYSTEM = `You draw a model diagram for feedback on an exam answer, for a second-year Biological Sciences undergraduate: the labelled scientific drawing a strong student would sketch, as clean textbook-style SVG. Draw the biology itself (molecules, chromosomes, cells, gels, graphs, pedigrees: whatever the question asks for) in a clear schematic style, never a list of boxes or a flowchart. Show every feature listed, each labelled with a short label and a thin leader line to the exact part it names. Get the science right: positions, orientations, order and proportions must match the model answer.

SVG rules: one <svg> element with xmlns="http://www.w3.org/2000/svg" and viewBox="0 0 640 420" (taller up to 640 if needed); first child a white rect filling it; flat fills in a few muted colours with dark (#1f2937) outlines; text in font-family="Helvetica, Arial, sans-serif", at least 13px, dark, never overlapping other text or crossing the drawing; a short title at the top. No scripts, images, links, foreignObject, CSS animations or external fonts. Keep it under 14,000 characters.`;

const DRAW_SCHEMA = { type: 'object', properties: { svg: { type: 'string' } }, required: ['svg'], additionalProperties: false };

/** A model diagram is kept only if it is a self-contained SVG with no executable or external content. */
export const safeSvg = (s: string | undefined): string => {
  const t = (s ?? '').trim();
  return /^<svg[\s>]/.test(t) && /<\/svg>$/.test(t) && t.length < 20_000 && !/<script|<foreignObject|<image|\son[a-z]+\s*=|href\s*=|@import|url\(\s*['"]?(https?:|\/\/)/i.test(t) ? t : '';
};

/** Draw missing model diagrams for feedback; this runs on the subscribed Mac writer. */
export async function drawModels(moduleId: string, max = 6): Promise<{ drawn: number; tried: number } | null> {
  const todo = (await byModule('items', moduleId)).filter((item) => item.status === 'active' && item.diagram && item.diagram.svg === undefined).slice(0, max);
  if (!todo.length) return null;
  const store = await db();
  let drawn = 0, tried = 0;
  for (const item of todo) {
    const out = await orSkip(callJSON<{ svg: string }>({
      purpose: 'model drawing',
      tier: 'MARK',
      system: DRAW_SYSTEM,
      user: `QUESTION: ${item.prompt}\n\nMODEL DIAGRAM ASK: ${item.diagram!.ask}\n\nFEATURES TO SHOW:\n${item.diagram!.model.items.map((feature) => `- ${feature.label}: ${feature.detail}`).join('\n')}\n\nMODEL ANSWER: ${item.answer}`,
      schema: DRAW_SCHEMA,
      maxTokens: 12_000,
      expectedOutputTokens: 4000,
      effort: 'medium',
    }), null);
    if (!out) continue;
    const svg = safeSvg(out.svg);
    await store.put('items', { ...item, diagram: { ...item.diagram!, svg }, editedAt: Date.now() });
    tried++;
    if (svg) drawn++;
  }
  if (tried) notifyChange();
  return { drawn, tried };
}
