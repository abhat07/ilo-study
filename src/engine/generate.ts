/**
 * Question generation with caching and traceability checks.
 *  - Cache key = passage content hash + ILO + difficulty level: the same passage/ILO/level is never paid for twice.
 *  - Every item must quote its passage verbatim; items that cannot be traced are rejected.
 */
import { byModule, db, notifyChange, uid } from '../db';
import type { Chunk, Ilo, Item, ItemType, Lecture, QData } from '../types';
import { AiUnavailableError, callJSON, RefusedError } from '../ai/client';
import { clearGaps, noteGap, waiting } from '../learn/gaps';
import { MODELS } from '../ai/pricing';
import { daysToExam } from '../plan/deadline';
import { examDate } from '../plan/store';
import { styleGuide } from '../papers/store';
import { GEN_SCHEMA, GEN_SYSTEM, styleBlock, genUser, type GenDataOut, type GenItemOut, type GenOut } from '../ai/prompts';
import { parseNumber } from './itemText';
import { locatorLabel, normalise, quoteInPassage } from '../ingest/text';
import { newCard } from './scheduler';
import { estimateMastery } from './mastery';

export function cacheKey(chunk: Chunk, iloId: string, level: number): string {
  return `${chunk.hash.slice(0, 20)}|${iloId}|L${level}`;
}

const TYPES_BY_LEVEL: Record<1 | 2 | 3, ItemType[]> = {
  1: ['cloze', 'multi'],
  2: ['multi', 'short', 'order', 'number'],
  3: ['short', 'multi', 'number'],
};

export function levelFor(mastery: number): 1 | 2 | 3 {
  return mastery < 0.4 ? 1 : mastery < 0.75 ? 2 : 3;
}

/** Spoken filler or asides that should never appear in a question (they come from copying a transcript). */
// Whole words only, and only unambiguous ones: "ER" (endoplasmic reticulum) or "sort of" can be legitimate.
export const SPOKEN = /\b(uh+|um+|erm+|you know|i'll let you|i will let you|as i said|okay so)\b/i;
/** Words that are never the point of a fill-the-gap question. */
export const GENERIC_BLANKS = new Set(('speculate speculating consider considering discuss discussing mention mentioned think thinking say saying said talk talking ' +
  'look looking see seeing know knowing guess imagine suggest suggests important importantly basically actually really ' +
  'thing things stuff way ways different various several process processes example examples okay going get got lot lots ' +
  'probably maybe likely essentially obviously interesting interestingly particular particularly certain certainly').split(' '));

/** True when every word of a fill-the-gap answer is filler ("speculate", "process"), not the concept. */
export function blanksFiller(answer: string): boolean {
  return answer.trim().split(/\s+/).every((w) => GENERIC_BLANKS.has(w.toLowerCase().replace(/[^a-z]/g, '')));
}

/** Options are uneven by length: the longest is noticeably longer than the shortest (over 25% and 8+ characters). */
export function uneven(options: string[]): boolean {
  const len = options.map((o) => o.trim().length);
  const longest = Math.max(...len);
  const shortest = Math.min(...len);
  return longest > shortest * 1.25 && longest - shortest > 8;
}

const isNum = (s: string) => parseNumber(s) !== null && /^[\s\d.,eE×x^()+\-\u2212%]*$/.test(s);

/** Data shown with a question: null if it's fine (or absent), else why it can't be shown. */
export function dataProblem(d: GenDataOut | undefined): string | null {
  if (!d || d.kind === 'none') return null;
  if (d.columns.length < 2 || d.columns.length > 6) return 'data needs 2-6 columns';
  if (d.rows.length < 2 || d.rows.length > 25) return 'data needs 2-25 rows';
  if (d.rows.some((r) => r.length !== d.columns.length)) return 'data rows and columns differ in length';
  if (d.kind !== 'table' && d.rows.some((r) => r.slice(1).some((c) => !isNum(c)))) return 'chart series must be numbers';
  return null;
}

export function toData(d: GenDataOut | undefined): QData | undefined {
  if (!d || d.kind === 'none' || dataProblem(d)) return undefined;
  return { kind: d.kind, title: d.title.trim(), hypothetical: !!d.hypothetical, xLabel: d.x_label.trim(), yLabel: d.y_label.trim(), columns: d.columns, rows: d.rows };
}

/** Words that ask for a drawing (not "drawback"). */
export const DRAWING_WORDS = /\b(diagram|drawing|draw|sketch|flow ?chart)s?\b/i;

/**
 * The questions already written on an ILO, for the question writer, so it doesn't ask the same thing again in
 * new words. shortcut: the 40 newest only, to bound the prompt; the Mac's repeat check catches anything older.
 */
export async function alreadyAsked(moduleId: string, iloId: string): Promise<string> {
  const qs = (await byModule('items', moduleId))
    .filter((i) => i.status === 'active' && i.iloIds.includes(iloId))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 40);
  if (!qs.length) return '';
  return `\n\nQUESTIONS ALREADY ASKED ON THIS ILO. Don't write another question with the same marking points that only rewords one of these. A new question must test a different point, or put a point into a new scenario, dataset, experiment or calculation, or ask it at a different level or in a different format:\n` +
    qs.map((i) => `- [${i.type}, L${i.level}] ${i.prompt}${i.rubric.length ? ` (points: ${i.rubric.map((r) => r.point).join('; ')})` : ''}`).join('\n');
}

