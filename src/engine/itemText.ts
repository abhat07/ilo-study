/** A question as plain text, for the AI marker, explainer and helper chat (which can't see the chart). */
import type { Item, QData } from '../types';

/** The right answer as text. */
export function correctTextOf(item: Item): string {
  if (item.type === 'mcq') return item.options[item.correctIndex];
  if (item.type === 'multi') return (item.correctIndices ?? []).map((i) => item.options[i]).join('; ');
  if (item.type === 'order') return item.steps.join(' → ');
  return item.answer;
}

export const dataText = (d: QData) =>
  `${d.hypothetical ? 'Hypothetical data' : 'Data'}${d.title ? `: ${d.title}` : ''} (${d.kind === 'table' ? 'table' : `${d.kind} chart of ${d.yLabel} against ${d.xLabel}`})\n` +
  [d.columns, ...d.rows].map((r) => r.join(' | ')).join('\n');

/** The prompt plus anything shown with it: the data, and the options of a select-all question. */
export function questionText(item: Item): string {
  return [
    item.prompt,
    item.data ? dataText(item.data) : '',
    item.type === 'multi' ? `Options (select all that apply):\n${item.options.map((o) => `- ${o}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
}

/** A number as typed: "0.109", "1.2e-5", "1.2 × 10^-5", "−3", "12,500", "45%". Null when there isn't one. */
export function parseNumber(s: string): number | null {
  let t = s.replace(/[\u2212\u2013]/g, '-').replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/\s+/g, '');
  t = t.replace(/(?:[×x*]|\\times)10\^?\(?([-+]?\d+)\)?/i, 'e$1');
  const pow = t.match(/^([-+]?\d+)\^\(?([-+]?\d+)\)?/);
  if (pow) return Number(pow[1]) ** Number(pow[2]);
  const m = t.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i);
  return m ? Number(m[0]) : null;
}
