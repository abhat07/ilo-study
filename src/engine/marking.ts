/**
 * Model-backed marking and feedback.
 *  - Written answers are marked point by point on the science: wording and brevity never matter, an implied point
 *    counts, and a point the question doesn't ask for can't cost anything. The app adds up the marks and grade itself.
 *    Sonnet marks questions worth 3 or more marks (about 1.5p). Haiku marks shorter ones first (about 0.1p), and Sonnet looks again
 *    when Haiku says it's unsure (in the background). Sonnet also takes disputes, and then only at the points you contest (about 1p).
 *  - Anything else not answered fully right can get a detailed explanation (BULK tier, Haiku), saved per
 *    question and answer so it is only paid for once: automatic for fill-the-gap (the same call accepts a
 *    correct synonym), on "Explain more" for multiple choice, select-all and ordering.
 */
import { questionText } from './itemText';
import { styleGuide } from '../papers/store';
import { db, kvGet, kvSet, sha256 } from '../db';
import type { Attempt, Item, ItemType, MarkDetail, MarkPoint } from '../types';
import { classOf, coveragePct } from './essay';
import { aiStatus, callJSON, type JsonCall } from '../ai/client';
import { CHECK_SCHEMA, decided, DISPUTE_SCHEMA, disputeSystem, MARK_SCHEMA, MARK_SYSTEM, REVIEW_SCHEMA, REVIEW_SYSTEM, markUser, reviewUser, type DisputeOut, type MarkOut, type ReviewOut } from '../ai/prompts';

export async function passageFor(it: Item): Promise<string> {
  const c = await (await db()).get('chunks', it.source.chunkId);
  return c?.text ?? it.source.quote;
}

async function iloText(it: Item): Promise<string> {
  const ilo = it.iloIds[0] ? await (await db()).get('ilos', it.iloIds[0]) : undefined;
  return ilo ? `${ilo.id}: ${ilo.text}` : '';
}

/** An earlier mark of the same question: what it was and which points it said were missing. */
export interface PrevMark { exam?: MarkDetail['exam']; missed?: string[] }

/** A written answer that was marked before and now has additions after it. */
export interface AddOn { before: string; mark: PrevMark }

export const creditOf = (p: MarkPoint) => p.credit ?? (p.awarded ? 'full' : 'none');
const WORTH = { full: 1, half: 0.5, none: 0 };
const gotOf = (points: MarkPoint[]) => points.reduce((n, p) => n + WORTH[creditOf(p)], 0);
export const shareOf = (points: MarkPoint[]) => gotOf(points) / Math.max(1, points.length);

/** What a mark told you to add, for marking the next version consistently with it. */
export const prevOf = (m: MarkDetail): PrevMark => ({ exam: m.exam, missed: (m.points ?? []).filter((p) => creditOf(p) !== 'full').map((p) => (p.line ?? p.point).replace(/\*\*/g, '')) });
const checklist = (p: PrevMark) => `${p.exam ? ` It was marked ${p.exam.cls} · ${p.exam.pct}%.` : ''}${p.missed?.length ? ` It said these were missing:\n${p.missed.map((x, i) => `${i + 1}. ${x}`).join('\n')}` : ''}\nMark consistently with it: credit each of these the new answer covers correctly, and do not find new faults unless it adds an error or drops something.`;

/** The last attempt to add to instead of rewriting: an AI-marked 3+ mark written answer, not a First, within 2 hours. */
export function addOnBase(attempts: Attempt[], item: Item, now: number): Attempt | null {
  if (item.type !== 'short') return null;
  const last = attempts.reduce<Attempt | null>((b, a) => (!b || a.at > b.at ? a : b), null);
  if (!last || last.mark.by !== 'ai' || !last.mark.exam || last.mark.exam.cls === 'first') return null;
  if (!last.response.trim() || now - last.at > 2 * 3600_000) return null;
  return last;
}

/** Questions worth 3 or more marks go straight to the stronger marker. */
const big = (it: Item) => it.rubric.reduce((n, r) => n + (r.marks || 1), 0) >= 3;

/** Marks a written answer like a tutor, waiting for any second check. Throws AiUnavailableError when AI can't be used. */
export async function markShortAI(it: Item, response: string, addOn?: AddOn, prev?: PrevMark): Promise<MarkDetail> {
  const r = await markShortFast(it, response, addOn, prev);
  return (await r.check) ?? r.mark;
}

