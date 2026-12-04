/**
 * "Why before what": before you start a lecture, 1–2 questions asking you to predict something it then
 * explains. Guessing first, even wrongly, makes the real answer stick better (productive failure /
 * the pretesting effect). Your guess comes back next to the answer when you finish the lecture.
 *
 * The write-ahead computer writes them (Claude Code, your subscription), for every lecture including ones
 * you already have. They sync as kv `predict:<lectureId>` (newest `upd` wins). Your guesses stay on the
 * device you typed them on (`local:guess:<lectureId>`).
 */
import { byModule, db, kvGet, notifyChange } from '../db';
import { callJSON, type JsonCall } from '../ai/client';
import { moduleAims } from '../plan/store';
import type { Lecture } from '../types';
import { lectureMaterial, materialText } from './sections';

export const PREDICT_PREFIX = 'predict:';
const GUESS_PREFIX = 'local:guess:';

export interface Prediction { prompt: string; answer: string; iloId: string }
export interface PredictRec { upd: number; questions: Prediction[] }
/** what you typed for each question, or null if you skipped */
export interface Guess { at: number; answers: string[] | null }

export const predictionFor = (lectureId: string) => kvGet<PredictRec | undefined>(PREDICT_PREFIX + lectureId, undefined);
export const guessFor = (lectureId: string) => kvGet<Guess | undefined>(GUESS_PREFIX + lectureId, undefined);
export async function saveGuess(lectureId: string, answers: string[] | null): Promise<void> {
  await (await db()).put('kv', { at: Date.now(), answers } satisfies Guess, GUESS_PREFIX + lectureId);
  notifyChange();
}

const str = { type: 'string' };
export const PREDICT_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: { type: 'object', properties: { prompt: str, answer: str, ilo_id: str }, required: ['prompt', 'answer', 'ilo_id'], additionalProperties: false },
    },
  },
  required: ['questions'],
  additionalProperties: false,
};

export const PREDICT_SYSTEM = `You write 1-2 "predict before you learn" questions for a second-year Biological Sciences undergraduate at Imperial College London who is about to start this lecture.

Each question asks the student to predict or reason out something the lecture then explains: a "why", "what would happen if" or "how might" question they can't simply recall yet, but can make an informed guess at from general biology. Pick the most important, most surprising idea of the lecture.

- prompt: at most 30 words, friendly, no jargon the lecture hasn't introduced yet.
- answer: 1-3 plain sentences, in UK English with the lecture's correct terms, taken only from the lecture material.
- ilo_id: the id of the lecture ILO the question previews (from the list given).
- Never mention passage ids, point ids or "the lecturer said".`;

/** The request for one lecture's predictions (null when the lecture has no material yet). */
export async function predictCall(lecture: Lecture): Promise<JsonCall | null> {
  const d = await db();
  const [chunks, files, ilos, mod, aims] = await Promise.all([
    byModule('chunks', lecture.moduleId), byModule('files', lecture.moduleId), byModule('ilos', lecture.moduleId), d.get('modules', lecture.moduleId), moduleAims(lecture.moduleId),
  ]);
  const material = lectureMaterial(lecture, chunks, new Map(files.map((f) => [f.id, f])));
  const mine = ilos.filter((i) => lecture.iloIds.includes(i.id));
  if (!material.passages.length || !mine.length) return null;
  return {
    purpose: 'prediction',
    tier: 'BULK',
    system: PREDICT_SYSTEM,
    prefix: materialText(lecture, mod?.name ?? lecture.moduleId, aims, material),
    user: `This lecture's ILOs:\n${mine.map((i) => `${i.id}: ${i.text}`).join('\n')}\n\nWrite the 1-2 prediction questions.`,
    schema: PREDICT_SCHEMA,
    maxTokens: 16_000,
    expectedOutputTokens: 600,
    effort: 'low',
  };
}

/** Write and save a lecture's predictions. False when there was nothing to write them from. */
export async function writePrediction(lecture: Lecture): Promise<boolean> {
  const call = await predictCall(lecture);
  if (!call) return false;
  const out = await callJSON<{ questions: { prompt: string; answer: string; ilo_id: string }[] }>(call);
  const questions = (out.questions ?? [])
    .filter((q) => q.prompt?.trim() && q.answer?.trim())
    .slice(0, 2)
    .map((q) => ({ prompt: q.prompt.trim(), answer: q.answer.trim(), iloId: lecture.iloIds.includes(q.ilo_id) ? q.ilo_id : lecture.iloIds[0] }));
  if (!questions.length) return false;
  await (await db()).put('kv', { upd: Date.now(), questions } satisfies PredictRec, PREDICT_PREFIX + lecture.id);
  notifyChange();
  return true;
}
