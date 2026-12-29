/** Anki cards: types and the rules that need no Anki, network or files (tested in tests/ankiHelper.test.ts). */
import type { Item } from '../../src/types';
import type { Snapshot } from '../../src/sync/merge';
import { pointCards, pointOf } from '../../src/learn/points';

export interface Card {
  id: string; moduleId: string; lectureIds: string[]; iloIds: string[];
  front: string; answer: string; points: string[]; why?: string; more?: string;
  diagramItemId?: string; source: { file: string; locator: string; quote: string };
  questionIds: string[]; seedQuestionIds: string[]; oldCardIds: (string | number)[];
  kind: 'mechanism' | 'apply' | 'fact' | 'evidence' | 'link';
}
/** FSRS memory carried over from ILO; lastReview in epoch seconds */
export interface Memory { stability: number; difficulty: number; lastReview: number; reps: number; lapses: number }
export type Fields = Record<string, string>;
export interface Entry {
  id: string;
  /** confirmed = seen in Anki and its memory matched. Only a confirmed card that is later missing was deleted by the student. */
  state: 'written' | 'pending' | 'confirmed' | 'deleted' | 'replaced';
  at: number;
  card: Card;
  /** send even though its lecture isn't finished (the starting set) */
  force?: boolean;
  noteId?: number; cardId?: number; sentAt?: number;
  seed?: Memory | null;
  /** what Anki was last given, to notice the student's own edits */
  fields?: Fields;
  edited?: boolean;
  improvedAt?: number;
  history?: { at: number; card: Card; fields: Fields; why: string }[];
  replaces?: string;
}
export interface Ledger {
  v: 1;
  entries: Entry[];
  finishedAt: Record<string, number>;
  improvementDays: Record<string, number>;
  /** outcomes given an extra application card after repeated misses in ILO */
  extraFor: string[];
  reasons: string[];
  old?: { cards: number[]; notes: number[] };
  statusAt?: number;
}
export const emptyLedger = (): Ledger => ({ v: 1, entries: [], finishedAt: {}, improvementDays: {}, extraFor: [], reasons: [] });

export interface Api {
  /** the classic AnkiConnect calls */
  invoke<T = unknown>(action: string, params?: Record<string, unknown>): Promise<T>;
  /** the newer /api/v1 calls (exact FSRS memory, presets, flags) */
  rpc<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T>;
}
export interface Ctx {
  snapshot: Snapshot;
  ledger: Ledger;
  api: Api;
  callClaude: (call: import('../../src/ai/client').JsonCall) => Promise<unknown>;
  log: (m: string) => void;
  now: number;
  save: () => void;
}

