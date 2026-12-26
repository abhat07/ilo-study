/**
 * Questions for MCQ practice, written like Section 1 of the exam: five options, ONE, TWO or THREE of them right, each
 * option its own claim to judge. The write-ahead computer (your subscription, no API cost) keeps a small unseen stock on
 * the lesson steps you've already answered.
 *  - They have the status 'exam', so review, lessons and the upkeep steps (which ask for 'active') never use them.
 *  - Each belongs to a lesson step, so a miss brings that subtopic's own review back (session.ts quickHolds).
 *  - Near-true wrong options make a wrong answer key likelier, and a wrong key costs marks: a second reading answers each
 *    question without seeing the key, and one it disagrees with, or finds a giveaway or a debatable option in, is dropped.
 */
import { byModule, db, notifyChange, uid } from '../db';
import { callJSON, orSkip, type JsonCall } from '../ai/client';
import { MODELS } from '../ai/pricing';
import { GEN_SCHEMA, styleBlock, type GenDataOut } from '../ai/prompts';
import { dataProblem, SPOKEN, toData } from '../engine/generate';
import { newCard } from '../engine/scheduler';
import { normalise, quoteInPassage } from '../ingest/text';
import { styleGuide } from '../papers/store';
import { moduleAims } from '../plan/store';
import type { Chunk, Item, Lecture, LearnSection } from '../types';
import { pointOf, stepKey } from './points';
import { lectureMaterial, materialText } from './sections';

/** Unseen questions kept ready per module (both together: over two papers). */
export const EXAM_STOCK = 24;
/** Questions asked for at a time, on one lecture. */
export const EXAM_BATCH = 8;
/** Lectures written for per module each run. */
const BATCHES = 3;
export const EXAM_OPTIONS = 5;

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
- Give nothing away by wording. No silly or irrelevant options. No two options that simply contradict each other. "Always", "only", "never" and "all" are rare, and appear in right options as well as wrong ones. Right options are no longer, more careful or more detailed than wrong ones, and reuse no more words from the stem.
- Hard but fair: every option is clearly right or clearly wrong from the material and sound biology. Nothing debatable, no trick of wording, no trivia about the lecturer, the slides or an anecdote.

RULES
- The lecture material is the source of truth. The student sees only the question: never mention the lecture, slides or passages. Clean, concise British English; options of one line, usually 6-20 words, without full stops.
- step = the number of the listed step the question mainly tests. passage_id = the passage that supports the right answer, and source_quote is 8-40 words copied verbatim from it.
- why[i] = one sentence on why option i is right or wrong, giving the correct fact. explanation = 1-3 sentences on the idea behind the question.
- Don't repeat a question already written (listed) or test the same set of claims again.`;

export const EXAM_CHECK_SYSTEM = `You sit a second-year Biological Sciences multiple-choice exam as the examiner's checker. You are not shown the answer key. For each question, judge every option on its own from the lecture material and sound biology, redoing any calculation, then give:
- right: the 0-based positions of every option that is correct (however many the stem asks for).
- clear: false if any option is debatable, depends on interpretation, or is both arguably right and arguably wrong, if the stem or data are not enough to answer, or if the number the stem asks for is not the number that are correct.
- giveaway: true if someone who had not studied the topic could pick the right options from the wording alone (silly or extreme wrong options, right ones that are longer or more careful, options that repeat the stem).
working: one short line per option.`;

const CHECK_SCHEMA = list({ n: int, working: str, right: { type: 'array', items: int }, clear: bool, giveaway: bool });

const mean = (xs: string[]) => xs.reduce((n, x) => n + x.trim().length, 0) / xs.length;