/** The type-specific fields of a question (shared by lessons and review questions). */
export function itemFields(g: GenItemOut): Pick<Item, 'options' | 'correctIndex' | 'correctIndices' | 'distractorWhy' | 'steps' | 'rubric' | 'tolerance' | 'data' | 'guide'> {
  const choice = g.type === 'mcq' || g.type === 'multi';
  return {
    options: choice ? g.options : [],
    correctIndex: g.type === 'mcq' ? g.correct_index : 0,
    ...(g.type === 'multi' ? { correctIndices: [...new Set(g.correct_indices ?? [])].sort((a, b) => a - b) } : {}),
    distractorWhy: choice ? g.option_explanations : [],
    steps: g.type === 'order' ? g.steps : [],
    rubric: g.type === 'short' ? g.rubric.filter((r) => !DRAWING_WORDS.test(r.point)) : [],
    ...(g.type === 'short' && g.guide?.trim() && g.rubric.reduce((n, r) => n + r.marks, 0) >= 3 ? { guide: g.guide.trim() } : {}),
    ...(g.type === 'number' ? { tolerance: Math.max(0, Number(g.tolerance) || 0) } : {}),
    ...(toData(g.data) ? { data: toData(g.data) } : {}),
  };
}

/** Validate one generated item. Returns a reason string if rejected. */
export function validateItem(g: GenItemOut, passage: string): string | null {
  if (!g.prompt?.trim()) return 'empty prompt';
  const dp = dataProblem(g.data);
  if (dp) return dp;
  if (SPOKEN.test(g.prompt) || (g.options ?? []).some((o) => SPOKEN.test(o))) return 'spoken filler copied into the question';
  if (!quoteInPassage(g.source_quote ?? '', passage)) return 'source quote not found in passage';
  switch (g.type) {
    case 'mcq':
      if (g.options.length !== 4 || g.options.some((o) => !o.trim())) return 'mcq needs 4 options';
      if (g.correct_index < 0 || g.correct_index > 3) return 'mcq correct_index out of range';
      if (new Set(g.options.map(normalise)).size !== 4) return 'mcq has duplicate options';
      if (uneven(g.options)) return 'mcq options are noticeably uneven in length';
      break;
    case 'multi': {
      const n = g.options.length;
      const right = new Set(g.correct_indices ?? []);
      if (n < 4 || n > 6 || g.options.some((o) => !o.trim())) return 'multi needs 4-6 options';
      if (new Set(g.options.map(normalise)).size !== n) return 'multi has duplicate options';
      if (right.size < 2 || right.size >= n || [...right].some((i) => i < 0 || i >= n)) return 'multi needs 2 or more correct options, not all';
      break;
    }
    case 'number':
      if (!isNum(g.answer.trim())) return 'number answer is not a number';
      if (!g.explanation?.trim()) return 'number has no worked method';
      break;
    case 'cloze':
      if (!g.prompt.includes('____')) return 'cloze has no blank';
      if (!g.answer.trim()) return 'cloze has no answer';
      if (blanksFiller(g.answer)) return 'cloze blanks a filler word, not the concept';
      if (![g.answer, ...(g.accepted_answers ?? [])].some((a) => a.trim() && normalise(passage).includes(normalise(a)))) return 'cloze answer not in passage';
      break;
    case 'short':
      if (!g.rubric.length) return 'short answer has no rubric';
      if (!g.answer.trim()) return 'short answer has no model answer';
      break;
    case 'order':
      if (g.steps.length < 3 || g.steps.length > 7) return 'order needs 3-7 steps';
      if (new Set(g.steps.map(normalise)).size !== g.steps.length) return 'order has duplicate steps';
      break;
    default:
      return 'unknown type';
  }
  return null;
}

