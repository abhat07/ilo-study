/**
 * Model-backed marking and feedback.
 *  - Written answers are marked like a tutor: judged on the science and the ILO, synonyms and paraphrase
 *    credited, marks to suit the question, detailed feedback in the same call. Haiku marks first (about 0.02p);
 *    Sonnet (about 0.55p) re-marks only when Haiku says its confidence is low (in the background, while you read
 *    Haiku's mark), or when you dispute a mark. The marks and feedback show as soon as they're written.
 *  - Anything else not answered fully right can get a detailed explanation (BULK tier, Haiku), saved per
 *    question and answer so it is only paid for once: automatic for fill-the-gap (the same call accepts a
 *    correct synonym), on "Explain more" for multiple choice, select-all and ordering.
 */
import { questionText } from './itemText';
import { styleGuide } from '../papers/store';
import { db, kvGet, kvSet, sha256 } from '../db';
import type { Attempt, Item, ItemType, MarkDetail } from '../types';
import { aiStatus, callJSON } from '../ai/client';
import { CHECK_SCHEMA, MARK_SCHEMA, MARK_SYSTEM, REVIEW_SCHEMA, REVIEW_SYSTEM, markUser, reviewUser, type MarkOut, type ReviewOut } from '../ai/prompts';

export async function passageFor(it: Item): Promise<string> {
  const c = await (await db()).get('chunks', it.source.chunkId);
  return c?.text ?? it.source.quote;
}

async function iloText(it: Item): Promise<string> {
  const ilo = it.iloIds[0] ? await (await db()).get('ilos', it.iloIds[0]) : undefined;
  return ilo ? `${ilo.id}: ${ilo.text}` : '';
}

/** A written answer that was marked before and now has additions after it. */
export interface AddOn { before: string; beforeExam: NonNullable<MarkDetail['exam']>; beforeGaps?: string[] }

/** The earlier mark of a written answer that is being rewritten. */
export interface PrevMark { exam?: MarkDetail['exam']; firstGaps?: string[] }

const CONSISTENT = 'Mark consistently with it: credit each checklist item the new answer covers correctly. If it covers all of them correctly and loses nothing the earlier answer had, it must be a first (70% or more). Do not invent new gaps the checklist did not name, unless the new answer introduces a new error or drops something.';
const checklist = (g?: string[]) => g?.length ? `\nIts "For a first" checklist was:\n${g.map((x, i) => `${i + 1}. ${x}`).join('\n')}` : '';

/** Mistakes the student made before on these ILOs: unawarded points from AI-marked attempts, newest first. */
export function pastMisses(attempts: Attempt[], it: Item, limit = 5, skipLatest = false): string[] {
  const out = new Set<string>();
  let skip = skipLatest; // a re-mark: the attempt being marked again is already stored, so it isn't a past miss
  for (const a of [...attempts].sort((x, y) => y.at - x.at)) {
    if (skip && a.itemId === it.id) { skip = false; continue; }
    if (a.mark.by !== 'ai' || !a.iloIds.some((id) => it.iloIds.includes(id))) continue;
    // drawing marks are no longer asked for, so a missed one isn't a mistake to repeat
    for (const p of a.mark.points ?? []) if (!p.awarded && !p.point.startsWith('Diagram:')) out.add(`${p.point} (${p.reasoning})`);
  }
  return [...out].slice(0, limit);
}

/** The last attempt to add to instead of rewriting: an AI-marked 3+ mark written answer, not a First, within 2 hours. */
export function addOnBase(attempts: Attempt[], item: Item, now: number): Attempt | null {
  if (item.type !== 'short') return null;
  const last = attempts.reduce<Attempt | null>((b, a) => (!b || a.at > b.at ? a : b), null);
  if (!last || last.mark.by !== 'ai' || !last.mark.exam || last.mark.exam.cls === 'first') return null;
  if (!last.response.trim() || now - last.at > 2 * 3600_000) return null;
  return last;
}

/** Marks a written answer like a tutor, waiting for any second check. Throws AiUnavailableError when AI can't be used. */
export async function markShortAI(it: Item, response: string, addOn?: AddOn, prev?: PrevMark): Promise<MarkDetail> {
  const r = await markShortFast(it, response, addOn, prev);
  return (await r.check) ?? r.mark;
}

