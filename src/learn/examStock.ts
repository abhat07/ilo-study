/**
 * Questions for MCQ practice, written like Section 1 of the exam: five options, ONE, TWO or THREE of them right, each
 * option its own claim to judge. The write-ahead computer (your subscription, no API cost) keeps a small unseen stock on
 * the lesson steps you've already answered.
 *  - MCQ papers use nothing else, so a module with too few has no paper that day rather than an easy one.
 *  - They have the status 'exam', so review, lessons and the upkeep steps (which ask for 'active') never use them.
 *  - Each belongs to a lesson step, so a miss brings that subtopic's own review back (session.ts quickHolds).
 *  - Near-true wrong options make a wrong answer key likelier, and a wrong key costs marks: a second reading answers each
 *    question without seeing the key, and one it disagrees with, or finds too easy, debatable, a repeat or a giveaway, is dropped.
 */
import { byModule, db, notifyChange, uid } from '../db';
import { callJSON, RefusedError, type JsonCall } from '../ai/client';
import { clearGaps, noteGap, waiting } from './gaps';
import { MODELS } from '../ai/pricing';
import { GEN_SCHEMA, styleBlock, type GenDataOut } from '../ai/prompts';
import { dataProblem, SPOKEN, toData } from '../engine/generate';
import { papers } from '../engine/daily';
import { newCard } from '../engine/scheduler';
import { normalise, quoteInPassage } from '../ingest/text';
import { styleGuide } from '../papers/store';
import { moduleAims } from '../plan/store';
import type { Chunk, Item, Lecture, LearnSection } from '../types';
import { homeOf, openedSections, pointOf, stepKey } from './points';
import { lectureMaterial, materialText } from './sections';

/** Unused questions kept ready per module: two days' papers. */
export const EXAM_STOCK = 40;
/** Questions asked for at a time, on one lecture. */
export const EXAM_BATCH = 8;
/** Batches per module each run. */
const BATCHES = 4;
const EXAM_OPTIONS = 5;
/** One day's paper. With fewer unused than this, used-up lectures are tried again. */
const PAPER = 20;
/** Synced: a lecture little new could be written on, and how many learned steps it had then. */
export const DRY_PREFIX = 'writer:dry:';

export interface ExamOut { prompt: string; options: string[]; right: number[]; why: string[]; data?: GenDataOut; step: number; passage_id: string; source_quote: string; explanation: string; transfer: boolean }

const str = { type: 'string' }, int = { type: 'integer' }, bool = { type: 'boolean' };
const list = (props: Record<string, unknown>) => ({
  type: 'object', required: ['questions'], additionalProperties: false,
  properties: { questions: { type: 'array', items: { type: 'object', properties: props, required: Object.keys(props), additionalProperties: false } } },
});
const SCHEMA = list({
  prompt: str, options: { type: 'array', items: str }, right: { type: 'array', items: int }, why: { type: 'array', items: str },
  data: (GEN_SCHEMA as any).properties.items.items.properties.data, step: int, passage_id: str, source_quote: str, explanation: str, transfer: bool,
});

