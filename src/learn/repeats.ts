/**
 * Repeated teaching inside one lecture. Each ILO's section is written from the whole lecture, so neighbouring ILOs
 * (restriction enzymes, then ligases, then phosphatases) can teach the same idea again. The write-ahead computer
 * (subscription) checks one lecture at a time, earliest first, and hides a step or question only when a second,
 * separate check finds that one or two earlier steps (for a question, one
 * earlier question) cover all of it. Hidden steps stay in place (progress is stored by step
 * position) and hidden questions are retired with REPEAT_REASON, so both can come back.
 * Never touched: anything you've read or answered, end-of-section and essay-style questions, data and new-scenario
 * questions, and a point the lecturer stressed unless the step that stays is stressed too.
 */
import { byModule, db, notifyChange, sha256 } from '../db';
import { callJSON, RefusedError } from '../ai/client';
import { clearGaps, noteGap, waiting } from './gaps';
import { sectionsOf } from './lectures';
import { stepKey } from './points';
import { covered, liveItems, readToOf } from './progress';
import type { Item, LearnPoint, LearnSection, Lecture } from '../types';

export const REPEAT_REASON = 'Repeats another question in this lecture';

export const obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const ints = { type: 'array', items: { type: 'integer' } };
const FIND = obj({ repeats: { type: 'array', items: obj({ n: { type: 'integer' }, covered_by: ints }) } });
const VERIFY = obj({ checks: { type: 'array', items: obj({ n: { type: 'integer' }, missing: { type: 'string' }, covered_by: ints }) } });

export const STEPS_FIND = `You check one lecture's lesson for repeated teaching. The lesson is a numbered list of short steps, taught in order, grouped into sections (one per learning outcome). A step is a REPEAT only if one or two EARLIER steps already teach every examinable fact in it, so a student who has just learned them would gain nothing from it. It is NOT a repeat if it adds any new fact, number, mechanism, reason, consequence, example, condition or comparison, if it connects ideas the earlier steps only state separately (e.g. how a mechanism gives an evolutionary benefit), or if it is the step that directly answers its own section's learning outcome (e.g. the contrast the outcome asks for). Go through every step. When it is close, include it: a second check decides. For each repeat give its number (n) and the one or two earlier steps that teach it (covered_by).`;

export const STEPS_VERIFY = `A student's lesson is about to lose some steps thought to repeat earlier ones. Your job is to protect the student's learning: find anything that would be lost. The steps marked KEEP stay; each step marked CHECK would be removed. For every CHECK step, compare it fact by fact with the one or two KEEP steps BEFORE it that are closest. missing: every examinable fact, number, name, mechanism, reason, consequence, example, condition or comparison in the CHECK step that those steps do not state, even if other steps mention it. A connection between two ideas is missing unless one step already makes that connection. Also say so if the section would no longer answer its learning outcome without it. Use "" only when nothing at all is missing. covered_by: the numbers of those one or two earlier KEEP steps.`;

export const QUESTIONS_FIND = `You check one lecture's practice questions for repeats. They are numbered in the order they are asked. A question is a REPEAT only if ONE EARLIER question already makes the student retrieve and write (or choose) every marking point it tests, so answering it straight after that one would be the same work in different words. It is NOT a repeat if it tests any marking point that one doesn't, brings together ideas that are only tested separately, asks for reasoning, a comparison, a prediction or a link between ideas that that one doesn't, or uses a new scenario, organism, experiment or data. The section it is in and its format don't make it different. Go through every question. When it is close, include it: a second check decides. For each repeat give its number (n) and the earlier question that covers it (covered_by).`;

export const QUESTIONS_VERIFY = `A student is about to lose some practice questions thought to repeat earlier ones. Your job is to protect the student's learning: find any practice that would be lost. The questions marked KEEP stay; each question marked CHECK would be removed. For every CHECK question, compare it point by point with the ONE KEEP question BEFORE it that is closest. missing: every marking point, or kind of reasoning (explaining why, comparing, predicting, linking ideas), that this one question does not make the student produce, even if other questions cover parts of it: bringing ideas together is practice of its own. Use "" only when nothing at all is missing. covered_by: the number of that one earlier KEEP question.`;