/**
 * Marks a written answer without making you wait for the extras. `onEarly` gets the marks and feedback as soon as
 * they are written (the first-class advice and model answer still to come); the result is the first marker's full mark.
 * If that was the cheap marker and it was unsure, `check` is the stronger marker's mark (null if that failed), arriving a few seconds later.
 */
export async function markShortFast(it: Item, response: string, addOn?: AddOn, prev?: PrevMark, onEarly?: (m: MarkDetail) => void): Promise<{ mark: MarkDetail; check?: Promise<MarkDetail | null> }> {
  // the same answer to the same question, e.g. retyped on a repeat, is marked once; an add-on never shares an entry with a plain mark
  // v4: marks saved before replies were checked for missing points are not reused, nor are marks from before the question was edited
  const key = `${addOn ? 'markadd' : 'mark'}:${it.id}:${(await sha256('v4' + response.trim().toLowerCase().replace(/\s+/g, ' ') + it.prompt + JSON.stringify(it.rubric) + JSON.stringify(prev ?? addOn?.mark ?? ''))).slice(0, 16)}`;
  const cached = await kvGet<MarkOut | null>(key, null);
  if (cached) return { mark: markFrom(cached) };
  let shown = false;
  const onText = onEarly && ((soFar: string) => {
    const e = shown ? null : earlyMark(soFar);
    if (e && wholeReply(e.points, it.rubric.length)) { shown = true; onEarly(markFrom(e)); }
  });
  const out = await markCall(it, response, addOn, prev, onText);
  // leaving out most of the mark scheme as "not asked for" is rarely right, so that gets a second look too
  if (big(it) || out.confidence !== 'low' && out.points.filter((p) => p.asked).length >= it.rubric.length / 2) {
    await kvSet(key, out);
    return { mark: markFrom(out) };
  }
  // the cheap marker isn't sure: a stronger one checks while you read (the cheap mark stays if it fails)
  const check = markCall(it, response, addOn, prev, undefined, out)
    .then(async (o) => { await kvSet(key, o); return markFrom(o); }, async () => { await kvSet(key, out); return null; });
  return { mark: markFrom(out), check };
}

/** The marks and feedback from a reply still streaming in, once every point is complete (MARK_SCHEMA writes them first). */
export function earlyMark(soFar: string): MarkOut | null {
  const at = /,\s*"first_gaps"\s*:/.exec(soFar);
  if (!at) return null;
  try {
    const o = JSON.parse(soFar.slice(0, at.index) + '}') as MarkOut;
    return Array.isArray(o.points) && 'first_class' in o ? { ...o, first_gaps: [], model_answer: '' } : null;
  } catch {
    return null; // not the field boundary after all: wait for the whole reply
  }
}

const base = async (it: Item, response: string) => markUser(questionText(it), it.rubric, it.answer, await passageFor(it), response, await iloText(it), await styleGuide(it.moduleId));

/**
 * A reply sometimes goes wrong inside a note (thinking aloud, a stray "</note>") and stops before the later points,
 * which made a three-part question 1/1. Such a reply is never shown or saved: the marker is asked once more.
 */
export const wholeReply = (points: MarkOut['points'], expected: number) =>
  points.length >= Math.max(1, expected) && clean(points);
/** No stray tags in anything the student reads (the reasoning isn't shown, and may quote the prompt). */
export const clean = (out: unknown) => !/<\/?[a-z_]+>/i.test(JSON.stringify(out, (k, v) => (k === 'reasoning' ? undefined : v)));
/**
 * Cuts the scraps the marker sometimes leaves after a sentence: a code call ("…extract.'.replace('','')"), empty quotes or
 * brackets ("…is made.; ''", "…plate.]("), a closing tag, a doubled full stop. Text that is only punctuation becomes ''.
 */