/** Why a written question can't be used, or null. */
export function examProblem(q: ExamOut, passage: string): string | null {
  const right = new Set(q.right);
  if (!q.prompt?.trim()) return 'empty prompt';
  if (q.options?.length !== EXAM_OPTIONS || q.options.some((o) => !o.trim()) || new Set(q.options.map(normalise)).size !== EXAM_OPTIONS) return 'needs 5 different options';
  if (right.size < 1 || right.size > 3 || right.size !== q.right.length || q.right.some((i) => !Number.isInteger(i) || i < 0 || i >= EXAM_OPTIONS)) return 'needs 1 to 3 right options';
  const said = q.prompt.match(/\b(ONE|TWO|THREE|FOUR|FIVE)\b/)?.[1];
  if (said && said !== ['ONE', 'TWO', 'THREE'][right.size - 1]) return 'the stem asks for a different number';
  if (q.why?.length !== EXAM_OPTIONS) return 'needs a reason for every option';
  if ([q.prompt, ...q.options].some((t) => SPOKEN.test(t))) return 'spoken filler';
  const yes = mean(q.options.filter((_, i) => right.has(i))), no = mean(q.options.filter((_, i) => !right.has(i)));
  if (yes > no * 1.3 && yes - no > 8) return 'the right options are longer';
  return dataProblem(q.data) ?? (quoteInPassage(q.source_quote ?? '', passage) ? null : 'source quote not found in passage');
}

interface Step { s: LearnSection; k: number }
/** Lesson steps whose subtopic you've answered, by lecture. Only lectures you've started: review can touch a later one's subtopic early, and papers skip those (covered()). */
export function reachedSteps(sections: LearnSection[], items: Item[]): Map<string, Step[]> {
  const reached = reachedPoints(items), out = new Map<string, Step[]>();
  const begun = new Set(items.filter((i) => i.sectionId && i.seenCount > 0).map((i) => i.sectionId)), started = new Set(sections.filter((s) => begun.has(s.id)).map((s) => s.lectureId));
  for (const s of sections) if (started.has(s.lectureId)) s.points.forEach((p, k) => {
    if (!p.repeatOf && reached.has(pointOf({ id: '', point: stepKey(s.id, k) }))) out.set(s.lectureId, [...(out.get(s.lectureId) ?? []), { s, k }]);
  });
  return out;
}
/** Subtopics you've answered a question on, in a lesson or review. */
export const reachedPoints = (items: Item[]) => new Set(items.filter((i) => i.seenCount > 0 && i.status !== 'exam').map(pointOf));

const letters = (q: Pick<ExamOut, 'prompt' | 'options' | 'data'>, n: number) =>
  `QUESTION ${n}. ${q.prompt}\n${q.data && q.data.kind !== 'none' ? `DATA: ${JSON.stringify(q.data)}\n` : ''}${q.options.map((o, i) => `${i}. ${o}`).join('\n')}`;

