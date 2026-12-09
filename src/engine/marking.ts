/**
 * Model-backed marking and feedback.
 *  - Written answers are marked like a tutor: judged on the science and the ILO, synonyms and paraphrase
 *    credited, marks to suit the question, detailed feedback in the same call. Haiku marks first (about 0.02p);
 *    Sonnet (about 0.55p) re-marks only when Haiku says its confidence is low, or when you dispute a mark.
 *  - Anything else not answered fully right can get a detailed explanation (BULK tier, Haiku), saved per
 *    question and answer so it is only paid for once: automatic for fill-the-gap (the same call accepts a
 *    correct synonym), on "Explain more" for multiple choice, select-all and ordering.
 */
import { questionText } from './itemText';
import { styleGuide } from '../papers/store';
import { db, kvGet, kvSet, sha256 } from '../db';
import type { Attempt, Item, ItemType, MarkDetail } from '../types';
import { callJSON } from '../ai/client';
import { MARK_SCHEMA, MARK_SYSTEM, REVIEW_SCHEMA, REVIEW_SYSTEM, markUser, reviewUser, type MarkOut, type ReviewOut } from '../ai/prompts';

export async function passageFor(it: Item): Promise<string> {
  const c = await (await db()).get('chunks', it.source.chunkId);
  return c?.text ?? it.source.quote;
}

async function iloText(it: Item): Promise<string> {
  const ilo = it.iloIds[0] ? await (await db()).get('ilos', it.iloIds[0]) : undefined;
  return ilo ? `${ilo.id}: ${ilo.text}` : '';
}

/** A written answer that was marked before and now has additions after it. */
export interface AddOn { before: string; beforeExam: NonNullable<MarkDetail['exam']> }

/** The last attempt to add to instead of rewriting: an AI-marked 3+ mark written answer, not a First, within 2 hours. */
export function addOnBase(attempts: Attempt[], item: Item, now: number): Attempt | null {
  if (item.type !== 'short' || item.diagram) return null;
  const last = attempts.reduce<Attempt | null>((b, a) => (!b || a.at > b.at ? a : b), null);
  if (!last || last.mark.by !== 'ai' || !last.mark.exam || last.mark.exam.cls === 'first') return null;
  if (!last.response.trim() || last.response === '(diagram only)' || now - last.at > 2 * 3600_000) return null;
  return last;
}

/** Marks a written answer like a tutor. Throws AiUnavailableError when AI can't be used. */
export async function markShortAI(it: Item, response: string, drawing?: string, addOn?: AddOn): Promise<MarkDetail> {
  // the same answer (and drawing) to the same question, e.g. retyped on a repeat, is marked once; an add-on never shares an entry with a plain mark
  const key = `${addOn ? 'markadd' : 'mark'}:${it.id}:${(await sha256(response.trim().toLowerCase().replace(/\s+/g, ' ') + (drawing ?? '') + it.rubric.length)).slice(0, 16)}`;
  const cached = await kvGet<MarkOut | null>(key, null);
  if (cached) return markFrom(cached);
  let out = await markCall(it, response, 'BULK', undefined, drawing, addOn);
  if (out.confidence === 'low') {
    // the cheap marker isn't sure: a stronger one checks (keeps the cheap mark if it fails)
    out = await markCall(it, response, 'MARK', undefined, drawing, addOn).catch(() => out);
  }
  await kvSet(key, out);
  return markFrom(out);
}

/** You disputed a written answer's mark: Sonnet marks it again, reading your reason. */
export async function remarkShortAI(it: Item, response: string, reason: string, drawing?: string): Promise<MarkDetail> {
  return markFrom(await markCall(it, response, 'MARK', reason, drawing));
}

/** What the marker is told about a diagram question: what was asked for, the model, and whether one is attached. */
const diagramNote = (it: Item, drawing?: string) => !it.diagram ? '' :
  `\n\nDIAGRAM ASKED FOR: ${it.diagram.ask}\nMODEL DIAGRAM (${it.diagram.model.kind}): ${it.diagram.model.title}; ${it.diagram.model.items.map((x) => `${x.label}: ${x.detail}`).join('; ')}\n` +
  (drawing ? "The student's drawing is attached as an image." : 'The student did not draw a diagram.');