export const noCode = (s: string) => {
  const t = s.replace(/['"`]?\.(?:replace(?:All)?|trim|strip|join|split|format|concat|slice|substring|toString|to(?:Lower|Upper)Case)\([^()]*\)/g, '')
    .replace(/([.!?])\s*(?:\]?[;,([{\\]|''|""|``|<\/\w+>)[\s'"`;,.()[\]{}\\]*$/, '$1')
    .replace(/([^.])\.\.$/, '$1.');
  return /[\p{L}\p{N}]/u.test(t) ? t : '';
};
/** A note that says nothing ("Ok.", "Good point.", "None"): the marker sometimes writes one instead of leaving it blank. */
export const isFiller = (note: string) => /^(?:(?:ok|okay|yes|good|great|nice|fine|excellent|perfect|correct|right|very|well|clearly|fully|done|stated|explained|put|point|answer|job|work|this|that|is|all|none|nothing|to|add|needed|empty|blank|n\/a)(?:[\s.,!:;-]+|$))+$/i.test(note.trim());
const tidy = <T>(out: T): T => JSON.parse(JSON.stringify(out), (_, v) => (typeof v === 'string' ? noCode(v) : v));
export async function askWhole<T>(ask: () => Promise<T>, whole: (out: T) => boolean): Promise<T> {
  for (let i = 0; i < 2; i++) {
    const out = await ask();
    if (whole(out)) return tidy(out);
  }
  throw new Error("The marker's reply was incomplete. Try again.");
}

async function markCall(it: Item, response: string, addOn?: AddOn, prev?: PrevMark, onText?: (soFar: string) => void, earlier?: MarkOut): Promise<MarkOut> {
  const call: JsonCall = {
    purpose: earlier ? 'mark again (unsure)' : 'mark short answer',
    tier: earlier || big(it) ? 'MARK' : 'BULK',
    system: MARK_SYSTEM,
    user: await base(it, response) +
      (prev ? `\n\nEARLIER MARK: the student is rewriting an earlier answer.${checklist(prev)}` : '') +
      (addOn ? `\n\nThe answer above is the student's earlier answer followed by additions written now; mark the two together. Where they disagree, the additions are what the student now thinks.${checklist(addOn.mark)}\nTHE ADDITIONS:\n<additions>\n${response.slice(addOn.before.length).trim()}\n</additions>` : '') +
      (earlier ? `\n\nA QUICKER MARKER was unsure and decided:\n${earlier.points.map((p) => `- ${p.point}: ${p.asked ? p.credit : 'not asked'} (${p.reasoning})`).join('\n')}\nMark the answer afresh and independently; do not lean on its mark. change_reason: if your credits differ from the quicker marker's, one or two sentences to the student saying what it got wrong (e.g. it missed that the answer does say X, or credited an idea that is wrong); otherwise "".` : ''),
    schema: earlier ? CHECK_SCHEMA : MARK_SCHEMA,
    maxTokens: 6000,
    expectedOutputTokens: 900,
    effort: 'low',
    onText,
  };
  return askWhole(() => callJSON<MarkOut>(call), (o) => clean(o) && wholeReply(o.points, it.rubric.length));
}

/** Marks got, the score and (3+ marks) the exam grade, all counted from the points. */
function tally(points: MarkPoint[], firstPct = 0): Pick<MarkDetail, 'score' | 'marks' | 'reasoning' | 'exam'> {
  const got = gotOf(points), of = points.length, share = shareOf(points);
  const pct = share === 1 && firstPct ? Math.max(70, Math.min(100, firstPct)) : coveragePct(share);
  const cls = classOf(pct);
  return {
    score: Math.round(share * 100) / 100,
    marks: { got, of },
    reasoning: `${got} of ${of} marks.`,
    ...(of >= 3 ? { exam: { cls: cls === 'high first' ? 'first' : cls, pct } } : {}),
  };
}

/** The tip, unless the mark you see is already 100% (every point made can still be 68%). */
const tipFor = (t: Pick<MarkDetail, 'score' | 'exam'>, tip = '') => (tip.trim() && (t.exam?.pct ?? t.score * 100) < 100 ? { tip: tip.trim() } : {});

/** The marker's reply as a mark. Only points the question asks for count or are shown; the app does the adding up. */
export function markFrom(raw: MarkOut): MarkDetail {
  const out = tidy(raw); // replies still streaming in, or saved before this check, haven't been through askWhole
  const asked = out.points.filter((p) => p.asked);
  const points: MarkPoint[] = (asked.length ? asked : out.points).map(({ point, reasoning, credit, line, note }) => ({
    point, reasoning, credit, awarded: credit === 'full', line: line.trim() || point, ...(credit !== 'none' && note.trim() ? { note: note.trim() } : {}),
  }));
  if (!points.length) throw new Error('The marker gave no marking points.');
  const t = tally(points, out.first_class ? out.exam_percent || 70 : 0);
  const gaps = out.first_gaps.map((g) => g.trim()).filter(Boolean).slice(0, 2);
  return {
    by: 'ai',
    ...t,
    points,
    confidence: out.confidence,
    ...tipFor(t, out.tip),
    ...(t.exam && t.score === 1 && t.exam.cls !== 'first' && gaps.length ? { firstGaps: gaps } : {}),
    ...(t.exam && out.model_answer.trim() ? { modelAnswer: out.model_answer.trim() } : {}),
    ...(out.change_reason?.trim() ? { changeReason: out.change_reason.trim() } : {}),
  };
}

/**
 * The points after a dispute: only contested ones can change, and only upwards. `from` is how many points came before
 * these in the numbering. A point found not to be asked for is dropped, unless that would lower the mark.
 */
export function applyDispute(points: MarkPoint[], contested: DisputeOut['contested'], from = 0): MarkPoint[] {
  const by = new Map(contested.map((c) => [c.n - from - 1, c]));
  const raised = points.map((p, i): MarkPoint => {
    const c = by.get(i);
    if (!c || WORTH[c.credit] <= WORTH[creditOf(p)]) return p;
    return { point: p.point, reasoning: c.reasoning, credit: c.credit, awarded: c.credit === 'full', line: c.line.trim() || p.line || p.point, ...(c.credit !== 'none' && c.note.trim() ? { note: c.note.trim() } : {}) };
  });
  return points.reduce((kept, _, i) => {
    if (by.get(i)?.asked !== false) return kept;
    const without = kept.filter((p) => p !== raised[i]);
    return without.length && shareOf(without) >= shareOf(kept) ? without : kept;
  }, raised);
}

/** You disputed a written answer's mark: Sonnet looks again at the points you contest, and the rest of the mark stands. */
export async function remarkShortAI(it: Item, response: string, reason: string, mark: MarkDetail): Promise<MarkDetail> {
  const before = mark.points ?? [], question = await base(it, response);
  const out = await askWhole(() => callJSON<DisputeOut>({
    purpose: 'mark again (disputed)',
    tier: 'MARK',
    system: disputeSystem(false),
    user: `${question}\n\nFIRST MARK (points the question doesn't ask for are already left out):\n${decided(before)}\n\nTHE STUDENT'S REASON:\n<reason>\n${reason.slice(0, 500)}\n</reason>`,
    schema: DISPUTE_SCHEMA,
    maxTokens: 6000,
    expectedOutputTokens: 500,
    effort: 'low',
  }), clean);
  const points = applyDispute(before, out.contested), t = tally(points);
  const { exam: was, firstGaps: _, tip: oldTip, ...rest } = mark;
  const exam = t.exam && was && was.pct > t.exam.pct ? was : t.exam;
  const gap = points.length >= 3 && t.score === 1 && exam?.cls !== 'first' ? out.first_gap.trim() || mark.firstGaps?.[0] : '';
  // the old tip may correct something that has just been given credit, so it only stays with an unchanged mark
  const tip = out.tip?.trim() || (t.score === mark.score ? oldTip : '');
  return { ...rest, ...t, points, ...(exam ? { exam } : {}), ...tipFor({ ...t, exam }, tip), ...(gap ? { firstGaps: [gap] } : {}), changeReason: out.reply.trim() };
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
  const out = tidy(await callJSON<ReviewOut>({
    purpose: 'feedback',
    tier: 'BULK',
    system: REVIEW_SYSTEM,
    user: reviewUser(TYPE_NAME[it.type], questionText(it), correct, studentAnswer, await passageFor(it), await iloText(it)),
    schema: REVIEW_SCHEMA,
    maxTokens: 6000,
    expectedOutputTokens: 350,
    effort: 'low',
  }));
  if (it.type !== 'cloze' || !studentAnswer.trim()) out.acceptable = false;
  await kvSet(key, out);
  return out;
}
