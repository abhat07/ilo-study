/**
 * A deterministic stand-in for the model, so every feature can be tried without an API key or cost.
 * Used in demo mode (a separate sandbox database; see src/mode.ts) and, in `npm run dev`, with
 * localStorage['ilo.mock']='1'. Never used for real material outside those.
 */
import type { JsonCall } from './client';
import { DEMO_LABELS, DEMO_VISUALS } from '../demo/content';
import type { DisputeOut, GenItemOut, GenOut, MapOut, MarkOut, ReviewOut, IloOut } from './prompts';

const words = (s: string) => s.toLowerCase().match(/[a-z0-9']{4,}/g) ?? [];

export function mockRespond(call: JsonCall): unknown {
  const u = call.user;
  if (call.purpose === 'essay question') return {
    title: '(Demo) Gene expression under stress', concepts: ['(Demo) transcription', '(Demo) regulation', '(Demo) response'],
    intro: '(Demo) Cells were exposed to a stress signal. The graph shows relative transcript abundance over time in control and treated cells.',
    data: { kind: 'line', title: '(Demo) Relative transcript abundance', hypothetical: true, x_label: '(Demo) Time (minutes)', y_label: '(Demo) Relative abundance', columns: ['(Demo) Time (minutes)', '(Demo) Control', '(Demo) Treated'], rows: [['0', '1.0', '1.0'], ['10', '1.1', '2.4'], ['20', '1.0', '3.1'], ['30', '1.0', '1.8']] },
    parts: [
      { ask: '(Demo) Describe the pattern in the data and suggest one control for this experiment.', weight: 30, points: ['(Demo) identifies the rise and later fall in treated cells', '(Demo) notes little change in control cells', '(Demo) proposes a suitable control'], first: '(Demo) quantifies the change and explains why the control separates treatment from time effects.', model: '(Demo) Transcript abundance rises from 1.0 to 3.1 by 20 minutes in treated cells, then falls to 1.8. The control remains close to 1.0 throughout. A vehicle-only control handled at the same times would show whether the response follows the stress signal rather than handling or measurement drift.' },
      { ask: '(Demo) Explain how regulation of transcription could produce this response and evaluate one limitation of the evidence.', weight: 70, points: ['(Demo) links a signal to a transcription regulator', '(Demo) explains altered transcription initiation or rate', '(Demo) relates transcript abundance to the observed time course'], first: '(Demo) links signalling, regulator activity and transcription, then distinguishes transcript abundance from protein or function.', model: '(Demo) The stress signal could activate a regulator by changing its phosphorylation or location. The active regulator could bind a regulatory sequence and recruit or block the transcription machinery, changing initiation. The increase in transcript abundance is consistent with activation, while the later decline could reflect signal removal, regulator inactivation or RNA degradation. However, transcript abundance alone does not establish transcription rate: altered RNA stability could produce the same pattern. Measuring nascent RNA and regulator occupancy would help distinguish these explanations. Protein abundance and cell function would also need separate measurement.' },
    ],
  };
  if (call.purpose === 'essay mark (disputed)' || call.purpose === 'mark again (disputed)') {
    const essay = call.purpose.startsWith('essay');
    const records = [...u.matchAll(/^(\d+)\. (.*?) \| credit: (full|half|none) \| (.*)$/gm)];
    const first = records.find((m) => m[3] !== 'full');
    if (!first) return { contested: [], withdrawn: [], first_gap: '', tip: '', reply: '(Demo) The existing mark stands.' } satisfies DisputeOut;
    return { contested: [{ n: Number(first[1]), asked: true, credit: 'full', reasoning: '(Demo) Reconsidered in light of your explanation.', line: `(Demo) ${first[2]}`, note: '(Demo) Credit restored.' }], withdrawn: [], first_gap: essay ? '(Demo) Link the evidence to the mechanism.' : '(Demo) Add one specific scientific link.', reply: '(Demo) Your explanation supports this point, so I have restored its mark.' } satisfies DisputeOut;
  }
  if (call.purpose.startsWith('essay mark')) {
    const blocks = [...u.matchAll(/PART \([a-c]\), (\d+)%\nMARK SCHEME:\n([\s\S]*?)\nFOR A FIRST: ([\s\S]*?)\nMODEL ANSWER: ([\s\S]*?)\nSTUDENT ANSWER:\n<answer>\n([\s\S]*?)\n<\/answer>/g)];
    const parts = blocks.map((m) => {
      const points = m[2].split('\n').filter((x) => x.startsWith('- ')).map((x) => x.slice(2));
      const answer = m[5].toLowerCase(), modelWords = new Set(words(m[4]).filter((w) => w.length > 4));
      const hit = [...new Set(words(answer))].filter((w) => modelWords.has(w)).length;
      const percent = answer.trim() ? Math.min(88, Math.max(25, Math.round(30 + hit * 6 + Math.min(20, answer.trim().split(/\s+/).length / 8)))) : 0;
      const marked = points.map((point, i) => ({ point, asked: true, credit: answer.trim().length > 30 && hit >= i + 1 ? 'full' as const : i === 1 && hit > 0 ? 'half' as const : 'none' as const, reasoning: `(Demo) ${hit} key terms match the model answer.`, line: point, note: '' }));
      return { percent, major_error: '', first_class: percent >= 70 && marked.every((p) => p.credit === 'full'), points: marked, first_gap: '(Demo) Link the data to the mechanism.' };
    });
    return { parts, review: '(Demo) Your comparison identifies the response in treated cells and the stable control. That gives the data a clear role in the argument.\n\n(Demo) The mechanism needs a more explicit link between the stress signal and regulator activity. Transcript abundance also cannot distinguish transcription from RNA stability.\n\n(Demo) Next time, connect one quantitative result to the proposed mechanism, then state what measurement would test it.' };
  }
  if (call.purpose.startsWith('ilo')) {
    const lines = u.split('\n').filter((l) => /^\s*(\d+[.)]|[-•*])\s+\w/.test(l));
    return { ilos: lines.map((l) => ({ text: l.replace(/^\s*(\d+[.)]|[-•*])\s+/, '').trim(), lecture: '' })) } satisfies IloOut;
  }
  if (call.purpose.startsWith('map')) {
    const ilos = [...u.matchAll(/^([A-Z]+-\d+): (.*)$/gm)].map((m) => ({ id: m[1], w: new Set(words(m[2])) }));
    const passages = [...u.matchAll(/<passage id="([^"]+)">\n([\s\S]*?)\n<\/passage>/g)];
    return {
      mappings: passages.map((p) => {
        const pw = new Set(words(p[2]));
        const scored = ilos.map((i) => ({ id: i.id, s: [...i.w].filter((w) => pw.has(w)).length }));
        return { chunk_id: p[1], ilo_ids: scored.filter((x) => x.s >= 2).map((x) => x.id) };
      }),
    } satisfies MapOut;
  }
  if (call.purpose.startsWith('generate')) {
    const passage = (u.match(/<passage>\n([\s\S]*?)\n<\/passage>/) ?? [])[1] ?? '';
    const sentences = passage.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.split(' ').length >= 6);
    if (sentences.length === 0) return { supports_ilo: false, reason: 'passage too short', items: [] } satisfies GenOut;
    const s = sentences[0];
    const ws = s.split(/\s+/);
    const keyIdx = ws.reduce((best, w, i) => (w.replace(/\W/g, '').length > ws[best].replace(/\W/g, '').length ? i : best), 0);
    const key = ws[keyIdx].replace(/[^\w-]/g, '');
    const cloze = ws.map((w, i) => (i === keyIdx ? '____' : w)).join(' ');
    const others = [...new Set(words(passage))].filter((w) => w !== key.toLowerCase()).slice(0, 3);
    while (others.length < 3) others.push(`option${others.length}`);
    const base = {
      transfer: false, options: [], correct_index: 0, option_explanations: [], accepted_answers: [], steps: [],
      rubric: [], beyond_materials: '', source_quote: s,
      elaboration_prompt: `Why is "${key}" important here?`, elaboration_answer: s,
    };
    const items: GenItemOut[] = [
      { ...base, type: 'cloze', prompt: cloze, answer: key, accepted_answers: [key.toLowerCase()], explanation: `The passage states: ${s}` },
      {
        ...base, type: 'mcq', prompt: `According to the lecture, which term completes: "${cloze}"?`,
        options: [key, ...others], correct_index: 0,
        option_explanations: [`Correct — the passage says "${s}".`, ...others.map((o) => `"${o}" is not what the passage says here.`)],
        answer: key, explanation: `The passage states: ${s}`,
      },
    ];
    if (sentences.length >= 3) {
      items.push({
        ...base, type: 'order', prompt: 'Put these statements in the order they appear in the lecture.',
        steps: sentences.slice(0, 4).map((x) => x.split(' ').slice(0, 10).join(' ')), answer: '', explanation: 'This is the order given in the passage.',
      });
    }
    items.push({
      ...base, type: 'short', prompt: `In your own words, explain: ${s.split(' ').slice(0, 8).join(' ')}…`,
      answer: s, rubric: [{ point: `Mentions ${key}`, marks: 1 }, { point: 'Explains the relationship described', marks: 1 }],
      explanation: s,
    });
    return { supports_ilo: true, reason: '', items } satisfies GenOut;
  }
  if (call.purpose.startsWith('mark')) {
    // Marks by how many key words of the model answer the student used (a stand-in, not a judgement).
    const ans = (u.match(/<answer>\n([\s\S]*?)\n<\/answer>/) ?? [])[1] ?? '';
    const model = (u.match(/MODEL ANSWER: (.*)/) ?? [])[1] ?? '';
    const rubricBlock = (u.match(/RUBRIC[^\n]*:\n([\s\S]*?)\n\n/) ?? [])[1] ?? '';
    const rubric = [...rubricBlock.matchAll(/^\d+\. (.*)$/gm)].map((m) => m[1]);
    const mw = new Set(words(model).filter((w) => w.length >= 5));
    const hit = [...new Set(words(ans))].filter((w) => mw.has(w)).length;
    const points = rubric.map((pt, i) => {
      const credit = hit >= 2 + 2 * i ? 'full' as const : i === 1 && hit >= 1 ? 'half' as const : 'none' as const;
      return { point: pt, asked: true, credit, reasoning: `(Demo) ${hit} key words match the model answer.`, line: credit === 'half' ? `The process **${pt}**.` : pt, note: credit === 'half' ? '(Demo) You named the process but not what it does.' : credit === 'full' && i === 0 ? '(Demo) Good use of the key idea.' : '' };
    });
    return {
      points,
      first_class: points.length >= 3 && points.every((p) => p.credit === 'full') && hit > points.length * 2,
      exam_percent: points.length >= 3 && points.every((p) => p.credit === 'full') && hit > points.length * 2 ? 72 : 0,
      confidence: 'high',
      tip: '(Demo) You named the process but not its cause. Link the two: one step happens because of the step before it.',
      first_gaps: points.length >= 3 && points.every((p) => p.credit === 'full') ? ['(Demo) Add a precise link between the mechanism and its result.'] : [],
      model_answer: points.length >= 3 ? `(Demo) ${model}` : '',
    } satisfies MarkOut;
  }
  if (call.purpose.startsWith('lesson')) {
    // Fake lesson: points are the passages' own sentences (so quotes are verbatim); every question type is used.
    const iloLine = (u.match(/^ILO ([A-Z]+-\d+): (.*)$/m) ?? []) as string[];
    const allPassages = [...u.matchAll(/<passage id="([^"]+)"[^>]*>\n([\s\S]*?)\n<\/passage>/g)];
    // the passages matched to this ILO (the whole lecture is sent; see learn/sections.ts)
    const focus = ((u.match(/^Passages matched to this ILO: (.*)$/m) ?? [])[1] ?? '').split(/,\s*/).filter((x) => /^p\d+$/.test(x));
    const passages = focus.length ? allPassages.filter((p) => focus.includes(p[1])) : allPassages;
    const points: { text: string; quote: string; passage_id: string; label?: string; visual_item?: number }[] = [];
    const seenP = new Set<string>();
    for (const [, pid, text] of passages) {
      for (const sen of text.split(/(?<=[.!?])\s+|\n+/).map((x) => x.replace(/^Speaker notes:\s*/, '').trim()).filter((x) => x.split(/\s+/).length >= 8 && !/^\d+\./.test(x) && /[.!?]$/.test(x))) {
        const k = sen.toLowerCase();
        if (points.length < 8 && !seenP.has(k)) { seenP.add(k); points.push({ text: sen, quote: sen, passage_id: pid }); }
      }
    }
    const visual = (iloLine[1] && DEMO_VISUALS[iloLine[1]]) || {
      kind: 'process', title: 'Key ideas', columns: [], items: points.slice(0, 5).map((x, i) => ({ label: `${i + 1}`, detail: x.text.split(' ').slice(0, 8).join(' ') + '…' })),
    };
    // step labels: a diagram label the sentence starts with, else its first words
    const labelled = points.map((pt, i) => {
      const low = pt.text.toLowerCase();
      const starts = visual.items.findIndex((it) => low.startsWith(it.label.toLowerCase().replace(/^\d+$/, '#')));
      const mentions = visual.items.findIndex((it) => it.label.length > 3 && low.includes(it.label.toLowerCase()));
      // fallback name: the sentence's subject (words before its verb), without a leading article
      const VERB = /^(has|have|is|are|was|were|lets|let|breaks|comes|lacks|removes|recognises|recognise|cuts|leaves|contains|anneal|seals|gives|runs|run|migrates|forms|move|moves|separates|doubles|can|reaches|need|needs|does|means|allows|usually|then|also|so|because|in)$/i;
      const ws = pt.text.replace(/[,:;].*$/, '').split(/\s+/);
      const cut = ws.findIndex((w, j) => j > 0 && VERB.test(w));
      const subj = ws.slice(0, cut > 0 ? Math.min(cut, 5) : 4).filter((w, j) => !(j === 0 && /^(each|the|a|an|this|these|in)$/i.test(w))).join(' ');
      const first = subj ? subj[0].toUpperCase() + subj.slice(1) : ws.slice(0, 4).join(' ');
      const vi = starts >= 0 ? starts : mentions >= 0 ? mentions : visual.kind === 'process' && !DEMO_VISUALS[iloLine[1]] && i < visual.items.length ? i : -1;
      const named = DEMO_LABELS[pt.text.toLowerCase().split(/\s+/).slice(0, 4).join(' ').replace(/,$/, '')];
      return { ...pt, label: named ?? (starts >= 0 ? visual.items[starts].label : first), visual_item: vi };
    });
    points.splice(0, points.length, ...labelled);
    const keyOf = (q: string) => {
      const ws = q.split(/\s+/);
      const k = ws.reduce((best, w, j) => (w.replace(/\W/g, '').length > ws[best].replace(/\W/g, '').length ? j : best), 0);
      return { ws, k, key: ws[k].replace(/[^\w-]/g, '') };
    };
    const pool = [...new Set(points.flatMap((pt) => pt.text.split(/\s+/).map((w) => w.replace(/[^\w-]/g, '')).filter((w) => w.length >= 7)))];
    const blank = { transfer: false, options: [] as string[], correct_index: 0, option_explanations: [] as string[], accepted_answers: [] as string[], steps: [] as string[],
      rubric: [] as { point: string; marks: number }[], elaboration_prompt: '', elaboration_answer: '', beyond_materials: '', link_points: [] as string[] };
    const questions: any[] = [];
    points.forEach((pt, i) => {
      const { ws, k, key } = keyOf(pt.quote);
      const cloze = ws.map((w, j) => (j === k ? w.replace(key, '____') : w)).join(' ');
      const base = { ...blank, source_quote: pt.quote, point_index: i, passage_id: pt.passage_id, explanation: pt.text };
      const others = pool.filter((w) => w.toLowerCase() !== key.toLowerCase()).slice(i, i + 3);
      if (i % 3 === 1 && others.length === 3) {
        const at = i % 4;
        const opts = [...others];
        opts.splice(at, 0, key);
        questions.push({ ...base, type: 'mcq', prompt: `Which word completes this statement from the lecture? "${cloze}"`, options: opts, correct_index: at,
          option_explanations: opts.map((o) => (o === key ? `Correct: the slide says "${pt.quote}"` : `"${o}" is a term from this section, but not the one used here.`)), answer: key });
      } else if (i % 3 === 2) {
        questions.push({ ...base, type: 'short', prompt: `Explain this point from the lecture in your own words: "${pt.text.split(' ').slice(0, 8).join(' ')}…"`, answer: pt.text,
          rubric: [{ point: `Uses the key term "${key}"`, marks: 1 }, { point: 'States the cause or mechanism given on the slide', marks: 1 }] });
      } else {
        questions.push({ ...base, type: 'cloze', prompt: cloze, answer: key, accepted_answers: [key.toLowerCase()] });
      }
    });
    // exam-style demo questions on the first step: a graph to read (select all that apply) and a calculation
    if (points.length) {
      const pt = points[0];
      const base = { ...blank, source_quote: pt.quote, point_index: 0, passage_id: pt.passage_id, explanation: '' };
      const growth = { kind: 'line', title: 'Copies of a target during PCR', hypothetical: true, x_label: 'Cycle', y_label: 'Copies (thousands)',
        columns: ['Cycle', 'Sample A', 'Sample B'], rows: [['0', '1', '0.25'], ['2', '4', '1'], ['4', '16', '4'], ['6', '64', '16'], ['8', '250', '64'], ['10', '700', '250']] };
      questions.push({ ...base, type: 'multi', data: growth,
        prompt: '(Demo) Which TWO statements do these data support?',
        options: ['Sample A started with four times as many copies as Sample B', 'Copies roughly double every cycle at first', 'Sample B never amplified', 'Both samples grow by the same number of copies each cycle', 'Sample A has stopped growing by cycle 2'],
        correct_indices: [0, 1],
        option_explanations: ['Right: 1 vs 0.25 thousand at cycle 0.', 'Right: ×4 every 2 cycles is doubling each cycle.', 'Wrong: B rises from 0.25 to 250.', 'Wrong: growth is by the same factor, not the same number.', 'Wrong: A keeps rising to cycle 10.'],
        answer: '', explanation: 'Read the starting values and the fold change per cycle.' });
      questions.push({ ...base, type: 'number', transfer: true,
        prompt: '(Demo) A reaction starts with 50 copies of a target and doubles every cycle. How many copies are there after 6 cycles?',
        answer: '3200', tolerance: 0, explanation: 'Copies = start × 2^cycles\n= 50 × 2^6\n= 50 × 64\n= 3200' });
    }
    // link-back questions: after each step, connect it to the step before (or order the steps so far)
    const short = (x: { text: string }) => x.text.split(' ').slice(0, 9).join(' ') + '…';
    points.forEach((pt, k) => {
      if (k === 0) return;
      const prev = points[k - 1];
      const base = { ...blank, source_quote: pt.quote, point_index: k, passage_id: pt.passage_id, link_points: [`S${k - 1}`] };
      if (k >= 2 && k % 2 === 0 && new Set(points.slice(0, k + 1).map(short)).size === k + 1 && k + 1 <= 7) {
        questions.push({ ...base, type: 'order', prompt: `Link back: put the steps up to "${pt.label}" in the order they were taught.`, steps: points.slice(0, k + 1).map(short),
          answer: '', explanation: 'Each step builds on the one before it.' });
      } else {
        questions.push({ ...base, type: 'short', prompt: `Link back: how does "${prev.label}" connect to "${pt.label}"?`, answer: prev.text + ' ' + pt.text,
          rubric: [{ point: `Recalls ${prev.label}`, marks: 1 }, { point: `Explains how it leads to or relates to ${pt.label}`, marks: 1 }],
          explanation: `Step ${k} (${prev.label}) and step ${k + 1} (${pt.label}) are linked: ${prev.text} ${pt.text}` });
      }
    });
    const mine = new Set(points.map((x) => x.text));
    const earlier = [...u.matchAll(/^(E\d+): (.*) \((this lecture|Lecture \d+)[^)]*\)$/gm)].filter((m) => !mine.has(m[2]));
    if (earlier.length && points.length) {
      // the earlier point sharing most words with this section (ties: this lecture first)
      const here = new Set(words(points.map((x) => x.text).join(' ')).filter((w) => w.length >= 5));
      const score = (m: RegExpMatchArray) => words(m[2]).filter((w) => here.has(w)).length + (m[3] === 'this lecture' ? 0.5 : 0);
      const e = earlier.reduce((best, m) => (score(m) > score(best) ? m : best), earlier[0]);
      questions.push({ ...blank, type: 'short', prompt: `Link it up: how does "${e[2].split(' ').slice(0, 10).join(' ')}…" (${e[3]}) connect to "${points[0].text.split(' ').slice(0, 10).join(' ')}…"?`,
        answer: e[2] + ' ' + points[0].text, rubric: [{ point: 'Recalls the earlier idea correctly', marks: 1 }, { point: 'Explains how it connects to this section', marks: 1 }],
        explanation: 'Linking ideas across sections and lectures is the basis of essay answers.', source_quote: points[0].quote, point_index: -1, link_points: [e[1]], passage_id: points[0].passage_id });
    }
    const title = (iloLine[2] ?? 'Lesson section').replace(/^(Describe|Explain|Interpret|Compare|Outline)\s+/i, '').replace(/^./, (c) => c.toUpperCase()).slice(0, 100);
    return {
      module_aims: [...u.matchAll(/^([A-Z]+-M\d+): /gm)].slice(0, 1).map((m) => m[1]),
      title, intro: `This part of the lecture in ${points.length} small steps. After each one you answer a question on it, and every few steps one linking them together.`, points, visual, questions,
    };
  }
  if (call.purpose.startsWith('tutor')) {
    const answered = u.includes('STATUS: the student has answered') || u.includes('reading this lesson step');
    const passage = ((u.match(/<passage>\n([\s\S]*?)\n<\/passage>/) ?? [])[1] ?? '').split(/(?<=[.!?])\s+/)[0] ?? '';
    return {
      reply: answered
        ? `(Demo helper) The slide puts it like this: "${passage}" Compare that with what you wrote.`
        : '(Demo helper) Think about what the slide says happens at this step and which key term it uses. Have a go first; I will not give the answer away.',
      beyond_materials: '',
    };
  }
  if (call.purpose.startsWith('feedback')) {
    const passage = (u.match(/<passage>\n([\s\S]*?)\n<\/passage>/) ?? [])[1] ?? '';
    const correct = ((u.match(/^CORRECT ANSWER: (.*)$/m) ?? [])[1] ?? '').toLowerCase();
    const said = ((u.match(/^STUDENT ANSWERED: (.*)$/m) ?? [])[1] ?? '').toLowerCase();
    // demo: a fill-the-gap answer sharing its first 4 letters with the term counts as a synonym
    const acceptable = /fill-the-gap/.test(u) && said.length >= 4 && correct.slice(0, 4) === said.slice(0, 4);
    return {
      acceptable,
      explanation: acceptable
        ? `(Demo) "${said}" means the same as "${correct}" here, so it's accepted.`
        : `(Demo detailed feedback) The answer is "${correct}". The lecture says: ${passage.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ')}`,
      beyond_materials: '',
      diagram: { kind: 'process', title: '(Demo) How it works', columns: [], items: [{ label: 'First', detail: 'the starting point' }, { label: 'Next', detail: 'the key change' }, { label: 'Finally', detail: 'the outcome' }] },
    } satisfies ReviewOut;
  }
  if (call.purpose.startsWith('evidence')) {
    const ilo = (u.match(/This lecture's ILOs:\n([A-Z]+-\d+): /) ?? [])[1] ?? '';
    const ps = [...u.matchAll(/<passage id="([^"]+)"[^>]*>\n([\s\S]*?)\n<\/passage>/g)];
    const experiments = ps.slice(0, 2).map(([, pid, text], k) => {
      const s = text.split(/(?<=[.!?])\s+/).find((x) => x.split(/\s+/).length >= 8) ?? text;
      const q = s.split(/\s+/).slice(0, 12).join(' ');
      return { name: `(Demo) the classic experiment ${k + 1} from this lecture`, done: `(Demo) Researchers tested it: ${s}`, showed: '(Demo) It showed the mechanism works as the lecture says.', claim: `(Demo) ${s}`, ilo_id: ilo, passage_id: pid, quote: q };
    });
    return { experiments };
  }
  if (call.purpose.startsWith('module links')) {
    const a = /^A1: /m.test(u), b = /^B1: /m.test(u);
    return { links: a && b ? [{ a: 'A1', b: 'B1', prompt: '(Demo link) Explain how a technique from one module could be used to study a process from the other.', answer: '(Demo) Use the technique to measure the process, then compare.', explanation: '(Demo) Synthesis across modules earns top marks.', rubric: [{ point: 'Describes the technique', marks: 1 }, { point: 'Applies it to the process', marks: 1 }, { point: 'Says what result would show', marks: 1 }] }] : [] };
  }
  if (call.purpose.startsWith('past paper')) {
    const refs = [...u.matchAll(/^(Q\d+)\. /gm)].map((m) => m[1]).concat([...u.matchAll(/^(E\d+) \(Section/gm)].map((m) => m[1]));
    const ilo = (u.match(/^([A-Z]+-\d+): /m) ?? [])[1];
    return {
      style_guide: '- (Demo) Multiple choice: select-all-that-apply ("Which TWO…"), 5 options, wrong ticks cost marks; several questions are built on a figure or a short calculation.\n- (Demo) Essays: split into weighted parts (e.g. 10% / 60% / 30%); top marks need experimental evidence and worked equations explained in words.',
      questions: refs.map((ref) => ({ ref, ilo_ids: ilo ? [ilo] : [] })),
    };
  }
  if (call.purpose.startsWith('context')) {
    const steps = [...u.matchAll(/^(\d+)\. [^:]*: (.*) \[(p\d+)\]$/gm)];
    return {
      questions: steps.slice(0, 2).map(([, i, text, pid], k) => ({
        type: k === 0 ? 'short' : 'multi', transfer: k === 0, point_index: Number(i), passage_id: pid, link_points: [],
        prompt: k === 0 ? `(Demo context) A lab tries this with a different organism. Predict what happens and explain why: "${text.split(' ').slice(0, 8).join(' ')}…"` : '(Demo context) Which TWO statements do these results support?',
        options: k === 0 ? [] : ['Group B responded twice as strongly as group A', 'There was no difference between groups', 'Group A did not respond at all', 'The response rose with dose in both groups'],
        correct_index: 0, correct_indices: k === 0 ? [] : [0, 3], option_explanations: k === 0 ? [] : ['Right: 8 vs 4.', 'Wrong: they differ.', 'Wrong: A rose from 1 to 4.', 'Right: both rise.'],
        answer: k === 0 ? text : '', accepted_answers: [], steps: [], explanation: text, tolerance: 0,
        rubric: k === 0 ? [{ point: 'Applies the idea to the new case', marks: 1 }, { point: 'Explains the reason', marks: 1 }] : [],
        data: k === 0 ? { kind: 'none', title: '', hypothetical: false, x_label: '', y_label: '', columns: [], rows: [] }
          : { kind: 'bar', title: 'Response by dose', hypothetical: true, x_label: 'Dose', y_label: 'Response', columns: ['Dose', 'Group A', 'Group B'], rows: [['Low', '1', '2'], ['High', '4', '8']] },
        elaboration_prompt: '', elaboration_answer: '', source_quote: text, beyond_materials: '',
      })),
    };
  }
  if (call.purpose.startsWith('prediction')) {
    const ilo = (u.match(/^([A-Z]+-\d+): (.*)$/m) ?? []) as string[];
    const first = ((u.match(/<passage id="[^"]+"[^>]*>\n([\s\S]*?)\n<\/passage>/) ?? [])[1] ?? '').split(/(?<=[.!?])\s+/).find((x) => x.split(/\s+/).length >= 8) ?? '';
    return { questions: [{ prompt: `(Demo) Before you start: why do you think this matters? ${ilo[2] ?? ''}`, answer: first || '(Demo) See the lesson.', ilo_id: ilo[1] ?? '' }] };
  }
  if (call.purpose === 'simple lines') {
    const steps = [...u.matchAll(/^([0-9]+)\. ([^:]+): (.*)$/gm)];
    return { steps: steps.map((m) => ({ index: Number(m[1]), line: '', terms: [] })) };
  }
  if (call.purpose.startsWith('briefing')) {
    return { tips: ((u.match(/^- ([A-Z]+-\d+):/gm) ?? []).slice(0, 3).map((x) => ({ ilo_id: x.slice(2, -1), reminder: '(Demo) one-line reminder of the key idea.' }))) };
  }
  if (call.purpose === 'repeat check') return { groups: [] };
  if (call.purpose === 'lesson scenes') return { scenes: [], wrong: [] };
  if (call.purpose === 'step merges') return { merges: [], facts: [], checks: [] };
  if (call.purpose === 'point groups') return { groups: [] };
  if (call.purpose === 'step repeats' || call.purpose === 'question repeats') return { repeats: [], checks: [] };
  if (['question audit', 'answer key check', 'answer reasons check'].includes(call.purpose)) return { questions: [] };
  if (call.purpose === 'question hints') return { questions: [] };
  if (call.purpose === 'reword drawing questions') return { questions: [] };
  if (call.purpose === 'core concepts') return { core: [] };
  if (call.purpose === 'exam questions' || call.purpose === 'exam check') return { questions: [] };
  if (call.purpose === 'variant check') return { working: '', correct: true };
  throw new Error('mock: unknown purpose ' + call.purpose);
}
