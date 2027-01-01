/**
 * Merging repeated teaching. repeats.ts hides a step only when earlier ones teach all of it, so a step that repeats
 * three facts to add a fourth stays. Here the write-ahead computer (subscription) gathers a lecture's unread steps on one
 * idea into the first of them, and hides the others. Nothing may be lost: a merge is used only if a second, separate
 * check, working from a list of facts made from the original steps alone, quotes where the merged step states each one unchanged,
 * the quotes are really there, and every number, name and abbreviation is still there. A merge that fails is rewritten once, then dropped.
 * Steps keep their positions (progress and questions are stored by position) and their original wording (`merged.was`).
 */
import { byModule, db, notifyChange } from '../db';
import { callJSON, RefusedError, StuckError } from '../ai/client';
import { clearGaps, noteGap } from './gaps';
import { tokens } from '../ingest/lexical';
import { normalise } from '../ingest/text';
import { sectionsOf } from './lectures';
import { stepKey } from './points';
import { covered, FOLD, isFolded, liveItems, readToOf } from './progress';
import { obj, signature, specifics, started } from './repeats';
import { writeSimple } from './simple';
import type { Item, LearnPoint, LearnSection, Lecture } from '../types';

/** Longest merged step, in words (a step on its own is at most 50): it must still fit one screen. */
export const MAX_WORDS = 90;

const str = { type: 'string' }, int = { type: 'integer' };
const list = (properties: Record<string, unknown>) => ({ type: 'array', items: obj(properties) });
const MERGE = obj({ merges: list({ steps: { type: 'array', items: int }, label: str, text: str }) });
const FACTS = obj({ facts: list({ step: int, fact: str }) });
const PICK = obj({ questions: { type: 'array', items: int } });
const CHECK = obj({ checks: list({ merge: int, facts: list({ id: int, where: str, changed: str }), wrong: str }) });

export const MERGE_SYSTEM = `You edit a university biology lesson that is taught in numbered steps. Its sections were written separately, so the same idea is explained again in several steps, often adding only one new fact each time. Gather each idea into ONE step, so the student meets it once, complete, without losing a single fact.
- Find every set of steps that teach the same idea (the same mechanism, structure, element, enzyme or comparison), in any section, and merge each set into one step. steps: their numbers. Neighbouring or distant steps both count. Two steps that would repeat a sentence's worth of content belong together.
- Only merge steps that overlap. Steps on different ideas stay separate, even on the same topic: never build a list of loosely related facts.
- text: the merged step, at most ${MAX_WORDS} words (aim for 40-70). Build it from the original sentences in their own words: cut only what is said twice, join what belongs together, and make clear what "it" or "this" refers to. Never shorten, compress or paraphrase to fit, and keep who or what does each thing ("Proofreading takes the error rate from X to Y" must still say proofreading does it). State each fact once, general idea first, then details and named examples. Keep EVERY fact in the original steps: every number, name, abbreviation (spelled exactly as given), mechanism, reason, consequence, example, condition, exception and comparison. Add nothing that isn't in them. Keep each reason, condition and qualifier attached to the same thing as in the original (what "because", "especially if" or "only" refers to). If a set's distinct facts need more words than that, don't squeeze them: merge fewer steps, or make two merges with a clear difference between them (e.g. bacteria, then eukaryotes).
- label: 1-4 words naming the idea.
- Steps marked READ have already been studied. Never put them in a merge.
- Each step goes in at most one merge. Leave out steps that overlap with nothing. Use UK spelling.`;

export const FACTS_SYSTEM = `List every separate fact stated in these numbered steps of a university biology lesson, so that a rewrite of them can be checked for anything lost. Go step by step, sentence by sentence. One fact per entry, complete on its own: say who or what does it, to what, and keep its number, name, direction, reason, consequence, example, condition, exception, comparison or qualifier ("most", "only", "can", "about"). "Proofreading takes the error rate from 1 in 100,000 to 1 in 10 million" is one fact, and it is about proofreading. A sentence giving a cause and its effect is a fact as a whole, as well as its parts. Leave nothing out, and add nothing. step: the step's number.`;