export const EXAM_SYSTEM = `You write Section 1 (multiple choice) of a second-year Biological Sciences exam at Imperial College London. A student who has revised well usually scores about half marks on it, because wrong ticks lose marks and most wrong options sound right.

FORMAT
- Exactly 5 options. 1, 2 or 3 of them are right (right = their 0-based positions). The stem says how many, in capitals: "Which ONE of the following...", "Which TWO of the following statements about ... are correct?", "Which THREE...".
- Mostly stems that name a topic and ask which statements about it are correct, so the student must judge five separate claims. Vary the rest: which are attributes, limitations or uses of something; which explain an observation; what a small results table or chart supports; the right order or ranking; the right pair of values or outcome with its reason; a short calculation with five numeric options, each wrong one the result of a real mistake in method.
- About one question in four gives data or an unfamiliar scenario to interpret (transfer = true for a new scenario). data: kind "none" with empty fields when there is none; otherwise "table", "line", "bar" or "scatter" with 2-6 columns, realistic numbers, hypothetical = true, and the first column as the x axis for a chart. Never mention a figure that isn't in data.

DIFFICULTY (what makes it an exam question, not a quick check)
- The options cover different facts about the topic, drawn from across the lecture, so knowing one fact does not settle the question.
- Every wrong option is nearly true and tempting to someone who half knows the material: a true statement about a neighbouring process, enzyme, organism or technique; the direction, order, strand, end or cause and effect reversed; the right mechanism with one wrong detail; a real figure out by enough to matter; a true rule stretched beyond where it holds.
- Test the specifics a second-year is expected to know (which end, which enzyme, which conditions, what it is used for, what limits it, what a result would show), not a definition anyone could guess.
- Options are bare claims to judge, as in the real paper. Don't add a reason ("because", "since", "so", "as") unless the stem asks for one: a reason gives a wrong option a second place to look wrong.
- Where the material allows, make the student put two facts together, or tell apart two things that are easily confused, rather than recognise one sentence. A calculation or scenario needs at least two steps or facts to work out.
- Give nothing away by wording. No silly or irrelevant options. No two options that simply contradict each other. "Always", "only", "never" and "all" are rare, and appear in right options as well as wrong ones. Right options are no longer, more careful or more detailed than wrong ones, and reuse no more words from the stem.
- Hard but fair: every option is clearly right or clearly wrong from the material and sound biology. Nothing debatable, no trick of wording, no trivia about the lecturer, the slides or an anecdote.

RULES
- The lecture material is the source of truth. The student sees only the question: never mention the lecture, slides or passages. Clean, concise British English; options of one line, usually 5-14 words, without full stops.
- step = the number of the listed step the question mainly tests. passage_id = the passage that supports the right answer, and source_quote is 8-40 words copied verbatim from it.
- why[i] = one sentence on why option i is right or wrong, giving the correct fact. explanation = 1-3 sentences on the idea behind the question. Options are shuffled when shown, so never refer to one by letter, number or position: say what it claims.
- Don't repeat a question already written (listed) or test the same set of claims again.`;

export const EXAM_CHECK_SYSTEM = `You sit a second-year Biological Sciences multiple-choice exam as the examiner's checker. You are not shown the answer key. For each question, judge every option on its own from the lecture material and sound biology, redoing any calculation, then give:
- right: the 0-based positions of every option that is correct (however many the stem asks for).
- clear: false if any option is debatable, depends on interpretation, or is both arguably right and arguably wrong (including an option meant as wrong that sound biology beyond the lecture could make true), if the stem or data are not enough to answer, or if the number the stem asks for is not the number that are correct.
- giveaway: true if someone who had not studied the topic could pick the right options from the wording alone (silly or extreme wrong options, right ones that are longer or more careful, options that repeat the stem).
- easy: true if a student who had skimmed the topic once would get full marks: one fact or one step settles it, school or first-year knowledge is enough, or most wrong options belong to an unrelated process and fall away at once. A question that needs several separate specifics judged, or two steps worked out, is not easy.
- repeat: true if it tests the same thing as a question under ALREADY WRITTEN or an earlier one in this list, so that a student who had worked out that one could answer this from memory of it. The same topic, technique or type of data with different claims to judge is not a repeat.
working: one short line per option.`;

const CHECK_SCHEMA = list({ n: int, working: str, right: { type: 'array', items: int }, clear: bool, giveaway: bool, easy: bool, repeat: bool });

const mean = (xs: string[]) => xs.reduce((n, x) => n + x.trim().length, 0) / xs.length;

/** The stem asks for a reason, so the options may give one. */
const REASON = /\b(reason|why|explain|explains|because)\b/i;

/** Why a written question can't be used, or null. */
export function examProblem(q: ExamOut, passage: string): string | null {
  const right = new Set(q.right);
  if (!q.prompt?.trim()) return 'empty prompt';
  if (q.options?.length !== EXAM_OPTIONS || q.options.some((o) => !o.trim()) || new Set(q.options.map(normalise)).size !== EXAM_OPTIONS) return 'needs 5 different options';
  if (right.size < 1 || right.size > 3 || right.size !== q.right.length || q.right.some((i) => !Number.isInteger(i) || i < 0 || i >= EXAM_OPTIONS)) return 'needs 1 to 3 right options';
  if (!REASON.test(q.prompt) && q.options.filter((o) => /\b(because|since)\b|, (so|as)\b/i.test(o)).length > 1) return 'options explain themselves';
  const said = q.prompt.match(/\b(ONE|TWO|THREE|FOUR|FIVE)\b/)?.[1];
  if (said && said !== ['ONE', 'TWO', 'THREE'][right.size - 1]) return 'the stem asks for a different number';
  if (q.why?.length !== EXAM_OPTIONS) return 'needs a reason for every option';
  if ([q.prompt, ...q.options].some((t) => SPOKEN.test(t))) return 'spoken filler';
  const yes = mean(q.options.filter((_, i) => right.has(i))), no = mean(q.options.filter((_, i) => !right.has(i)));
  if (yes > no * 1.3 && yes - no > 8) return 'the right options are longer';
  return dataProblem(q.data) ?? (quoteInPassage(q.source_quote ?? '', passage) ? null : 'source quote not found in passage');
}

