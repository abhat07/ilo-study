/**
 * Evidence cards: the mark schemes reward named experimental evidence in essays ("Bicoid mRNA transplantation
 * restores anterior development"). The write-ahead computer (subscription, no API cost) picks the 2-6 key
 * experiments of each lecture an examiner would expect you to cite, and each becomes a spaced-review card, asked
 * one way or the other:
 *  - "What did <experiment> show, and how was it done?"
 *  - "What experimental evidence supports <idea>?" (name it, say what was done and found)
 * A card only comes up in mixed review once you've started the lesson section it belongs to.
 */
import { byModule, db, kvGet, kvSet, notifyChange } from '../db';
import type { Item, Lecture } from '../types';
import { callJSON, type JsonCall } from '../ai/client';
import { MODELS } from '../ai/pricing';
import { quoteInPassage } from '../ingest/text';
import { newCard } from '../engine/scheduler';
import { moduleAims } from '../plan/store';
import { lectureMaterial, materialText, sectionIdOf } from './sections';

export const EVIDENCE_KEY = (lectureId: string) => `writer:evidence:${lectureId}`;
export interface EvidenceRec { at: number; upd: number; n: number }

const str = { type: 'string' };
const SCHEMA = {
  type: 'object',
  properties: {
    experiments: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: str, done: str, showed: str, claim: str, ilo_id: str, passage_id: str, quote: str },
        required: ['name', 'done', 'showed', 'claim', 'ilo_id', 'passage_id', 'quote'],
        additionalProperties: false,
      },
    },
  },
  required: ['experiments'],
  additionalProperties: false,
};

export const EVIDENCE_SYSTEM = `You pick the key experimental evidence from one lecture for a second-year Biological Sciences undergraduate at Imperial College London, who must cite evidence in exam essays (mark schemes reward named experiments, model organisms and what they showed).

- Choose the 2-6 experiments, studies or classic data sets in this lecture that an examiner would most expect a student to cite. Only ones the lecture material actually describes; [] if it describes none.
- name: how a student would name it (e.g. the experimenters, organism and technique), at most 12 words.
- done: what was done, 1-2 sentences. showed: what it found and what that shows, 1-2 sentences. Both only from the material, in clean written UK English.
- claim: the idea or claim this experiment is evidence for, one sentence, worded WITHOUT naming the experiment.
- ilo_id: the lecture ILO it supports (from the list). passage_id: the passage describing it. quote: copied verbatim from that passage, 8-40 contiguous words.`;

export async function evidenceCall(lecture: Lecture): Promise<{ call: JsonCall; passages: Map<string, string> } | null> {
  const d = await db();
  const [chunks, files, ilos, mod, aims] = await Promise.all([
    byModule('chunks', lecture.moduleId), byModule('files', lecture.moduleId), byModule('ilos', lecture.moduleId), d.get('modules', lecture.moduleId), moduleAims(lecture.moduleId),
  ]);
  const material = lectureMaterial(lecture, chunks, new Map(files.map((f) => [f.id, f])));
  const mine = ilos.filter((i) => lecture.iloIds.includes(i.id));
  if (!material.passages.length || !mine.length) return null;
  return {
    passages: new Map(material.passages.map((c, i) => [`p${i + 1}`, c.id])),
    call: {
      purpose: 'evidence cards',
      tier: 'BULK',
      system: EVIDENCE_SYSTEM,
      prefix: materialText(lecture, mod?.name ?? lecture.moduleId, aims, material),
      user: `This lecture's ILOs:\n${mine.map((i) => `${i.id}: ${i.text}`).join('\n')}\n\nList the key experimental evidence.`,
      schema: SCHEMA,
      maxTokens: 16_000,
      expectedOutputTokens: 1500,
      effort: 'medium',
    },
  };
}

/** Write a lecture's evidence cards (once per lecture). Returns how many were made; null if it was already done. */
export async function writeEvidence(lecture: Lecture): Promise<number | null> {
  if (await kvGet<EvidenceRec | undefined>(EVIDENCE_KEY(lecture.id), undefined)) return null;
  const req = await evidenceCall(lecture);
  const now = Date.now();
  if (!req) {
    await kvSet(EVIDENCE_KEY(lecture.id), { at: now, upd: now, n: 0 } satisfies EvidenceRec);
    return 0;
  }
  const out = await callJSON<{ experiments: { name: string; done: string; showed: string; claim: string; ilo_id: string; passage_id: string; quote: string }[] }>(req.call);
  const d = await db();
  // only outcomes with a written lesson section: a card needs one you can start before it unlocks
  const taught = new Set((await byModule('sections', lecture.moduleId)).filter((s) => s.lectureId === lecture.id && s.points.length).map((s) => s.iloId));
  const made: Item[] = [];
  for (const x of (out.experiments ?? []).slice(0, 6)) {
    const chunk = await d.get('chunks', req.passages.get(x.passage_id) ?? '');
    const iloId = lecture.iloIds.includes(x.ilo_id) && taught.has(x.ilo_id) ? x.ilo_id : '';
    if (!chunk || !iloId || !x.name?.trim() || !x.showed?.trim() || !quoteInPassage(x.quote ?? '', chunk.text)) continue;
    // alternate the direction, so both ways of using evidence get practised
    const claimFirst = made.length % 2 === 1 && !!x.claim?.trim();
    made.push({
      id: `ev_${lecture.id}_${made.length}`, moduleId: lecture.moduleId, iloIds: [iloId], type: 'short', level: 2, transfer: false,
      prompt: claimFirst
        ? `What experimental evidence supports this? "${x.claim.trim()}" Name the experiment, then say what was done and what it found.`
        : `What did ${x.name.trim()} show, and how was it done?`,
      options: [], correctIndex: 0, distractorWhy: [],
      answer: `${x.name.trim()}. ${x.done.trim()} ${x.showed.trim()}`,
      acceptedAnswers: [], steps: [],
      explanation: `${x.done.trim()} ${x.showed.trim()}`,
      rubric: [
        ...(claimFirst ? [{ point: `Names the right evidence: ${x.name.trim()}`, marks: 1 }] : []),
        { point: `What was done: ${x.done.trim()}`, marks: 1 },
        { point: `What it found and showed: ${x.showed.trim()}`, marks: 1 },
      ],
      elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
      source: { chunkId: chunk.id, fileName: chunk.fileName, locator: chunk.locator, quote: x.quote, chunkHash: chunk.hash },
      cacheKey: `evidence|${lecture.id}|${now}|${made.length}`, model: MODELS.BULK, createdAt: now, status: 'active', card: newCard(), seenCount: 0,
      lectureId: lecture.id, evidence: true, needs: [sectionIdOf(lecture.id, iloId)],
    });
  }
  for (const it of made) await d.put('items', it);
  await kvSet(EVIDENCE_KEY(lecture.id), { at: now, upd: now, n: made.length } satisfies EvidenceRec);
  notifyChange();
  return made.length;
}
