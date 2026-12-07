/**
 * Filling the gap in lessons written before exam-style questions existed: the write-ahead computer (Claude Code,
 * your subscription, so no API cost) adds about 4 context questions to each such section (data to read, a
 * calculation, a new scenario, an experiment), so every outcome is tested in context, not only the newer ones.
 *  - A section you haven't started: they go into the lesson, after the steps they use.
 *  - A section you've started or finished: they go into mixed review instead.
 * Sections written since then already include them (`context` is set when a section is written).
 */
import { byModule, db, notifyChange, uid } from '../db';
import type { Item, LearnSection } from '../types';
import { callJSON, type JsonCall } from '../ai/client';
import { MODELS } from '../ai/pricing';
import { EXAM_STYLE, QUESTION_QUALITY, styleBlock, type GenItemOut } from '../ai/prompts';
import { newCard } from '../engine/scheduler';
import { itemFields, validateItem } from '../engine/generate';
import { styleGuide } from '../papers/store';
import { moduleAims } from '../plan/store';
import { LEARN_SCHEMA, lectureMaterial, materialText } from './sections';
import { stepKey } from './points';

export const CONTEXT_PER_SECTION = 4;

export const needsContext = (s: LearnSection) => s.points.length > 0 && !s.context;

const CONTEXT_SCHEMA = {
  type: 'object',
  properties: { questions: (LEARN_SCHEMA as any).properties.questions },
  required: ['questions'],
  additionalProperties: false,
};

export const CONTEXT_SYSTEM = `You add exam-style context questions to one section of a lesson for a second-year Biological Sciences undergraduate at Imperial College London. The lecture's material is given first; the section's teaching steps are listed after it.

${QUESTION_QUALITY}

${EXAM_STYLE}

TASK
- Write exactly ${CONTEXT_PER_SECTION} context questions on this section, varying the kind: interpret data (with data), a calculation (number, only where the material teaches one), a new scenario (transfer = true), an experiment. Most should be written answers (short) or select-all (multi); use data in at least one.
- point_index = the step each question tests (0-based, from the list); passage_id = that step's passage; link_points = [].
- source_quote is copied verbatim from that passage (8-40 words) and supports the idea being applied.
- Don't repeat what the existing questions (listed) already ask.`;

/** The request for one section (null when its lecture has no material any more). */
export async function contextCall(s: LearnSection): Promise<{ call: JsonCall; pid: Map<string, string> } | null> {
  const d = await db();
  const [lecture, ilo, chunks, files, mod, aims] = await Promise.all([
    d.get('lectures', s.lectureId), d.get('ilos', s.iloId), byModule('chunks', s.moduleId), byModule('files', s.moduleId), d.get('modules', s.moduleId), moduleAims(s.moduleId),
  ]);
  if (!lecture || !ilo) return null;
  const material = lectureMaterial(lecture, chunks, new Map(files.map((f) => [f.id, f])));
  const pidOf = new Map(material.passages.map((c, i) => [c.id, `p${i + 1}`]));
  if (!s.points.some((p) => pidOf.has(p.chunkId))) return null;
  const existing = (await Promise.all(s.itemIds.map((id) => d.get('items', id)))).filter(Boolean) as Item[];
  return {
    pid: new Map([...pidOf].map(([c, p]) => [p, c])),
    call: {
      purpose: 'context questions',
      tier: 'BULK',
      system: CONTEXT_SYSTEM,
      prefix: materialText(lecture, mod?.name ?? lecture.moduleId, aims, material),
      user: `ILO ${ilo.id}: ${ilo.text}\n\nSECTION STEPS (index. label: text [passage]):\n${s.points.map((p, i) => `${i}. ${p.label ?? ''}: ${p.text} [${pidOf.get(p.chunkId) ?? '?'}]`).join('\n')}\n\nEXISTING QUESTIONS:\n${existing.map((i) => `- ${i.prompt}`).join('\n')}\n\nWrite the ${CONTEXT_PER_SECTION} context questions.` + styleBlock(await styleGuide(s.moduleId)),
      schema: CONTEXT_SCHEMA,
      maxTokens: 32_000,
      expectedOutputTokens: 4000,
      effort: 'medium',
    },
  };
}

/** Write and save a section's context questions. Returns how many were added (the section is marked done either way). */
export async function addContext(s: LearnSection): Promise<number> {
  const req = await contextCall(s);
  const d = await db();
  if (!req) {
    await d.put('sections', { ...s, context: Date.now() });
    return 0;
  }
  const out = await callJSON<{ questions: (GenItemOut & { point_index: number; passage_id: string })[] }>(req.call);
  const fresh = (await d.get('sections', s.id)) ?? s;
  const items = (await Promise.all(fresh.itemIds.map((id) => d.get('items', id)))).filter(Boolean) as Item[];
  const started = items.some((i) => i.seenCount > 0);
  const now = Date.now();
  const made: Item[] = [];
  for (const g of (out.questions ?? []).slice(0, CONTEXT_PER_SECTION + 1)) {
    const pt = fresh.points[g.point_index];
    if (!pt) continue;
    const chunk = await d.get('chunks', pt.chunkId);
    if (!chunk || validateItem(g, chunk.text)) continue;
    made.push({
      id: uid('it_'), moduleId: s.moduleId, iloIds: [s.iloId], type: g.type,
      level: g.transfer ? 3 : g.type === 'cloze' || g.type === 'mcq' ? 1 : 2, transfer: !!g.transfer, prompt: g.prompt.trim(),
      ...itemFields(g), answer: g.answer.trim(), acceptedAnswers: g.accepted_answers ?? [], explanation: g.explanation,
      elaborationPrompt: g.elaboration_prompt, elaborationAnswer: g.elaboration_answer, beyondMaterials: g.beyond_materials ?? '',
      source: { chunkId: chunk.id, fileName: chunk.fileName, locator: chunk.locator, quote: g.source_quote, chunkHash: chunk.hash },
      cacheKey: `context|${s.id}|${now}|${made.length}`, model: MODELS.BULK, createdAt: now, status: 'active', card: newCard(), seenCount: 0,
      lectureId: s.lectureId,
      // unstarted: part of the lesson, after the step it uses; started: mixed review, taking turns with that step
      ...(started ? { point: stepKey(s.id, g.point_index) } : { sectionId: s.id, kind: 'point' as const, pointIndex: g.point_index }),
    });
  }
  const tx = d.transaction(['items', 'sections'], 'readwrite');
  for (const it of made) await tx.objectStore('items').put(it);
  await tx.objectStore('sections').put({ ...fresh, context: now, updatedAt: now, itemIds: started ? fresh.itemIds : [...fresh.itemIds, ...made.map((i) => i.id)] });
  await tx.done;
  notifyChange();
  return made.length;
}