interface Step { s: LearnSection; k: number }
/** Lesson steps whose subtopic you've answered, by lecture. Only in lesson sections you've opened: papers skip the rest (reviewable()). */
export function reachedSteps(sections: LearnSection[], items: Item[]): Map<string, Step[]> {
  const reached = reachedPoints(items), out = new Map<string, Step[]>();
  const opened = openedSections(sections);
  for (const s of sections) if (opened.has(s.id)) s.points.forEach((p, k) => {
    if (!p.repeatOf && reached.has(pointOf({ id: '', point: stepKey(s.id, k) }))) out.set(s.lectureId, [...(out.get(s.lectureId) ?? []), { s, k }]);
  });
  return out;
}
/** Subtopics you've answered a question on, in a lesson or review. */
export const reachedPoints = (items: Item[]) => new Set(items.filter((i) => i.seenCount > 0 && i.status !== 'exam').map(pointOf));

const letters = (q: Pick<ExamOut, 'prompt' | 'options' | 'data'>, n: number) =>
  `QUESTION ${n}. ${q.prompt}\n${q.data && q.data.kind !== 'none' ? `DATA: ${JSON.stringify(q.data)}\n` : ''}${q.options.map((o, i) => `${i}. ${o}`).join('\n')}`;

/** One batch on one lecture: written, checked blind and saved. Returns those added. */
async function writeBatch(L: Lecture, steps: Step[], had: Item[]): Promise<Item[]> {
  const d = await db();
  const [chunks, files, mod, aims, guide] = await Promise.all([byModule('chunks', L.moduleId), byModule('files', L.moduleId), d.get('modules', L.moduleId), moduleAims(L.moduleId), styleGuide(L.moduleId)]);
  const material = lectureMaterial(L, chunks, new Map(files.map((f) => [f.id, f])));
  if (!material.passages.length) return [];
  const passage = new Map<string, Chunk>(material.passages.map((c, i) => [`p${i + 1}`, c]));
  const prefix = materialText(L, mod?.name ?? L.moduleId, aims, material);
  const written = `ALREADY WRITTEN:\n${had.map((i) => `- ${i.prompt} (${i.options.map((o, k) => (i.type === 'mcq' ? k === i.correctIndex : i.correctIndices?.includes(k)) ? `RIGHT: ${o}` : o).join(' | ')})`).join('\n') || '(none)'}`;
  const used = (x: Step) => had.filter((i) => i.point === stepKey(x.s.id, x.k)).length;
  const n = Math.min(EXAM_BATCH, steps.length), three = Math.round(n / 5), two = Math.round((n - three) / 2), applied = Math.round(n / 3);
  const ask: Omit<JsonCall, 'purpose' | 'system' | 'user' | 'schema'> = { tier: 'MARK', prefix, maxTokens: 32_000, expectedOutputTokens: 6000, effort: 'medium' };
  const out = await callJSON<{ questions: ExamOut[] }>({
    ...ask, purpose: 'exam questions', system: EXAM_SYSTEM, schema: SCHEMA,
    user: `STEPS THE STUDENT HAS LEARNED (number. [questions so far] text). Test only these; other material may be used for wrong options:\n${steps.map((x, i) => `${i}. [${used(x)}] ${x.s.points[x.k].label ?? ''}: ${x.s.points[x.k].text}`).join('\n')}\n\n${written}\n\nWrite ${n} questions, each on a different step, choosing steps with the fewest questions so far: ${n - two - three} with ONE right option, ${two} with TWO, ${three} with THREE. At least ${applied} of them must use a data table or chart, a calculation, or a new scenario (an unfamiliar mutant, cross, patient, population or experiment) that has to be worked out. Before you answer, compare lengths: in each question the right options must be no longer on average than the wrong ones.` + styleBlock(guide),
  });
  const prompts = new Set(had.map((i) => normalise(i.prompt + i.options.join())));
  const ok = (out.questions ?? []).filter((q) => {
    const c = passage.get(q.passage_id), key = normalise(q.prompt + q.options?.join());
    const why = !steps[q.step] ? 'unknown step' : !c ? 'unknown passage' : prompts.has(key) ? 'repeat' : examProblem(q, c.text);
    if (why) console.warn(`exam question dropped: ${why}`); else prompts.add(key);
    return !why;
  });
  if (!ok.length) return [];
  const check = await callJSON<{ questions: { n: number; right: number[]; clear: boolean; giveaway: boolean; easy: boolean; repeat: boolean }[] }>({
    ...ask, purpose: 'exam check', system: EXAM_CHECK_SYSTEM, schema: CHECK_SCHEMA, user: `${written}\n\nQUESTIONS TO CHECK\n${ok.map((q, i) => letters(q, i + 1)).join('\n\n')}`,
  });
  const now = Date.now(), made: Item[] = [];
  for (const [k, q] of ok.entries()) {
    const v = check.questions?.find((x) => x.n === k + 1), right = [...q.right].sort();
    if (!v || !v.clear || v.giveaway || v.easy || v.repeat || String([...v.right].sort()) !== String(right)) { console.warn(`exam question dropped: ${!v ? 'not checked' : v.giveaway ? 'gives itself away' : v.easy ? 'too easy' : v.repeat ? 'repeats another' : v.clear ? 'answer key disagreed' : 'debatable'}`); continue; }
    const c = passage.get(q.passage_id)!, { s, k: point } = steps[q.step], data = toData(q.data);
    const it: Item = {
      id: uid('it_'), moduleId: L.moduleId, iloIds: [s.iloId], type: right.length === 1 ? 'mcq' : 'multi', level: q.transfer ? 3 : 2, transfer: !!q.transfer, prompt: q.prompt.trim(),
      options: q.options.map((o) => o.trim()), correctIndex: right[0], ...(right.length > 1 ? { correctIndices: right } : {}), distractorWhy: q.why, ...(data ? { data } : {}),
      answer: right.map((i) => q.options[i].trim()).join('; '), acceptedAnswers: [], steps: [], explanation: q.explanation, rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
      source: { chunkId: c.id, fileName: c.fileName, locator: c.locator, quote: q.source_quote, chunkHash: c.hash },
      cacheKey: `exam|${L.id}|${now}|${k}`, model: MODELS.MARK, createdAt: now, status: 'exam', card: newCard(), seenCount: 0, lectureId: L.id, point: stepKey(s.id, point),
    };
    await d.put('items', it);
    made.push(it);
  }
  if (made.length) notifyChange();
  return made;
}

