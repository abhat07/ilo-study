import { homeOf } from './points';
import { tokens } from '../ingest/lexical';
import type { Item, LearnSection, Visual } from '../types';

const DRAWING_FIT = 0.3; // A wrong picture is worse than none; checked against the real lessons.

/** Match existing model drawings to the lesson steps they best illustrate. */
export function stepDrawings(section: LearnSection, items: Iterable<Item>): Map<number, Item> {
  const steps = section.points.flatMap((p, index) => p.repeatOf ? [] : [{ index, words: new Set(tokens(`${p.label ?? ''} ${p.text}`)) }]);
  const counts = new Map<string, number>();
  for (const step of steps) for (const word of step.words) counts.set(word, (counts.get(word) ?? 0) + 1);
  const weights = new Map([...counts].map(([word, count]) => [word, Math.log(1 + steps.length / count)]));
  const best = new Map<number, { item: Item; score: number }>();
  for (const item of items) {
    if (item.status !== 'active' || !item.diagram?.svg || homeOf(item) !== section.id) continue;
    const words = new Set(tokens(item.diagram.svg.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, ' ').replace(/<[^>]*>/g, ' ')));
    let winner: { index: number; score: number } | undefined;
    for (const step of steps) {
      const total = [...step.words].reduce((sum, word) => sum + (weights.get(word) ?? 0), 0);
      const score = total ? [...step.words].reduce((sum, word) => sum + (words.has(word) ? weights.get(word) ?? 0 : 0), 0) / total : 0;
      if (!winner || score > winner.score) winner = { index: step.index, score };
    }
    if (!winner || winner.score < DRAWING_FIT) continue;
    const current = best.get(winner.index);
    if (!current || winner.score > current.score) best.set(winner.index, { item, score: winner.score });
  }
  // pointIndex is deliberately ignored: link questions often carry a drawing about an earlier step.
  return new Map([...best].map(([index, match]) => [index, match.item]));
}

/** The text with the label's own words (4+ letters) blanked, so it can be a clue to the label. */
export function maskLabel(text: string, label: string): string {
  const words = label.match(/[\p{L}\p{N}_'-]{4,}/gu) ?? [];
  let out = text;
  for (const word of [...new Set(words)].sort((a, b) => b.length - a.length)) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, 'giu'), '____');
  }
  return out;
}

/** The section's diagram as far as step `index`: parts no step covers always show, and the last step shows it all. */
export function builtTo(section: LearnSection, index: number): Visual {
  const v = section.visual;
  if (section.seenAt || index >= section.points.length - 1 || !section.points.some((p) => p.visualItem !== undefined && p.visualItem >= 0)) return v;
  const reached = new Set(section.points.filter((p, k) => k <= index || p.repeatOf).map((p) => p.visualItem).filter((n): n is number => n !== undefined && n >= 0));
  return { ...v, items: v.items.map((item, i) => reached.has(i) || !section.points.some((p) => p.visualItem === i) ? item : { ...item, label: '?', detail: '' }) };
}

/** Worth rebuilding: 3+ distinct labels, and each slot has a clue (its description, or its place in the order). */
export function canRebuild(v: Visual): boolean {
  if (v.kind === 'none' || v.items.length < 3 || new Set(v.items.map((x) => x.label)).size < v.items.length) return false;
  return v.kind === 'process' || v.kind === 'cycle' || v.items.every((x) => x.detail.replace(/\|/g, '').trim());
}

/** The diagram with every label hidden and its descriptions kept as clues. */
export function rebuildStart(visual: Visual): Visual {
  return { ...visual, items: visual.items.map((item) => ({ ...item, label: '?', detail: maskLabel(item.detail, item.label) })) };
}