/** Numbers, names and abbreviations (31-bp, BamHI, Tn10, AAV): what a wordy check could overlook. */
export const specifics = (text: string) => new Set(text.replace(/[’′]/g, "'").split(/(?<=[.!?:])\s+|\n/).flatMap((line) =>
  (line.match(/[\p{L}\p{N}][\p{L}\p{N}'+-]*/gu) ?? []).filter((w, i) => /\p{N}|\p{L}.*\p{Lu}/u.test(w) || (i > 0 && /^\p{Lu}\p{L}{2,}/u.test(w)))).map((w) => w.toLowerCase()));

/** One numbered line for the checks. `fixed`: must stay (it can still cover others). `ok`: may these cover it? */
export interface Row { text: string; facts: string; fixed: boolean; ok: (by: number[]) => boolean }

/**
 * Find repeats, then check each one again against only what would stay. Returns row index -> the rows (at most `most`) that cover it.
 * Anything either check leaves out, doubts, or can't point to an earlier staying row for is kept.
 */
export async function findRepeats(purpose: string, find: string, verify: string, rows: Row[], most: number, heading: (i: number) => string): Promise<Map<number, number[]>> {
  const out = new Map<number, number[]>();
  if (rows.filter((r) => !r.fixed).length === 0 || rows.length < 2) return out;
  const list = (tag: (i: number) => string) => rows.map((r, i) => `${heading(i)}${i + 1}. ${tag(i)}${r.text}`).join('\n');
  const ask = <T,>(system: string, user: string, schema: Record<string, unknown>) =>
    callJSON<T>({ purpose, tier: 'MARK', system, user, schema, maxTokens: 32_000, expectedOutputTokens: 1500, effort: 'medium' });
  const first = await ask<{ repeats: { n: number }[] }>(find, list(() => ''), FIND);
  const maybe = new Set((first.repeats ?? []).map((r) => r.n - 1).filter((i) => rows[i] && !rows[i].fixed));
  if (!maybe.size) return out;
  const second = await ask<{ checks: { n: number; missing: string; covered_by: number[] }[] }>(verify, list((i) => (maybe.has(i) ? 'CHECK ' : 'KEEP ')), VERIFY);
  for (const c of second.checks ?? []) {
    const i = c.n - 1;
    const by = [...new Set(c.covered_by ?? [])].map((n) => n - 1);
    if (!maybe.has(i) || c.missing.trim() || !by.length || by.length > most) continue;
    const stays = specifics(rows.slice(0, i).filter((_, j) => !maybe.has(j)).map((r) => r.facts).join('\n'));
    if ([...specifics(rows[i].facts)].some((w) => !stays.has(w))) continue;
    if (by.every((b) => b >= 0 && b < i && !maybe.has(b)) && rows[i].ok(by)) out.set(i, by);
  }
  return out;
}

/** The practice a question gives: exam-style choosing, writing and ordering don't stand in for each other, so the question covering it must be the same kind. */
const sameKind = (q: Item, by: Item) =>
  q.type === 'mcq' || q.type === 'multi' ? by.type === 'mcq' || by.type === 'multi'
    : q.type === 'cloze' ? by.type === 'cloze' || by.type === 'short'
      : q.type === by.type;

/** Questions that always stay: answered, end-of-section and essay-style, data, new scenarios and calculations. */
const mustKeep = (q: Item) => q.seenCount > 0 || (q.pointIndex ?? -1) < 0 || !!q.data || q.transfer || q.type === 'number';

/** Changes when the lecture's sections or their steps change, so a rewritten or moved lesson is checked again. */
export const signature = (secs: LearnSection[]) => sha256(JSON.stringify(secs.map((s) => [s.id, s.points.map((p) => p.text)])));

/** A step you've read or answered a question on: the checks leave it as it is. */
export const started = (s: LearnSection, k: number, items: Map<string, Item>) =>
  k < readToOf(s) || s.itemIds.some((id) => { const q = items.get(id); return q?.pointIndex === k && q.seenCount > 0; });

/** Work out one lecture's repeats. Returns the records to save; nothing is written here. */
export async function lectureRepeats(secs: LearnSection[], items: Map<string, Item>, iloText: (id: string) => string) {
  // start clean: unread steps and unanswered questions hidden by an earlier check are judged again
  const fresh = secs.map((s) => ({ ...s, points: s.points.map((p, k): LearnPoint => (k < readToOf(s) ? p : { ...p, repeatOf: undefined })) }));
  const now = new Map(items);
  for (const s of secs) for (const id of s.itemIds) {
    const q = items.get(id);
    if (q?.status === 'retired' && q.flagReason === REPEAT_REASON) now.set(id, { ...q, status: 'active', flagReason: undefined });
  }

  const steps = fresh.flatMap((s) => s.points.map((p, k) => ({ s, k, p })).filter(({ p }) => !p.repeatOf));
  const touched = (s: LearnSection, k: number) => started(s, k, now);
  const heads = <T extends { s: LearnSection }>(xs: T[]) => (i: number) => (i && xs[i - 1].s === xs[i].s ? '' : `\nSECTION: ${xs[i].s.title}. Learning outcome: ${iloText(xs[i].s.iloId)}\n`);
  const hide = await findRepeats('step repeats', STEPS_FIND, STEPS_VERIFY, steps.map(({ s, k, p }) => ({
    text: `[${p.label ?? ''}] ${p.text}`,
    facts: p.text,
    fixed: touched(s, k),
    ok: (by) => !p.stressed || by.some((b) => steps[b].p.stressed),
  })), 2, heads(steps));
  for (const s of fresh) { // a section never disappears: its first step stays if every one was a repeat
    const mine = steps.map((x, i) => ({ x, i })).filter(({ x }) => x.s === s);
    if (mine.length && mine.every(({ i }) => hide.has(i))) hide.delete(mine[0].i);
  }
  for (const [i, by] of hide) {
    const { s, k, p } = steps[i];
    s.points[k] = { ...p, repeatOf: stepKey(steps[by[0]].s.id, steps[by[0]].k) };
  }

  const qs = fresh.flatMap((s) => liveItems(s, now).map((q) => ({ s, q })).sort((a, b) =>
    ((a.q.pointIndex ?? -1) < 0 ? 999 : a.q.pointIndex!) - ((b.q.pointIndex ?? -1) < 0 ? 999 : b.q.pointIndex!) || Number(a.q.kind === 'link') - Number(b.q.kind === 'link')));
  // one question must cover it alone: bringing together ideas tested separately is practice of its own
  const drop = await findRepeats('question repeats', QUESTIONS_FIND, QUESTIONS_VERIFY, qs.map(({ q }) => ({
    text: `[${q.type}${q.data ? ', with data' : ''}${q.transfer ? ', new scenario' : ''}] ${q.prompt}${q.options.length ? ` OPTIONS: ${q.options.join(' / ')}` : ''}\n   ANSWER: ${q.type === 'order' ? q.steps.join(' > ') : q.answer}${q.rubric.length ? `\n   POINTS: ${q.rubric.map((r) => r.point).join('; ')}` : ''}`,
    facts: [q.type === 'order' ? q.steps.join('. ') : q.answer, ...q.rubric.map((r) => r.point)].join('\n'),
    fixed: mustKeep(q),
    ok: (by) => sameKind(q, qs[by[0]].q),
  })), 1, heads(qs));
  for (const s of fresh) s.points.forEach((p, k) => { // every step you're taught keeps a question of its own
    const mine = qs.map((x, i) => ({ x, i })).filter(({ x }) => x.s === s && x.q.pointIndex === k);
    if (!p.repeatOf && mine.length && mine.every(({ i }) => drop.has(i))) drop.delete(mine[0].i);
  });
  const gone = new Set([...drop.keys()].map((i) => qs[i].q.id));
  const at = Date.now();
  const changed: Item[] = [];
  for (const [id, q] of now) {
    const next: Item = gone.has(id) ? { ...q, status: 'retired', flagReason: REPEAT_REASON } : q;
    if (next.status !== items.get(id)!.status) changed.push({ ...next, editedAt: at });
  }
  return { sections: fresh, items: changed, steps: hide.size, questions: drop.size };
}

/** Check the module's earliest lecture whose lesson is written but not checked yet (null: none left). */
export async function hideRepeats(moduleId: string): Promise<{ lecture: Lecture; steps: number; questions: number } | null> {
  const d = await db();
  const [lectures, sections, itemList, ilos] = await Promise.all([byModule('lectures', moduleId), byModule('sections', moduleId), byModule('items', moduleId), byModule('ilos', moduleId)]);
  const items = new Map(itemList.map((i) => [i.id, i]));
  const texts = new Map(ilos.map((i) => [i.id, i.text]));
  const wait = await waiting('lecture repeats');
  for (const lecture of lectures.filter((l) => l.number > 0 && l.iloIds.length && !wait.has(l.id)).sort((a, b) => a.number - b.number)) {
    const secs = sectionsOf(lecture, sections);
    if (secs.length < lecture.iloIds.length || !secs.some((s) => s.points.length)) continue; // still being written
    if (covered(secs)) continue;
    const sig = await signature(secs);
    if (secs.every((s) => s.repeats?.sig === sig)) continue;
    const r = await lectureRepeats(secs, items, (id) => texts.get(id) ?? '').catch((e) => { if (!(e instanceof RefusedError)) throw e; return null; });
    if (!r) { await noteGap('lecture repeats', lecture.id, `${lecture.id} not checked for repeated steps`); continue; }
    await clearGaps('lecture repeats', [lecture.id]);
    const at = Date.now();
    const tx = d.transaction(['sections', 'items'], 'readwrite');
    // updatedAt is left alone: sync carries the check across by its own date (mergeSection)
    for (const s of r.sections) await tx.objectStore('sections').put({ ...s, repeats: { at, sig } });
    for (const q of r.items) await tx.objectStore('items').put(q);
    await tx.done;
    notifyChange();
    return { lecture, steps: r.steps, questions: r.questions };
  }
  return null;
}