/**
 * Marks a written answer without making you wait for the extras. `onEarly` gets the marks and feedback as soon as
 * they are written (the checklist and model answer still to come); the result is the cheap marker's full mark. If it
 * was unsure, `check` is the stronger marker's mark (null if that failed), arriving a few seconds later.
 */
export async function markShortFast(it: Item, response: string, addOn?: AddOn, prev?: PrevMark, onEarly?: (m: MarkDetail) => void): Promise<{ mark: MarkDetail; check?: Promise<MarkDetail | null> }> {
  // the same answer to the same question, e.g. retyped on a repeat, is marked once; an add-on never shares an entry with a plain mark
  const misses = await missesFor(it, !!(prev || addOn));
  // v2: marks saved before unasked points stopped costing marks are not reused, nor are marks from before the question was edited
  const key = `${addOn ? 'markadd' : 'mark'}:${it.id}:${(await sha256('v2' + response.trim().toLowerCase().replace(/\s+/g, ' ') + it.prompt + JSON.stringify(it.rubric) + (prev ? JSON.stringify(prev) : addOn?.beforeGaps ? JSON.stringify(addOn.beforeGaps) : '') + misses.join('|'))).slice(0, 16)}`;
  const cached = await kvGet<MarkOut | null>(key, null);
  if (cached) return { mark: markFrom(cached) };
  let shown = false;
  const onText = onEarly && ((soFar: string) => {
    const e = shown ? null : earlyMark(soFar);
    if (e) { shown = true; onEarly(markFrom(e)); }
  });
  const out = await markCall(it, response, 'BULK', undefined, addOn, prev, misses, onText);
  if (out.confidence !== 'low') {
    await kvSet(key, out);
    return { mark: markFrom(out) };
  }
  // the cheap marker isn't sure: a stronger one checks while you read (the cheap mark stays if it fails)
  const check = markCall(it, response, 'MARK', undefined, addOn, prev, misses, undefined, out)
    .then(async (o) => { await kvSet(key, o); return markFrom(o); }, async () => { await kvSet(key, out); return null; });
  return { mark: markFrom(out), check };
}

/** The marks, class and feedback from a reply still streaming in, once the feedback is complete (MARK_SCHEMA writes them first). */
export function earlyMark(soFar: string): MarkOut | null {
  const at = /,\s*"first_gaps"\s*:/.exec(soFar);
  if (!at) return null;
  try {
    const o = JSON.parse(soFar.slice(0, at.index) + '}') as MarkOut;
    return Array.isArray(o.points) && typeof o.feedback === 'string' && 'marks_awarded' in o && 'exam_class' in o ? o : null;
  } catch {
    return null; // not the field boundary after all: wait for the whole reply
  }
}

/** You disputed a written answer's mark: Sonnet marks it again, reading your reason. */
export async function remarkShortAI(it: Item, response: string, reason: string): Promise<MarkDetail> {
  return markFrom(await markCall(it, response, 'MARK', reason, undefined, undefined, await missesFor(it, true)));
}

async function missesFor(it: Item, skipLatest: boolean) {
  return pastMisses(await (await db()).getAllFromIndex('attempts', 'byModule', it.moduleId), it, 5, skipLatest);
}