/** One batch on one lecture: written, checked blind and saved. Returns how many were added. */
async function writeBatch(L: Lecture, steps: Step[], had: Item[]): Promise<number> {
  const d = await db();
  const [chunks, files, mod, aims, guide] = await Promise.all([byModule('chunks', L.moduleId), byModule('files', L.moduleId), d.get('modules', L.moduleId), moduleAims(L.moduleId), styleGuide(L.moduleId)]);
  const material = lectureMaterial(L, chunks, new Map(files.map((f) => [f.id, f])));
  if (!material.passages.length) return 0;
  const passage = new Map<string, Chunk>(material.passages.map((c, i) => [`p${i + 1}`, c]));
  const prefix = materialText(L, mod?.name ?? L.moduleId, aims, material);
  const used = (x: Step) => had.filter((i) => i.point === stepKey(x.s.id, x.k)).length;
  const n = Math.min(EXAM_BATCH, steps.length), three = Math.round(n / 5), two = Math.round((n - three) / 2), applied = Math.round(n / 3);
  const ask: Omit<JsonCall, 'purpose' | 'system' | 'user' | 'schema'> = { tier: 'MARK', prefix, maxTokens: 32_000, expectedOutputTokens: 6000, effort: 'medium' };
  const out = await callJSON<{ questions: ExamOut[] }>({
    ...ask, purpose: 'exam questions', system: EXAM_SYSTEM, schema: SCHEMA,
    user: `STEPS THE STUDENT HAS LEARNED (number. [questions so far] text). Test only these; other material may be used for wrong options:\n${steps.map((x, i) => `${i}. [${used(x)}] ${x.s.points[x.k].label ?? ''}: ${x.s.points[x.k].text}`).join('\n')}\n\nALREADY WRITTEN:\n${had.map((i) => `- ${i.prompt} (${i.options.join(' | ')})`).join('\n') || '(none)'}\n\nWrite ${n} questions, each on a different step, choosing steps with the fewest questions so far: ${n - two - three} with ONE right option, ${two} with TWO, ${three} with THREE. At least ${applied} of them must use a data table or chart, a calculation, or a new scenario (an unfamiliar mutant, cross, patient, population or experiment) that has to be worked out. Before you answer, compare lengths: in each question the right options must be no longer on average than the wrong ones.` + styleBlock(guide),
  });
  const prompts = new Set(had.map((i) => normalise(i.prompt + i.options.join())));
  const ok = (out.questions ?? []).filter((q) => {
    const c = passage.get(q.passage_id), key = normalise(q.prompt + q.options?.join());
    const why = !steps[q.step] ? 'unknown step' : !c ? 'unknown passage' : prompts.has(key) ? 'repeat' : examProblem(q, c.text);
    if (why) console.warn(`exam question dropped: ${why}`); else prompts.add(key);
    return !why;
  });
  if (!ok.length) return 0;
  const check = await orSkip(callJSON<{ questions: { n: number; right: number[]; clear: boolean; giveaway: boolean }[] }>({
    ...ask, purpose: 'exam check', system: EXAM_CHECK_SYSTEM, schema: CHECK_SCHEMA, user: ok.map((q, i) => letters(q, i + 1)).join('\n\n'),
  }), null);
  const now = Date.now();
  let made = 0;
  for (const [k, q] of ok.entries()) {
    const v = check?.questions?.find((x) => x.n === k + 1), right = [...q.right].sort();
    if (!v || !v.clear || v.giveaway || String([...v.right].sort()) !== String(right)) { console.warn(`exam question dropped: ${!v ? 'not checked' : v.giveaway ? 'gives itself away' : v.clear ? 'answer key disagreed' : 'debatable'}`); continue; }
    const c = passage.get(q.passage_id)!, { s, k: point } = steps[q.step], data = toData(q.data);
    await d.put('items', {
      id: uid('it_'), moduleId: L.moduleId, iloIds: [s.iloId], type: right.length === 1 ? 'mcq' : 'multi', level: q.transfer ? 3 : 2, transfer: !!q.transfer, prompt: q.prompt.trim(),
      options: q.options.map((o) => o.trim()), correctIndex: right[0], ...(right.length > 1 ? { correctIndices: right } : {}), distractorWhy: q.why, ...(data ? { data } : {}),
      answer: right.map((i) => q.options[i].trim()).join('; '), acceptedAnswers: [], steps: [], explanation: q.explanation, rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
      source: { chunkId: c.id, fileName: c.fileName, locator: c.locator, quote: q.source_quote, chunkHash: c.hash },
      cacheKey: `exam|${L.id}|${now}|${k}`, model: MODELS.MARK, createdAt: now, status: 'exam', card: newCard(), seenCount: 0, lectureId: L.id, point: stepKey(s.id, point),
    });
    made++;
  }
  if (made) notifyChange();
  return made;
}

/** Tops up a module's unseen stock, the lecture with the fewest for its size first. Returns how many were added. */
export async function writeExamStock(moduleId: string): Promise<number> {
  const [lectures, sections, items] = await Promise.all([byModule('lectures', moduleId), byModule('sections', moduleId), byModule('items', moduleId)]);
  const steps = reachedSteps(sections, items), had = items.filter((i) => i.status === 'exam');
  let unseen = had.filter((i) => i.seenCount === 0 && steps.has(i.lectureId!)).length, made = 0;
  const share = (l: Lecture) => had.filter((i) => i.lectureId === l.id).length / steps.get(l.id)!.length;
  const todo = lectures.filter((l) => steps.has(l.id)).sort((a, b) => share(a) - share(b) || a.number - b.number);
  for (const L of todo.slice(0, BATCHES)) {
    if (unseen >= EXAM_STOCK) break;
    const n = await writeBatch(L, steps.get(L.id)!, had.filter((i) => i.lectureId === L.id));
    made += n; unseen += n;
  }
  return made;
}
