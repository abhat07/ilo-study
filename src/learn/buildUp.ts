import type { LearnSection, Visual } from '../types';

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
