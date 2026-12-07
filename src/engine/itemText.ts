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

/** What the command word at the start of a question asks for (exam convention). */
const COMMAND: [RegExp, string][] = [
  [/^(compare|contrast|distinguish)/i, 'Compare: give similarities AND differences, point by point, not two separate descriptions.'],
  [/^(evaluate|assess|discuss|to what extent|critically)/i, 'Weigh both sides with evidence, then finish with a clear judgement.'],
  [/^(explain|why|account for)/i, 'Explain: say how and why it happens, linking each cause to its effect, not just what happens.'],
  [/^(describe|outline)/i, 'Describe: state what happens in order, with the key terms; no need to explain why.'],
  [/^(predict|what would|suggest)/i, 'State your prediction first, then the reason it follows from the biology.'],
  [/^(design|how would you|propose)/i, 'Give the method, the controls, what you would measure, and the result each outcome would mean.'],
  [/^(calculate|estimate|what is the)/i, 'Write the formula first, then put the numbers in. Round only at the end.'],
  [/^(define|what is meant)/i, 'A precise definition with the key term, then one example if you can.'],
];

/** A tip for this particular question, from what it asks and how it is marked. */
export function tipFor(it: Item): string {
  const marks = it.rubric.reduce((n, r) => n + r.marks, 0);
  const cmd = COMMAND.find(([re]) => re.test(it.prompt.trim()))?.[1];
  if (it.data) return it.type === 'number'
    ? 'Find the right values in the data first (check the units), then calculate.'
    : 'Read the axes or headings and units first, and quote actual numbers from the data in your answer.';
  if (it.diagram) return `Include ${it.diagram.ask} and label every part: the drawing is worth a mark of its own.`;
  if (it.type === 'short' && marks >= 3) return `${cmd ?? 'Say why, not just what.'} Worth ${marks} marks, so aim for ${marks} distinct points.`;
  if (it.transfer) return 'A new scenario: first work out which lecture idea it is testing, then apply that idea step by step.';
  if (it.crossLink?.length) return `This links ${it.crossLink.join(' and ')}: use an idea from each module.`;
  if (it.type === 'multi') return 'Judge each option on its own: tick only the ones you are sure of, as a wrong tick cancels a right one.';
  if (it.type === 'mcq') return 'Answer in your head before reading the options, then pick the one that matches.';
  if (it.type === 'order') return 'Find the first and last steps, then fill in the middle.';
  if (it.type === 'cloze') return 'One key term from the lecture. Spelling slips are accepted.';
  return cmd ?? (it.type === 'number' ? 'Write the formula first, then put the numbers in. Round only at the end.' : 'Say why, not just what: the marker looks for each rubric point.');
}