function toItem(g: GenItemOut, moduleId: string, ilo: Ilo, chunk: Chunk, level: 1 | 2 | 3, key: string): Item {
  return {
    id: uid('it_'),
    moduleId,
    iloIds: [ilo.id],
    type: g.type,
    level,
    transfer: level === 3 && g.transfer,
    prompt: g.prompt.trim(),
    ...itemFields(g),
    answer: g.answer.trim(),
    acceptedAnswers: g.accepted_answers ?? [],
    explanation: g.explanation,
    elaborationPrompt: g.elaboration_prompt,
    elaborationAnswer: g.elaboration_answer,
    beyondMaterials: g.beyond_materials ?? '',
    source: { chunkId: chunk.id, fileName: chunk.fileName, locator: chunk.locator, quote: g.source_quote, chunkHash: chunk.hash },
    cacheKey: key,
    model: MODELS.BULK,
    createdAt: Date.now(),
    status: 'active',
    card: newCard(),
    seenCount: 0,
  };
}

/** Generate items for one (passage, ILO, level). Uses the cache; returns accepted items. */
export async function generateFor(moduleId: string, ilo: Ilo, chunk: Chunk, level: 1 | 2 | 3): Promise<Item[]> {
  const d = await db();
  const key = cacheKey(chunk, ilo.id, level);
  const log = await d.get('genlog', key);
  if (log) {
    const live = (await d.getAllFromIndex('items', 'byCacheKey', key)).some((i) => i.status !== 'retired');
    if (live || log.accepted === 0) return [];
  }
  const types = TYPES_BY_LEVEL[level];
  const out = await callJSON<GenOut>({
    purpose: `generate L${level}`,
    tier: 'BULK',
    system: GEN_SYSTEM,
    user: genUser(ilo, chunk.text, `${chunk.fileName}, ${locatorLabel(chunk.locator)}`, level, types) + (await alreadyAsked(moduleId, ilo.id)) + styleBlock(await styleGuide(ilo.moduleId)),
    schema: GEN_SCHEMA,
    maxTokens: 10000,
    expectedOutputTokens: 2500,
    effort: 'medium',
  });
  const existing = new Set((await d.getAllFromIndex('items', 'byModule', moduleId)).map((i) => normalise(i.prompt)));
  const accepted: Item[] = [];
  const reasons: string[] = [];
  if (out.supports_ilo) {
    for (const g of out.items) {
      const why = validateItem(g, chunk.text);
      if (why) {
        reasons.push(why);
        continue;
      }
      if (existing.has(normalise(g.prompt))) {
        reasons.push('duplicate prompt');
        continue;
      }
      existing.add(normalise(g.prompt));
      accepted.push(toItem(g, moduleId, ilo, chunk, level, key));
    }
  } else {
    reasons.push('model judged passage does not teach this ILO: ' + out.reason);
  }
  const tx = d.transaction(['items', 'genlog'], 'readwrite');
  for (const it of accepted) await tx.objectStore('items').put(it);
  await tx.objectStore('genlog').put({ cacheKey: key, moduleId, at: Date.now(), accepted: accepted.length, rejected: reasons.length, rejectReasons: reasons });
  await tx.done;
  notifyChange();
  return accepted;
}

interface Target {
  ilo: Ilo;
  chunk: Chunk;
  level: 1 | 2 | 3;
  need: number;
}

/** Pick the next (ILO, passage, level) combinations worth generating, neediest ILO first. */
/** Cache keys of questions that aren't extra review questions (lessons, context, evidence, links, past papers). */
export const NOT_POOL = /^(learn|context|evidence|links|paper|sibling|written)\|/;