export const CHECK_SYSTEM = `Steps of a university lesson have been merged, and the originals are about to be removed. Protect the student: find anything that would be lost. For each merge you get the MERGED text, the ORIGINAL steps and a numbered list of the facts in them. For EVERY fact, by its id: where: the exact words, copied character for character as one unbroken span, from the MERGED text (or, only if it isn't there, from a step marked READ) that state it; "" if it isn't stated. The span must state the fact, not just mention its subject. changed: read the span as a student who has never seen the original, then compare. How what it says differs from the fact: someone or something else (or nothing named) does it, or it is weaker, vaguer, or its number, direction, reason, condition or qualifier differs; a reader who sees only the merged text must be able to tell all of it, from the span and the sentences around it. "" only if nothing is lost; rewording alone is not a change. Do not be generous: if unsure, say what is unclear. Words the merged text no longer contains are listed to help you; most are harmless rewording. wrong: anything the merged text says that the original steps do not say or that contradicts them, or a reason, condition or qualifier now attached to the wrong thing. Use "" when nothing is wrong: no comments.`;

export const PICK_SYSTEM = `A university biology lesson has been shortened, so it can only ask some of these questions; the others wait for later review. Put ALL of them in order, the ones the student most needs before the exam first. The exam is 20 multiple-choice questions and 2 essays with weighted subparts, so it rewards explaining a mechanism step by step, comparing two processes, predicting what a mutation or condition does, and knowing the key names, numbers and roles.
- First: questions on the central mechanisms, comparisons and definitions that the learning outcomes ask for, one good question for each. Cover every learning outcome's main ideas before going deeper into any one.
- Then: other specific facts an exam could ask for, each asked once.
- Last: near-duplicates of a question already placed (the same knowledge, even in another section or format; place the more demanding one early), questions that give their answer away, and trivia such as notation or examples the outcomes don't need.
- Judge the science, not the format: a sharp multiple-choice question can beat a vague written one. Keep a mix of quick and written questions near the top.
questions: every question's number, once each, best first.`;

export interface Merge { steps: number[]; label: string; text: string }
interface Fact { step: number; fact: string }
type Check = { merge: number; facts: { id: number; where: string; changed: string }[]; wrong: string };

