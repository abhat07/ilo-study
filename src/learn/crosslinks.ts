/**
 * Links between modules: the mark schemes reward synthesis across modules ("synthesis e.g. to AMB"). The
 * write-ahead computer (subscription, no API cost) reads the lesson outlines of two modules and writes a few
 * questions where they genuinely overlap (e.g. a technique in one used to study a process in the other).
 *  - Asked in mixed review only once you've started the related section in BOTH modules.
 *  - Written again (adding new ones) when either module gains at least 3 more lesson sections.
 */
import { byModule, db, kvGet, kvSet, notifyChange } from '../db';
import type { Item, LearnSection, Module } from '../types';
import { callJSON, type JsonCall } from '../ai/client';
import { MODELS } from '../ai/pricing';
import { newCard } from '../engine/scheduler';

export const LINKS_KEY = (a: string, b: string) => `writer:links:${a}|${b}`;
export interface LinksRec { at: number; upd: number; sections: number; prompts: string[] }
const MAX_LINKS = 8;

const str = { type: 'string' };
const SCHEMA = {
  type: 'object',
  properties: {
    links: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          a: str, b: str, prompt: str, answer: str, explanation: str,
          rubric: { type: 'array', items: { type: 'object', properties: { point: str, marks: { type: 'integer' } }, required: ['point', 'marks'], additionalProperties: false } },
        },
        required: ['a', 'b', 'prompt', 'answer', 'explanation', 'rubric'],
        additionalProperties: false,
      },
    },
  },
  required: ['links'],
  additionalProperties: false,
};

export const LINKS_SYSTEM = `You write synoptic exam questions linking two modules for a second-year Biological Sciences undergraduate at Imperial College London. Top marks in their essays need synthesis across modules.

- You get the lesson outlines of both modules: each section has an id (A… or B…), a title and its steps.
- Write up to ${MAX_LINKS} questions, each linking ONE section of module A with ONE section of module B where the content genuinely connects (e.g. a technique from one used to study a process in the other, a shared mechanism, a principle applied in both). Only real links; fewer is better than forced ones. [] if none.
- prompt: a written question (1-2 sentences) that needs both sections to answer well, like part of an essay ("Explain how … could be used to test …", "Compare …", "Use … to explain …").
- answer: a model answer (3-5 sentences) using only what the two outlines teach. rubric: 2-4 points, 1 mark each, drawing on both, and only ideas the question's own wording asks for (a student reading only the question would know each is wanted). explanation: one sentence on why the link matters.
- Don't repeat the existing link questions (listed). Never write the section ids in the question. UK English.`;

const outline = (secs: LearnSection[], tag: string) =>
  secs.map((s, i) => `${tag}${i + 1}: ${s.title} | ${s.points.map((p) => p.label || p.text.split(' ').slice(0, 6).join(' ')).join('; ')}`).join('\n');

export async function linksCall(A: Module, B: Module, sa: LearnSection[], sb: LearnSection[], existing: string[]): Promise<JsonCall> {
  return {
    purpose: 'module links',
    tier: 'BULK',
    system: LINKS_SYSTEM,
    user: `MODULE A: ${A.name} (${A.short})\n${outline(sa, 'A')}\n\nMODULE B: ${B.name} (${B.short})\n${outline(sb, 'B')}\n\nEXISTING LINK QUESTIONS:\n${existing.map((p) => `- ${p}`).join('\n') || '(none)'}`,
    schema: SCHEMA,
    maxTokens: 16_000,
    expectedOutputTokens: 2500,
    effort: 'medium',
  };
}

const ready = (secs: LearnSection[]) => secs.filter((s) => s.points.length).sort((a, b) => a.lectureId.localeCompare(b.lectureId) || a.order - b.order);

/** Write link questions for a pair of modules when there's enough new material. Returns how many were added. */
export async function writeLinks(A: Module, B: Module): Promise<number> {
  if (A.id > B.id) [A, B] = [B, A]; // one record per pair: the writer's module order changes with the exam dates
  const [sa, sb] = [ready(await byModule('sections', A.id)), ready(await byModule('sections', B.id))];
  if (!sa.length || !sb.length) return 0;
  const key = LINKS_KEY(A.id, B.id);
  const rec = await kvGet<LinksRec | undefined>(key, undefined);
  const total = sa.length + sb.length;
  if (rec && total < rec.sections + 3) return 0;
  const out = await callJSON<{ links: { a: string; b: string; prompt: string; answer: string; explanation: string; rubric: { point: string; marks: number }[] }[] }>(
    await linksCall(A, B, sa, sb, rec?.prompts ?? []),
  );
  const d = await db();
  const now = Date.now();
  const made: Item[] = [];
  const start = rec?.prompts.length ?? 0;
  for (const l of (out.links ?? []).slice(0, MAX_LINKS)) {
    const s1 = sa[Number(l.a?.replace(/^A/, '')) - 1];
    const s2 = sb[Number(l.b?.replace(/^B/, '')) - 1];
    if (!s1 || !s2 || !l.prompt?.trim() || !l.answer?.trim() || (l.rubric ?? []).length < 2) continue;
    const chunk = await d.get('chunks', s1.points[0].chunkId);
    if (!chunk) continue;
    const n = start + made.length;
    // alternate which module's mixed review asks it, so both get some
    const home = n % 2 === 0 ? A : B;
    made.push({
      id: `xl_${A.id}_${B.id}_${n}`, moduleId: home.id, iloIds: home.id === A.id ? [s1.iloId, s2.iloId] : [s2.iloId, s1.iloId], type: 'short', level: 3, transfer: false,
      prompt: l.prompt.trim(), options: [], correctIndex: 0, distractorWhy: [], answer: l.answer.trim(), acceptedAnswers: [], steps: [],
      explanation: l.explanation?.trim() ?? '', rubric: l.rubric.map((r) => ({ point: r.point, marks: r.marks || 1 })),
      elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
      source: { chunkId: chunk.id, fileName: chunk.fileName, locator: chunk.locator, quote: s1.points[0].quote, chunkHash: chunk.hash },
      cacheKey: `links|${A.id}|${B.id}|${now}|${n}`, model: MODELS.BULK, createdAt: now, status: 'active', card: newCard(), seenCount: 0,
      crossLink: [A.short, B.short], needs: [s1.id, s2.id],
    });
  }
  for (const it of made) await d.put('items', it);
  await kvSet(key, { at: rec?.at ?? now, upd: now, sections: total, prompts: [...(rec?.prompts ?? []), ...made.map((m) => m.prompt)] } satisfies LinksRec);
  notifyChange();
  return made.length;
}
