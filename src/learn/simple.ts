import { db, kvGet, notifyChange } from '../db';
import { callJSON } from '../ai/client';
import type { LearnSection } from '../types';

export interface SimpleTerm { term: string; meaning: string }
export interface SimplePoint { forText: string; line: string; terms: SimpleTerm[] }
export interface SimpleRec { upd: number; points: SimplePoint[] }
export const simpleKey = (sectionId: string) => `simple:${sectionId}`;
export const simpleFor = (section: LearnSection) => kvGet<SimpleRec | undefined>(simpleKey(section.id), undefined);
export const simpleStep = (rec: SimpleRec | undefined, pointText: string) => rec?.points.find((p) => p.forText === pointText);
export const needsSimple = (section: LearnSection, rec?: SimpleRec) => section.points.length > 0 && section.points.some((p) => !simpleStep(rec, p.text));

const schema = { type: 'object', properties: { steps: { type: 'array', items: { type: 'object', properties: { index: { type: 'integer' }, line: { type: 'string' }, terms: { type: 'array', items: { type: 'object', properties: { term: { type: 'string' }, meaning: { type: 'string' } }, required: ['term', 'meaning'], additionalProperties: false } } }, required: ['index', 'line', 'terms'], additionalProperties: false } } }, required: ['steps'], additionalProperties: false };
const system = `You write simple explanations for a second-year Biological Sciences undergraduate. For each numbered step, write line: one sentence, at most 25 words, in UK English, that gives the student the gist before they read the exact wording. Explain it as you would to a friend who does no biology: no technical terms, and say what it is like or why it happens, with an everyday comparison when one truly fits (e.g. primers: "Like 'start here' stickers that tell the copying machine which page to copy."). Never just reword the step: if you can't make it clearly easier than the step itself, use "". The comparison must work the same way as the science, not mislead, and not add scientific facts that aren't in the step. Give 0-3 technical terms copied exactly from that step, each with a plain meaning of at most 20 words. Skip everyday words and never repeat a term given for an earlier step.`;
const countWords = (s: string) => s.trim() ? s.trim().split(/\s+/).length : 0;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const termRe = (term: string, flags: string) => new RegExp(`(?<![\\p{L}\\p{N}_])${esc(term)}(?![\\p{L}\\p{N}_])`, flags + 'u');
const containsWord = (text: string, term: string) => termRe(term, 'i').test(text);

export async function writeSimple(section: LearnSection): Promise<boolean> {
  if (!section.points.length) return false;
  const out = await callJSON<{ steps: { index: number; line: string; terms: SimpleTerm[] }[] }>({
    purpose: 'simple lines', tier: 'BULK', system,
    user: `Section: ${section.title}\n\nSteps:\n${section.points.map((p, i) => `${i + 1}. ${p.label || `Step ${i + 1}`}: ${p.text}`).join('\n')}`,
    schema, maxTokens: 8000, expectedOutputTokens: 700, effort: 'low',
  });
  const valid = new Map<number, SimplePoint>();
  for (const s of out.steps ?? []) {
    if (!Number.isInteger(s.index) || s.index < 1 || s.index > section.points.length) continue;
    const p = section.points[s.index - 1];
    const terms: SimpleTerm[] = [];
    for (const t of (s.terms ?? []).slice(0, 3)) {
      const term = t.term?.trim(), meaning = t.meaning?.trim();
      if (term && meaning && countWords(meaning) <= 20 && containsWord(p.text, term) && !terms.some((x) => x.term.toLowerCase() === term.toLowerCase())) terms.push({ term, meaning });
    }
    valid.set(s.index, { forText: p.text, line: countWords(s.line ?? '') > 35 ? '' : (s.line ?? '').trim(), terms });
  }
  if (!valid.size) return false;
  const points = section.points.map((p, i) => valid.get(i + 1) ?? { forText: p.text, line: '', terms: [] });
  await (await db()).put('kv', { upd: Date.now(), points } satisfies SimpleRec, simpleKey(section.id));
  notifyChange();
  return true;
}

export type TermPart = { text: string } | { term: string };
export function splitTerms(text: string, terms: SimpleTerm[]): TermPart[] {
  const candidates = [...terms].sort((a, b) => b.term.length - a.term.length).map((t) => ({ term: t.term, re: termRe(t.term, 'gi') }));
  const matches: { start: number; end: number; term: string }[] = [];
  for (const c of candidates) { c.re.lastIndex = 0; for (const m of text.matchAll(c.re)) { const start = m.index!; const end = start + m[0].length; if (!matches.some((x) => start < x.end && end > x.start)) { matches.push({ start, end, term: m[0] }); break; } } }
  matches.sort((a, b) => a.start - b.start);
  const out: TermPart[] = []; let at = 0;
  for (const m of matches) { if (m.start > at) out.push({ text: text.slice(at, m.start) }); out.push({ term: m.term }); at = m.end; }
  if (at < text.length || !out.length) out.push({ text: text.slice(at) });
  return out;
}