export async function pickTargets(moduleId: string, max: number, only?: string[]): Promise<Target[]> {
  const [ilos, chunks, items, attempts, logs, sections, wait] = await Promise.all([
    byModule('ilos', moduleId),
    byModule('chunks', moduleId),
    byModule('items', moduleId),
    byModule('attempts', moduleId),
    byModule('genlog', moduleId),
    byModule('sections', moduleId),
    waiting('review'),
  ]);
  // fair share: extras per ILO up to one per idea its lesson teaches (at least 3), double for a core concept,
  // so lectures you did first don't keep collecting questions while later ones get none
  const ideas = new Map<string, number>();
  for (const s of sections) ideas.set(s.iloId, (ideas.get(s.iloId) ?? 0) + s.points.length);
  const extras = new Map<string, number>();
  for (const i of items) if (i.status !== 'retired' && !i.lectureId && !NOT_POOL.test(i.cacheKey)) extras.set(i.iloIds[0], (extras.get(i.iloIds[0]) ?? 0) + 1);
  const liveKeys = new Set(items.filter((i) => i.status !== 'retired').map((i) => i.cacheKey));
  const done = new Set(logs.filter((l) => l.accepted === 0 || liveKeys.has(l.cacheKey)).map((l) => l.cacheKey));
  const itemMap = new Map(items.map((i) => [i.id, i]));
  const targets: Target[] = [];
  for (const ilo of ilos) {
    if (only && !only.includes(ilo.id)) continue;
    const core = items.some((i) => i.core && i.iloIds[0] === ilo.id);
    if ((extras.get(ilo.id) ?? 0) >= Math.max(3, ideas.get(ilo.id) ?? 0) * (core ? 2 : 1)) continue;
    const m = estimateMastery(attempts.filter((a) => a.iloIds.includes(ilo.id)), itemMap);
    // a core concept's extras go one level deeper (explain, apply, link)
    const level = core ? (Math.min(3, levelFor(m.value) + 1) as 1 | 2 | 3) : levelFor(m.value);
    const unseen = items.filter((i) => i.status === 'active' && i.seenCount === 0 && i.iloIds.includes(ilo.id) && i.level === level).length;
    if (unseen >= 3) continue;
    const cands = chunks
      .filter((c) => c.status === 'active' && c.iloIds.includes(ilo.id) && c.text.length >= 80)
      .filter((c) => !done.has(cacheKey(c, ilo.id, level)) && !wait.has(cacheKey(c, ilo.id, level)))
      .sort((x, y) => y.text.length - x.text.length);
    if (!cands.length) continue;
    // need: low mastery and few unseen items => generate first
    targets.push({ ilo, chunk: cands[0], level, need: (1 - m.value) * 2 + (3 - unseen) });
  }
  return targets.sort((a, b) => b.need - a.need).slice(0, max);
}

/** A lecture with fewer unseen questions than this gets a few more. */
const LECTURE_LOW = 2;

/** Lectures whose questions (its own, or any on its ILOs) you've nearly all seen, earliest first. */
export async function lowLectures(moduleId: string): Promise<Lecture[]> {
  const [lectures, items] = await Promise.all([byModule('lectures', moduleId), byModule('items', moduleId)]);
  const unseen = items.filter((i) => i.status === 'active' && !i.paper && i.seenCount === 0);
  return lectures.filter((l) => l.iloIds.length && unseen.filter((i) => i.lectureId === l.id || i.iloIds.some((id) => l.iloIds.includes(id))).length < LECTURE_LOW)
    .sort((a, b) => a.number - b.number);
}

const running = new Map<string, Promise<number>>();

/**
 * Keep a pool of unseen questions ready so sessions start instantly. Safe to call often:
 * only one top-up per module runs at a time. Stops quietly when AI is unavailable. `only`: just these ILOs.
 */
export function topUpPool(moduleId: string, maxCalls = 4, only?: string[]): Promise<number> {
  const cur = running.get(moduleId);
  if (cur) return cur;
  const p = (async () => {
    let made = 0;
    try {
      if (daysToExam(await examDate(moduleId)) < 0) return 0; // the exam is over: never pay for more
      const targets = await pickTargets(moduleId, maxCalls, only);
      // run two at a time to keep it quick without bursting the rate limit
      for (let i = 0; i < targets.length; i += 2) {
        const res = await Promise.allSettled(targets.slice(i, i + 2).map((t) => generateFor(moduleId, t.ilo, t.chunk, t.level)));
        for (const [k, r] of res.entries()) {
          const t = targets[i + k], key = cacheKey(t.chunk, t.ilo.id, t.level);
          if (r.status === 'fulfilled') { made += r.value.length; await clearGaps('review', [key]); }
          else if (r.reason instanceof AiUnavailableError) return made;
          else if (r.reason instanceof RefusedError) await noteGap('review', key, `No review questions on ${t.ilo.id} from "${t.chunk.fileName}"`);
          else console.warn(r.reason);
        }
      }
    } finally {
      running.delete(moduleId);
    }
    return made;
  })();
  running.set(moduleId, p);
  return p;
}

export function isGenerating(moduleId: string): boolean {
  return running.has(moduleId);
}

/**
 * Questions written before the quality rules that blank a filler word or copy spoken filler are retired
 * (your answers to them are kept). Cheap and idempotent; run on start.
 */
export async function retireBadQuestions(): Promise<number> {
  const d = await db();
  let n = 0;
  for (const it of await d.getAll('items')) {
    if (it.status !== 'active') continue;
    const fillerBlank = it.type === 'cloze' && blanksFiller(it.answer);
    // unseen mixed-review multiple choice with options of noticeably uneven length (lesson questions stay put)
    const giveaway = it.type === 'mcq' && !it.sectionId && it.seenCount === 0 && uneven(it.options);
    if (fillerBlank || SPOKEN.test(it.prompt) || giveaway) {
      await d.put('items', { ...it, status: 'retired', flagReason: 'Badly written (tested wording, not content)', editedAt: Date.now() });
      n++;
    }
  }
  return n;
}
