/**
 * The write-ahead computer reads each past paper once (Claude Code, your subscription) and writes:
 *  - a style guide: how this module's exams assess knowledge (question formats, command words, how parts are
 *    weighted, what the mark schemes reward). Style only: no topics, organisms, experiments or numbers from the
 *    paper, because future papers can test different content and these papers are kept unseen for mocks;
 *  - which ILOs each question examines (shown as a tag only after you've sat the paper).
 */
import { byModule, db } from '../db';
import { callJSON, type JsonCall } from '../ai/client';
import { savePaper, type PaperRec } from './store';

const str = { type: 'string' };
const GUIDE_SCHEMA = {
  type: 'object',
  properties: {
    style_guide: str,
    questions: { type: 'array', items: { type: 'object', properties: { ref: str, ilo_ids: { type: 'array', items: str } }, required: ['ref', 'ilo_ids'], additionalProperties: false } },
  },
  required: ['style_guide', 'questions'],
  additionalProperties: false,
};

export const GUIDE_SYSTEM = `You analyse a university past exam paper (second-year Biological Sciences, Imperial College London) and its mark scheme.

1. style_guide: a guide for writing practice questions in the same STYLE, so a student is ready for how this module examines. The content of future papers may be completely different, so describe HOW knowledge is assessed, never WHAT was assessed:
- the multiple-choice format (select-all-that-apply wording, number of options, negative marking, how often they use data, figures, calculations or "rank/order" questions, how distractors are built);
- the essay format (how questions are split into weighted parts, command words such as describe / discuss / explain / evaluate, scenario-based questions, data or calculations inside essays);
- what the mark schemes reward for top marks (e.g. experimental evidence, worked equations with explanation, named examples, quantitative detail, synthesis across lectures or modules) and what limits marks. Leave out anything about drawing: the student only types answers.
Rules: bullet points, at most 220 words, UK English. NEVER name any topic, organism, gene, molecule, experiment, person, number or example from this paper, even as an illustration.

2. questions: for every question, which of the module's ILOs it examines (ilo_ids, possibly several; [] if none fit). ref is "Q1", "Q2"… for multiple choice in order, and "E1", "E2"… for essays in order.`;

export async function guideCall(p: PaperRec): Promise<JsonCall> {
  const ilos = (await byModule('ilos', p.moduleId)).sort((a, b) => a.order - b.order);
  const mcq = p.mcqs.map((m) => `Q${m.n}. ${m.prompt}${m.figures.length ? ' [figure]' : ''}\n${m.options.map((o, i) => `  ${m.correct.includes(i) ? '*' : '-'} ${o}`).join('\n')}`).join('\n\n');
  const ess = p.essays.map((e, i) => `E${i + 1} (Section ${e.section}). ${e.prompt}${e.figures.length ? ' [figure]' : ''}\nMARK SCHEME: ${e.outline.slice(0, 2500)}`).join('\n\n');
  return {
    purpose: 'past paper style',
    tier: 'BULK',
    system: GUIDE_SYSTEM,
    user: `MODULE ILOs:\n${ilos.map((i) => `${i.id}: ${i.text}`).join('\n')}\n\nPAPER (${p.title}). Multiple choice (* = correct):\n${mcq}\n\nESSAYS:\n${ess}`,
    schema: GUIDE_SCHEMA,
    maxTokens: 8000,
    expectedOutputTokens: 1200,
    effort: 'medium',
  };
}

/** Write a paper's style guide and ILO matches (and tag its review questions if you've sat it). */
export async function writeGuide(p: PaperRec): Promise<void> {
  const out = await callJSON<{ style_guide: string; questions: { ref: string; ilo_ids: string[] }[] }>(await guideCall(p));
  const known = new Set((await byModule('ilos', p.moduleId)).map((i) => i.id));
  const iloMap: Record<string, string[]> = {};
  for (const q of out.questions ?? []) if (/^[QE]\d+$/.test(q.ref)) iloMap[q.ref] = (q.ilo_ids ?? []).filter((id) => known.has(id));
  await savePaper({ ...p, guide: (out.style_guide ?? '').trim(), iloMap });
  const d = await db();
  for (const m of p.mcqs) {
    const it = await d.get('items', `pp_${p.id}_${m.n}`);
    if (it && !it.iloIds.length && iloMap[`Q${m.n}`]?.length) await d.put('items', { ...it, iloIds: iloMap[`Q${m.n}`], editedAt: Date.now() });
  }
}