export const DECKS: Record<string, string> = { LIFE50016: 'Year 2 exams::AMB', LIFE50011: 'Year 2 exams::Genetics' };
const SHORT: Record<string, string> = { LIFE50016: 'AMB', LIFE50011: 'Genetics' };
export const lectureNumber = (id: string) => Number(/-L(\d+)$/.exec(id)?.[1] ?? NaN);
export const localDay = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Escape everything, then allow back only simple formatting: lecture text and model output can't put scripts in a card. */
export const html = (s = '') => s
  .replace(/&(?!(?:lt|gt|amp|quot|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/&lt;(\/?(?:b|i|sub|sup)|br)\s*\/?&gt;/gi, (_, t) => `<${t.toLowerCase()}>`);
/** The writers' markdown bold and typed arrows, as the card shows them. */
export const tidy = (s = '') => s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\s*->\s*/g, ' → ').trim();
export const tidyCard = (c: Card): Card => ({
  ...c, front: tidy(c.front), answer: tidy(c.answer), points: c.points.map(tidy),
  ...(c.why ? { why: tidy(c.why) } : {}), ...(c.more ? { more: tidy(c.more) } : {}),
});
export const svgName = (c: Card) => `${c.id}.svg`;
const where = (l: string) => l.replace(/^s(\d+)$/, 'slide $1').replace(/^x(\d+)$/, 'part $1');

export function fieldsOf(c: Card, hasDiagram: boolean): Fields {
  const lectures = c.lectureIds.map((id) => `${SHORT[id.replace(/-L\d+$/, '')] ?? ''} · Lecture ${lectureNumber(id)}`).join(' + ');
  return {
    ID: c.id, Front: html(c.front), Answer: html(c.answer),
    Points: `<ol>${c.points.map((p) => `<li>${html(p)}</li>`).join('')}</ol>`,
    Why: html(c.why), More: html(c.more), Image: hasDiagram ? `<img src="${svgName(c)}" alt="Diagram">` : '',
    Source: html(`${c.source.file}, ${where(c.source.locator)}`), Meta: html(lectures), Spare1: '', Spare2: '',
  };
}

/**
 * Where a card starts: the memory of the ILO review group of each answered question that tests its main answer;
 * the weakest when there are several. None answered: null, a new card.
 */
export function seedFor(card: Card, items: Item[], now: number): Memory | null {
  const byId = new Map(items.map((i) => [i.id, i]));
  const groups = pointCards(items);
  const recall = (m: Memory) => (1 + (0.9 ** (-1 / 0.1542) - 1) * Math.max(0, now / 1000 - m.lastReview) / 86400 / m.stability) ** -0.1542;
  const found = card.seedQuestionIds.flatMap((id) => {
    const item = byId.get(id);
    const k = item && item.seenCount > 0 ? groups.get(pointOf(item)) : undefined;
    if (!k?.last_review || !(k.stability > 0)) return [];
    return [{ stability: k.stability, difficulty: k.difficulty, lastReview: Math.floor(new Date(k.last_review).getTime() / 1000), reps: Math.max(1, k.reps), lapses: k.lapses }];
  });
  return found.sort((a, b) => recall(a) - recall(b))[0] ?? null;
}

/** A link card waits for the day after the last of its lectures was finished. */
export const linkReady = (c: Card, finishedAt: Record<string, number>, now: number) =>
  c.lectureIds.every((id) => finishedAt[id] !== undefined && localDay(finishedAt[id]) < localDay(now));

const words = (s: string) => s.replace(/<[^>]+>/g, '').trim().split(/\s+/).filter(Boolean).length;
const flat = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
const OPTIONS = /which\s+(?:one\s+)?of\s+the\s+(?:following|options)|first\s+and\s+third|second\s+and\s+fourth|\boption\s+[a-d]\b/i;

/** What's wrong with one card ([] = nothing). passages: the lecture's text, to check the quote is real. */
export function cardProblems(c: Card, lectureId: string, validIds: Set<string>, passages: string[] = []): string[] {
  const bad: string[] = [];
  if (!/^ilo-[A-Za-z0-9_-]+$/.test(c.id ?? '') || !c.id.startsWith(`ilo-${lectureId}-`)) bad.push('the id must start with its lecture');
  if (!DECKS[c.moduleId]) bad.push('unknown module');
  if (!c.front?.trim() || words(c.front) < 5 || words(c.front) > 45) bad.push('front must be 5 to 45 words');
  if (!c.answer?.trim() || words(c.answer) > 25) bad.push('answer must be at most 25 words');
  if (!Array.isArray(c.points) || c.points.length < 1 || c.points.length > 3 || c.points.some((p) => !p?.trim())) bad.push('needs 1 to 3 points');
  if (OPTIONS.test([c.front, c.answer, ...(c.points ?? [])].join(' '))) bad.push('multiple-choice wording');
  if (c.kind === 'mechanism' && !c.why?.trim()) bad.push('a mechanism needs its why line');
  if (!c.iloIds?.length) bad.push('no learning outcome');
  for (const id of [...(c.iloIds ?? []), ...(c.questionIds ?? []), ...(c.seedQuestionIds ?? [])]) if (!validIds.has(id)) bad.push(`unknown id ${id}`);
  if (!c.lectureIds?.includes(lectureId)) bad.push('not assigned to its lecture');
  if (c.kind === 'link' ? (c.lectureIds?.length ?? 0) < 2 : c.lectureIds?.length !== 1) bad.push('only link cards join lectures');
  if (!c.source?.quote?.trim()) bad.push('no source quote');
  else if (passages.length && !passages.some((p) => flat(p).includes(flat(c.source.quote)))) bad.push('the quote is not in the lecture');
  return bad;
}
/** What's wrong with a lecture's whole set. */
export function setProblems(cards: Card[], outcomes: string[], min = 14, max = 18): string[] {
  const bad: string[] = [];
  const own = cards.filter((c) => c.kind !== 'link');
  if (own.length < min || own.length > max) bad.push(`needs ${min} to ${max} cards, has ${own.length}`);
  const covered = new Set(cards.flatMap((c) => c.iloIds));
  for (const o of outcomes) if (!covered.has(o)) bad.push(`no card for outcome ${o}`);
  const seen = new Set<string>();
  for (const c of cards) { if (seen.has(flat(c.front))) bad.push(`${c.id}: same question as another card`); seen.add(flat(c.front)); }
  return bad;
}