const dashes = (s: string) => s.replace(/[‐-―]/g, '-');
/** Every word, and the parts of hyphenated ones (XPF–ERCC1 and XPF-ERCC1 are the same name). */
const words = (s: string) => new Set((dashes(s).replace(/[’′]/g, "'").match(/[\p{L}\p{N}][\p{L}\p{N}'+-]*/gu) ?? []).flatMap((w) => [w, ...w.split('-')]).map((w) => w.toLowerCase()));
const plain = (s: string) => normalise(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** What a merge would lose or get wrong, as far as the check and the device can tell ([]: safe). `facts`: every step's, numbered from 1. */
function problems(m: Merge, texts: string[], read: string, facts: Fact[], check: Check | undefined): string[] {
  if (!check) return ['it was not checked'];
  const out: string[] = [];
  const there = ` ${plain(m.text)} `, before = ` ${plain(read)} `, has = words(`${m.text}\n${read}`);
  for (const n of m.steps) {
    const mine = facts.map((f, i) => ({ ...f, id: i + 1 })).filter((f) => f.step === n);
    if (!mine.length) out.push(`step ${n} was not checked`);
    for (const f of mine) {
      const c = check.facts.find((x) => x.id === f.id), w = plain(c?.where ?? '');
      if (!w || !(there.includes(` ${w} `) || before.includes(` ${w} `))) out.push(`missing from step ${n}: ${f.fact}`);
      else if (c!.changed.trim()) out.push(`changed from step ${n}: ${f.fact} (${c!.changed.trim()})`);
    }
    for (const w of specifics(dashes(texts[n - 1]))) if (!has.has(w)) out.push(`missing from step ${n}: the exact term "${w}"`);
  }
  if (check.wrong.trim()) out.push(`not in the original steps: ${check.wrong.trim()}`);
  if (m.text.split(/\s+/).length > MAX_WORDS) out.push(`longer than ${MAX_WORDS} words`);
  return out;
}

const ask = <T,>(system: string, user: string, schema: Record<string, unknown>, effort: 'medium' | 'high' = 'medium') =>
  callJSON<T>({ purpose: 'step merges', tier: 'MARK', system, user, schema, maxTokens: 32_000, expectedOutputTokens: 4000, effort });

/** The facts in the steps to be merged, listed from the originals alone, so the list can't be bent to fit a merge. */
export const listFacts = async (ms: Merge[], texts: string[]) =>
  (await ask<{ facts: Fact[] }>(FACTS_SYSTEM, [...new Set(ms.flatMap((m) => m.steps))].sort((a, b) => a - b).map((n) => `${n}. ${texts[n - 1]}`).join('\n'), FACTS)).facts ?? [];

/** Look every fact up in the merged steps. */
export async function checkMerges(ms: Merge[], texts: string[], read: string, facts: Fact[]) {
  const r = await ask<{ checks: Check[] }>(CHECK_SYSTEM, `${read ? `READ steps:\n${read}\n\n` : ''}${ms.map((m, i) => {
    const kept = new Set(tokens(m.text));
    const lost = [...new Set(m.steps.flatMap((n) => tokens(texts[n - 1])))].filter((t) => !kept.has(t));
    return `MERGE ${i + 1}\nMERGED: ${m.text}\nORIGINAL STEPS:\n${m.steps.map((n) => `${n}. ${texts[n - 1]}`).join('\n')}\nFACTS:\n${facts.map((f, k) => (m.steps.includes(f.step) ? `id ${k + 1} (step ${f.step}): ${f.fact}\n` : '')).join('')}Words no longer there: ${lost.join(', ') || 'none'}`;
  }).join('\n\n')}`, CHECK, 'high');
  return ms.map((m, i) => ({ m, bad: problems(m, texts, read, facts, (r.checks ?? []).find((c) => c.merge === i + 1)) }));
}

/** Work out one lecture's merges. Returns the sections to save; nothing is written here. */
export async function lectureFolds(secs: LearnSection[], items: Map<string, Item>, iloText: (id: string) => string) {
  const sections = secs.map((s) => ({ ...s, points: [...s.points] }));
  const rows = sections.flatMap((s) => s.points.map((p, k) => ({ s, k, p, read: started(s, k, items) })).filter(({ p }) => !p.repeatOf));
  const none = { sections, steps: 0, merges: 0, dropped: [] as string[] };
  if (rows.filter((r) => !r.read).length < 2) return none;
  const texts = rows.map((r) => r.p.text), read = rows.filter((r) => r.read).map((r) => r.p.text).join('\n');
  const lesson = rows.map(({ s, p, read: done }, i) =>
    `${i && rows[i - 1].s === s ? '' : `\nSECTION: ${s.title}. Learning outcome: ${iloText(s.iloId)}\n`}${i + 1}. ${done ? 'READ ' : ''}[${p.label ?? ''}] ${p.text}`).join('\n');

  /** Merges that make sense as they stand: two or more unread steps, each used once. */
  const usable = (ms: Merge[], used = new Set<number>()) => ms.map((m) => ({ ...m, text: m.text.trim(), steps: [...new Set(m.steps)].sort((a, b) => a - b) })).filter((m) => {
    if (m.steps.length < 2 || !m.text || m.steps.some((n) => !rows[n - 1] || rows[n - 1].read || used.has(n))) return false;
    m.steps.forEach((n) => used.add(n));
    return true;
  });
  const originals = (m: Merge) => m.steps.map((n) => `${n}. ${texts[n - 1]}`).join('\n');

  const first = usable((await ask<{ merges: Merge[] }>(MERGE_SYSTEM, lesson, MERGE)).merges ?? []);
  if (!first.length) return none;
  const facts = await listFacts(first, texts);
  let checked = await checkMerges(first, texts, read, facts);
  const failed = checked.filter((c) => c.bad.length);
  if (failed.length) { // one rewrite, told exactly what was lost; same steps, or fewer
    const redo = usable((await ask<{ merges: Merge[] }>(MERGE_SYSTEM, `These merges lost or changed something. Write each again with every problem fixed. If a merge can't hold everything, split it into two merges or leave out the step that doesn't fit. Use only the steps listed.\n\n${failed.map(({ m, bad }) =>
      `STEPS:\n${originals(m)}\nYOUR MERGED TEXT [${m.label}]: ${m.text}\nPROBLEMS:\n- ${bad.join('\n- ')}`).join('\n\n')}`, MERGE)).merges ?? [],
    new Set(checked.filter((c) => !c.bad.length).flatMap((c) => c.m.steps)));
    checked = [...checked.filter((c) => !c.bad.length), ...(redo.length ? await checkMerges(redo, texts, read, facts) : [])];
  }

  let steps = 0, merges = 0;
  for (const { m } of checked.filter((c) => !c.bad.length)) {
    const [home, ...rest] = m.steps.map((n) => rows[n - 1]);
    // a section never disappears: it keeps at least one step
    const shown = (s: LearnSection) => s.points.filter((p) => !p.repeatOf).length;
    if (rest.some(({ s }) => shown(s) - rest.filter((r) => r.s === s).length < 1)) continue;
    const parts = rest.map((r) => r.p);
    home.s.points[home.k] = {
      ...home.p, text: m.text, label: m.label.trim() || home.p.label, stressed: home.p.stressed || parts.some((p) => p.stressed) || undefined,
      merged: {
        was: home.p.merged?.was ?? home.p.text,
        from: [...(home.p.merged?.from ?? []), ...rest.map((r) => stepKey(r.s.id, r.k))],
        sources: [...(home.p.merged?.sources ?? []), ...parts.flatMap((p) => [{ chunkId: p.chunkId, quote: p.quote }, ...(p.merged?.sources ?? [])])],
      },
    };
    for (const r of rest) r.s.points[r.k] = { ...r.p, repeatOf: FOLD + stepKey(home.s.id, home.k) };
    steps += rest.length;
    merges++;
  }
  return { sections, steps, merges, dropped: checked.filter((c) => c.bad.length).flatMap((c) => c.bad) };
}

/** A step hidden by a merge comes back if the step it went into no longer teaches it (e.g. you read that one's old wording on another device). */
export function settleFolds(sections: LearnSection[]): LearnSection[] {
  const at = new Map(sections.flatMap((s) => s.points.map((p, k) => [stepKey(s.id, k), p] as const)));
  const lost = (p: LearnPoint, key: string) => isFolded(p) && !at.get(p.repeatOf!.slice(FOLD.length))?.merged?.from.includes(key);
  return sections.map((s) => (s.points.some((p, k) => lost(p, stepKey(s.id, k)))
    ? { ...s, points: s.points.map((p, k) => { if (!lost(p, stepKey(s.id, k))) return p; const { repeatOf: _, ...rest } = p; return rest; }) } : s));
}

/**
 * Merge the repeats of the next lecture not merged yet: the last one you've started, then the ones after it, then earlier ones (null: none left).
 * `tried`: lectures the model declined or didn't answer for this run; they are left as they were for the next one.
 */
export async function foldNext(moduleId: string, tried = new Set<string>()): Promise<{ lecture: Lecture; steps: number; merges: number } | null> {
  const d = await db();
  const [lectures, stored, itemList, ilos] = await Promise.all([byModule('lectures', moduleId), byModule('sections', moduleId), byModule('items', moduleId), byModule('ilos', moduleId)]);
  const items = new Map(itemList.map((i) => [i.id, i]));
  const texts = new Map(ilos.map((i) => [i.id, i.text]));
  const all = lectures.filter((l) => l.number > 0 && l.iloIds.length).map((l) => ({ l, secs: sectionsOf(l, stored) })).sort((a, b) => a.l.number - b.l.number);
  const now = Math.max(0, ...all.filter(({ secs }) => secs.some((s) => readToOf(s) > 0)).map(({ l }) => l.number));
  for (const { l: lecture, secs } of [...all.filter(({ l }) => l.number >= now), ...all.filter(({ l }) => l.number < now)]) {
    if (tried.has(lecture.id) || secs.length < lecture.iloIds.length || secs.every((s) => s.repeats?.folded)) continue;
    const sig = await signature(secs);
    if (!secs.every((s) => s.repeats?.sig === sig)) continue; // the repeat check comes first
    if (secs.flatMap((s) => s.points.filter((p, k) => !p.repeatOf && !started(s, k, items))).length < 2) continue; // nothing left to read
    tried.add(lecture.id);
    const r = await lectureFolds(secs, items, (id) => texts.get(id) ?? '');
    const repeats = { at: Date.now(), sig: await signature(r.sections), folded: true as const };
    const tx = d.transaction('sections', 'readwrite');
    // updatedAt is left alone, as in hideRepeats
    for (const s of r.sections) await tx.store.put({ ...s, repeats });
    await tx.done;
    notifyChange();
    // merged steps need their "Simpler" line again (it is matched by the step's text)
    for (const [i, s] of r.sections.entries()) if (s.points.some((p, k) => p.text !== secs[i].points[k].text)) await simplerLine(s);
    return { lecture, steps: r.steps, merges: r.merges };
  }
  return null;
}

/** Write a section's "Simpler" lines. Nothing else would notice they are missing, so a failure is listed and the writer asks again. */
export async function simplerLine(s: LearnSection): Promise<boolean> {
  const ok = await writeSimple(s).catch((e) => { if (!(e instanceof RefusedError || e instanceof StuckError)) throw e; return false; });
  await (ok ? clearGaps('simple', [s.id]) : noteGap('simple', s.id, `No "Simpler" lines for "${s.title}"`));
  return ok;
}

/** Put one merged lecture's questions in order of exam value. Returns the sections to save (null: no usable order); nothing is written here. */
export async function rankQuestions(secs: LearnSection[], items: Map<string, Item>, iloText: (id: string) => string): Promise<LearnSection[] | null> {
  const qs = secs.flatMap((s) => liveItems(s, items).map((i) => ({ s, i })));
  if (!qs.length) return secs.map((s) => ({ ...s, repeats: { ...s.repeats!, ask: [] } }));
  const r = await ask<{ questions: number[] }>(PICK_SYSTEM, qs.map(({ s, i }, n) => {
    const p = s.points[i.pointIndex ?? -1];
    return `${n && qs[n - 1].s === s ? '' : `\nSECTION: ${s.title}. Learning outcome: ${iloText(s.iloId)}\n`}${n + 1}. (${i.type}, ${p ? p.label ?? 'one step' : 'whole section'}) ${i.prompt} => ${i.answer || i.options[i.correctIndex] || i.rubric.join('; ')}`;
  }).join('\n'), PICK);
  const order = [...new Set(r.questions ?? [])].filter((n) => qs[n - 1]);
  if (order.length < qs.length / 2) return null;
  return secs.map((s) => ({ ...s, repeats: { ...s.repeats!, ask: order.filter((n) => qs[n - 1].s === s).map((n) => qs[n - 1].i.id) } }));
}

/** Choose which questions the next merged lecture keeps, if any hasn't had it done (null: none left). `tried`: as in foldNext. */
export async function pickNext(moduleId: string, tried = new Set<string>()): Promise<Lecture | null> {
  const d = await db();
  const [lectures, stored, itemList, ilos] = await Promise.all([byModule('lectures', moduleId), byModule('sections', moduleId), byModule('items', moduleId), byModule('ilos', moduleId)]);
  const texts = new Map(ilos.map((i) => [i.id, i.text]));
  for (const lecture of [...lectures].sort((a, b) => a.number - b.number)) {
    const secs = sectionsOf(lecture, stored);
    if (tried.has(lecture.id) || covered(secs) || !secs.every((s) => s.repeats?.folded) || !secs.some((s) => !s.repeats!.ask && s.points.some(isFolded))) continue;
    tried.add(lecture.id);
    const ranked = await rankQuestions(secs, new Map(itemList.map((i) => [i.id, i])), (id) => texts.get(id) ?? '');
    if (!ranked) continue;
    const at = Date.now(), tx = d.transaction('sections', 'readwrite');
    for (const s of ranked) await tx.store.put({ ...s, repeats: { ...s.repeats!, at } });
    await tx.done;
    notifyChange();
    return lecture;
  }
  return null;
}