/** Tops up a module's unused stock, the lecture with the fewest for its size first. Returns how many were added. */
export async function writeExamStock(moduleId: string): Promise<number> {
  const [lectures, sections, items, past] = await Promise.all([byModule('lectures', moduleId), byModule('sections', moduleId), byModule('items', moduleId), papers()]);
  const steps = reachedSteps(sections, items), used = new Set(past.flatMap((x) => x.p.ids)), dry = new Set<string>(), opened = openedSections(sections);
  const had = items.filter((i) => i.status === 'exam'), before = had.length;
  const unused = () => had.filter((i) => !used.has(i.id) && steps.has(i.lectureId!) && opened.has(homeOf(i)!)).length;
  const d = await db();
  if (unused() >= PAPER) for (const l of lectures) if (steps.has(l.id) && ((await d.get('kv', DRY_PREFIX + l.id)) as { steps: number } | undefined)?.steps === steps.get(l.id)!.length) dry.add(l.id);
  for (const id of await waiting('exam')) dry.add(id);
  const share = (l: Lecture) => had.filter((i) => i.lectureId === l.id).length / steps.get(l.id)!.length;
  for (let b = 0; b < BATCHES && unused() < EXAM_STOCK; b++) {
    const L = lectures.filter((l) => steps.has(l.id) && !dry.has(l.id)).sort((x, y) => share(x) - share(y) || x.number - y.number)[0];
    if (!L) break;
    const made = await writeBatch(L, steps.get(L.id)!, had.filter((i) => i.lectureId === L.id)).catch((e) => { if (!(e instanceof RefusedError)) throw e; return null; });
    if (!made) { dry.add(L.id); await noteGap('exam', L.id, `No new MCQ practice questions for ${L.id}`); continue; } // declined, not finished: only this run leaves it out
    await clearGaps('exam', [L.id]);
    had.push(...made);
    if (made.length < 2) { // little new is left in it: not again until more of it is learned
      dry.add(L.id);
      await d.put('kv', { at: Date.now(), upd: Date.now(), steps: steps.get(L.id)!.length }, DRY_PREFIX + L.id);
    }
  }
  return had.length - before;
}