function markCall(it: Item, response: string, tier: 'BULK' | 'MARK', dispute: string | undefined, addOn: AddOn | undefined, prev: PrevMark | undefined, misses: string[], onText?: (soFar: string) => void, earlier?: MarkOut): Promise<MarkOut> {
  return (async () => callJSON<MarkOut>({
    purpose: tier === 'BULK' ? 'mark short answer' : dispute ? 'mark again (disputed)' : 'mark again (unsure)',
    tier,
    system: MARK_SYSTEM,
    user: markUser(questionText(it), it.rubric, it.answer, await passageFor(it), response, await iloText(it), await styleGuide(it.moduleId)) +
      (misses.length ? `\n\nPAST MISSES ON THIS ILO (most recent first):\n${misses.map((m) => `- ${m}`).join('\n')}` : '') +
      (prev?.exam ? `\n\nEARLIER MARK: the student is rewriting an earlier answer, which was marked ${prev.exam.cls} · ${prev.exam.pct}%.${checklist(prev.firstGaps)}\n${CONSISTENT}` : '') +
      (addOn ? `\n\nThe answer above is the student's earlier answer (marked ${addOn.beforeExam.cls} · ${addOn.beforeExam.pct}%) followed by additions written now. THE ADDITIONS:\n<additions>\n${response.slice(addOn.before.length).trim()}\n</additions>\nMark the combined answer as usual. The feedback is still ONE paragraph: within it say what the additions earned (or that they added nothing creditable), what is still missing, and any recurring misconception; then end with one separate line starting 'Remember:' naming the single most important thing to remember.${addOn.beforeGaps?.length ? `${checklist(addOn.beforeGaps)}\n${CONSISTENT}` : ''}` : '') +
      (earlier ? `\n\nA QUICKER MARKER was unsure and gave ${earlier.marks_awarded} of ${earlier.marks_available} marks${earlier.exam_class ? ` (${earlier.exam_class}, ${earlier.exam_percent}%)` : ''}, awarding: ${earlier.points.map((p) => `${p.point}: ${p.awarded ? 'yes' : 'no'} (${p.reasoning})`).join('; ')}. Mark the answer afresh and independently; do not lean on its mark. change_reason: if your marks, class or percentage differ from the quicker marker's, one or two sentences to the student saying what it got wrong (e.g. it missed that the answer does say X, or credited an idea that is wrong); otherwise "".` : '') +
      (dispute ? `\n\nThe student disputes an earlier mark and says: "${dispute.slice(0, 500)}". Mark the answer afresh and fairly; award marks only for what the answer actually says.` : ''),
    schema: earlier ? CHECK_SCHEMA : MARK_SCHEMA,
    maxTokens: 6000,
    expectedOutputTokens: 600,
    effort: 'low',
    onText,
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

/** Every point the question asks for is a high 2:1 at least, whatever else the marker would have liked. */
const atLeast21 = (out: MarkOut): MarkOut =>
  !out.exam_class || out.exam_class === 'first' ? out : { ...out, exam_class: '2:1', exam_percent: Math.max(65, out.exam_percent ?? 0) };

/** Score from the tutor's marks (half marks allowed); falls back to the points if the totals are missing. */
export function markFrom(out: MarkOut): MarkDetail {
  // only ideas the question asks for can lose marks: the total is counted from them, not taken from the marker
  const asked = out.points.filter((p) => p.asked);
  const made = asked.filter((p) => p.awarded).length;
  const avail = asked.length || Math.max(1, Math.round(out.marks_available || out.points.length || 1));
  const marked = Number.isFinite(out.marks_awarded) ? out.marks_awarded : out.points.filter((p) => p.awarded).length;
  const got = asked.length ? Math.min(avail, Math.max(made, marked)) : marked;
  const score = Math.max(0, Math.min(1, got / avail));
  return {
    by: 'ai',
    score: Math.round(score * 100) / 100,
    points: out.points.filter((p) => p.awarded || p.asked !== false).map(({ point, awarded, reasoning }) => ({ point, awarded, reasoning })),
    reasoning: `${Math.round(got * 2) / 2} of ${avail} marks. ${out.overall_reasoning}`.trim(),
    confidence: out.confidence,
    feedback: out.feedback,
    marks: { got: Math.round(got * 2) / 2, of: avail },
    ...(avail >= 3 && out.first_gaps?.some((g) => g.trim()) ? { firstGaps: out.first_gaps.map((g) => g.trim()).filter(Boolean) } : {}),
    ...(out.next_level?.trim() ? { nextLevel: out.next_level.trim() } : {}),
    ...(avail >= 3 && out.model_answer?.trim() ? { modelAnswer: out.model_answer.trim() } : {}),
    ...(out.change_reason?.trim() ? { changeReason: out.change_reason.trim() } : {}),
    ...examMark(asked.length && made === avail ? atLeast21(out) : out, avail, score),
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
 * MCQ practice's fill-the-gap check: asks the AI only about a typed word the app couldn't match, and only when AI is ready.
 * Null means no AI answer (not needed, off, offline, over the limit or failed), so the app's own mark stands.
 */
export async function checkWord(it: Item, response: string, local: MarkDetail): Promise<{ mark: MarkDetail; why: string } | null> {
  if (it.type !== 'cloze' || !response.trim() || local.score >= 1) return null;
  try {
    if (!(await aiStatus()).ready) return null;
    const r = await reviewAnswer(it, response, it.answer);
    return { mark: r.acceptable ? { by: 'ai', score: 1, reasoning: `Accepted: ${r.explanation}` } : local, why: r.acceptable ? '' : r.explanation };
  } catch { return null; }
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