function markCall(it: Item, response: string, tier: 'BULK' | 'MARK', dispute?: string, drawing?: string, addOn?: AddOn): Promise<MarkOut> {
  return (async () => callJSON<MarkOut>({
    purpose: tier === 'BULK' ? 'mark short answer' : dispute ? 'mark again (disputed)' : 'mark again (unsure)',
    tier,
    system: MARK_SYSTEM,
    ...(drawing ? { images: [drawing.replace(/^data:image\/png;base64,/, '')] } : {}),
    user: markUser(questionText(it), it.rubric, it.answer, await passageFor(it), response, await iloText(it), await styleGuide(it.moduleId)) + diagramNote(it, drawing) +
      (addOn ? `\n\nThe answer above is the student's earlier answer (marked ${addOn.beforeExam.cls} · ${addOn.beforeExam.pct}%) followed by additions written now. THE ADDITIONS:\n<additions>\n${response.slice(addOn.before.length).trim()}\n</additions>\nMark the combined answer as usual. In feedback: first say what the additions earned (or that they added nothing creditable), then what is still missing, and end with one line starting 'Remember:' naming the single most important thing to remember.` : '') +
      (dispute ? `\n\nThe student disputes an earlier mark and says: "${dispute.slice(0, 500)}". Mark the answer afresh and fairly; award marks only for what the answer actually says.` : ''),
    schema: MARK_SCHEMA,
    maxTokens: 6000,
    expectedOutputTokens: 600,
    effort: 'low',
  }))();
}

/**
 * The exam mark for a 3+ mark answer: the class the marker judged, kept inside that class's band. Below a first it
 * can't pass 69%, or the share of marks it actually earned, so every point alone never reaches 100%.
 */
export function examMark(out: MarkOut, avail: number, score: number): { exam?: NonNullable<MarkDetail['exam']> } {
  const cls = out.exam_class;
  if (avail < 3 || !cls) return {};
  const band: Record<string, [number, number]> = { first: [70, 100], '2:1': [60, 69], '2:2': [50, 59], third: [40, 49], fail: [0, 39] };
  const [lo, hi] = band[cls];
  let pct = Math.round(Number.isFinite(out.exam_percent) ? out.exam_percent! : lo);
  pct = Math.max(lo, Math.min(hi, pct));
  if (cls !== 'first') pct = Math.min(pct, Math.max(lo, Math.round(score * 100)));
  return { exam: { cls, pct } };
}

/** Score from the tutor's marks (half marks allowed); falls back to the points if the totals are missing. */
export function markFrom(out: MarkOut): MarkDetail {
  const avail = Math.max(1, Math.round(out.marks_available || out.points.length || 1));
  const got = Number.isFinite(out.marks_awarded) ? out.marks_awarded : out.points.filter((p) => p.awarded).length;
  const score = Math.max(0, Math.min(1, got / avail));
  return {
    by: 'ai',
    score: Math.round(score * 100) / 100,
    points: out.points,
    reasoning: `${Math.round(got * 2) / 2} of ${avail} marks. ${out.overall_reasoning}`.trim(),
    confidence: out.confidence,
    feedback: out.feedback,
    ...(out.next_level?.trim() ? { nextLevel: out.next_level.trim() } : {}),
    ...(avail >= 3 && out.model_answer?.trim() ? { modelAnswer: out.model_answer.trim() } : {}),
    ...examMark(out, avail, score),
  };
}

/** Self-marking fallback: the student ticks the rubric points they covered. */
export function selfMark(it: Item, ticked: boolean[]): MarkDetail {
  const total = it.rubric.reduce((s, r) => s + (r.marks || 1), 0) || 1;
  const got = it.rubric.reduce((s, r, i) => s + (ticked[i] ? r.marks || 1 : 0), 0);
  return {
    by: 'self',
    score: got / total,
    points: it.rubric.map((r, i) => ({ point: r.point, awarded: !!ticked[i], reasoning: 'Self-marked' })),
    reasoning: 'Self-marked against the rubric.',
  };
}

const TYPE_NAME: Record<Item['type'], string> = { mcq: 'multiple choice', cloze: 'fill-the-gap', short: 'written answer', order: 'put in order', multi: 'select all that apply', number: 'calculation' };

/** Fuller explanation of a wrong answer: cloze is automatic (it is the synonym check, cached); MCQ-style answers wait for a button press. */
export function explainMode(type: ItemType, score: number): 'auto' | 'button' | 'none' {
  if (score >= 0.99 || type === 'short' || type === 'number') return 'none';
  return type === 'cloze' ? 'auto' : 'button';
}

/**
 * Detailed explanation for an answer that wasn't fully right (and, for fill-the-gap, whether the student's
 * word is an acceptable synonym). Cached per question and answer.
 */
export async function reviewAnswer(it: Item, studentAnswer: string, correct: string): Promise<ReviewOut> {
  const key = `explain:${it.id}:${(await sha256(studentAnswer.trim().toLowerCase())).slice(0, 12)}`;
  const cached = await kvGet<ReviewOut | null>(key, null);
  if (cached && 'acceptable' in cached) return cached;
  const out = await callJSON<ReviewOut>({
    purpose: 'feedback',
    tier: 'BULK',
    system: REVIEW_SYSTEM,
    user: reviewUser(TYPE_NAME[it.type], questionText(it), correct, studentAnswer, await passageFor(it), await iloText(it)),
    schema: REVIEW_SCHEMA,
    maxTokens: 3000,
    expectedOutputTokens: 350,
    effort: 'low',
  });
  if (it.type !== 'cloze' || !studentAnswer.trim()) out.acceptable = false;
  await kvSet(key, out);
  return out;
}
