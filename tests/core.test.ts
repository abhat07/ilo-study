import { describe, expect, it } from 'vitest';
import { cuesToChunks, parseCues, parseTimestampedText, plainTextToChunks, quoteInPassage } from '../src/ingest/text';
import { detectIlos, looksLikeIloDoc } from '../src/ingest/ilo';
import { lexicalMap } from '../src/ingest/lexical';
import { estimateMastery } from '../src/engine/mastery';
import { gradeFor, newCard, review } from '../src/engine/scheduler';
import { Rating, State, type Card } from 'ts-fsrs';
import { validateItem, levelFor, uneven } from '../src/engine/generate';
import { markCloze, markOrder, selectNext, stuckPoints } from '../src/engine/session';
import { costGBP } from '../src/ai/pricing';
import type { Attempt, Item } from '../src/types';

const PASSAGE =
  'The polymerase chain reaction amplifies a target DNA sequence. Each cycle has three steps: denaturation at 95 °C separates the strands, annealing at 50-65 °C lets primers bind, and extension at 72 °C lets Taq polymerase synthesise new DNA.';

describe('transcripts', () => {
  it('parses VTT cues with timestamps', () => {
    const vtt = `WEBVTT

00:00:01.000 --> 00:00:04.000
Today we look at PCR.

00:00:04.500 --> 00:00:09.000
<v Speaker>It amplifies DNA exponentially.`;
    const cues = parseCues(vtt);
    expect(cues).toHaveLength(2);
    expect(cues[1].text).toBe('It amplifies DNA exponentially.');
    const chunks = cuesToChunks(cues);
    expect(chunks[0].locator).toEqual({ kind: 'time', start: 1, end: 9 });
  });
  it('parses SRT with comma decimals', () => {
    const srt = `1\n00:01:00,000 --> 00:01:02,500\nHello there\n\n2\n00:01:03,000 --> 00:01:05,000\nGeneral Kenobi`;
    const cues = parseCues(srt);
    expect(cues[0].start).toBe(60);
    expect(cues[0].end).toBe(62.5);
  });
  it('detects timestamped plain-text transcripts', () => {
    const txt = `0:00 Welcome\n0:15 Today is about restriction enzymes\n0:40 They cut at palindromic sites\n1:05 Sticky ends help ligation`;
    const cues = parseTimestampedText(txt)!;
    expect(cues).toHaveLength(4);
    expect(cues[2].start).toBe(40);
    expect(plainTextToChunks(txt)[0].locator.kind).toBe('time');
  });
});

describe('traceability', () => {
  it('accepts verbatim quotes with different spacing/case', () => {
    expect(quoteInPassage('denaturation at 95 °C  separates the strands', PASSAGE)).toBe(true);
    expect(quoteInPassage('Annealing at 50-65 °C lets primers bind', PASSAGE)).toBe(true);
  });
  it('rejects invented quotes', () => {
    expect(quoteInPassage('PCR was invented by Kary Mullis in 1983', PASSAGE)).toBe(false);
    expect(quoteInPassage('denaturation', PASSAGE)).toBe(false); // too short to be evidence
  });
});

describe('ILO detection', () => {
  it('finds a learning outcomes list on a slide', () => {
    const chunks = [
      { id: 'a', text: 'Lecture 3: PCR\nLearning outcomes\n1. Describe the three steps of a PCR cycle\n2. Explain why Taq polymerase is used\n3. Calculate the number of copies after n cycles\nIntroduction' },
      { id: 'b', text: 'Denaturation separates strands' },
    ];
    const ilos = detectIlos(chunks, 'L3 PCR');
    expect(ilos.map((i) => i.text)).toEqual([
      'Describe the three steps of a PCR cycle',
      'Explain why Taq polymerase is used',
      'Calculate the number of copies after n cycles',
    ]);
    expect(ilos[0].chunkId).toBe('a');
  });
  it('handles "by the end of this lecture you should be able to"', () => {
    const ilos = detectIlos([{ id: 'x', text: 'By the end of this lecture you should be able to:\n• outline Mendel’s laws\n• predict ratios from a dihybrid cross' }], 'L1');
    expect(ilos).toHaveLength(2);
  });
  it('recognises an ILO document', () => {
    expect(looksLikeIloDoc('AMB ILOs.docx', '')).toBe(true);
    expect(looksLikeIloDoc('notes.txt', 'Describe X and Y\nExplain how Z works\nCompare A and B in detail')).toBe(true);
  });
});

describe('lexical mapper', () => {
  it('maps passages to the most similar ILO', () => {
    const m = lexicalMap(
      [{ id: 'A-01', text: 'Describe the steps of the polymerase chain reaction' }, { id: 'A-02', text: 'Explain Mendelian inheritance of dominant and recessive alleles' }],
      [{ id: 'c1', text: PASSAGE }, { id: 'c2', text: 'Recessive alleles are only expressed when homozygous; Mendelian ratios follow.' }],
    );
    expect(m.get('c1')).toContain('A-01');
    expect(m.get('c2')).toContain('A-02');
  });
});

function att(p: Partial<Attempt>): Attempt {
  return {
    id: Math.random().toString(), itemId: 'i1', moduleId: 'M', iloIds: ['A-01'], sessionId: 's', at: Date.now(),
    confidence: 3, response: '', score: 1, firstExposure: true, transfer: false, level: 1, durationMs: 1000,
    mark: { by: 'auto', score: 1 }, ...p,
  };
}

describe('mastery', () => {
  it('has no evidence with no attempts', () => {
    expect(estimateMastery([], new Map()).label).toBe('No evidence');
  });
  it('weights unseen questions far above repeats', () => {
    const repeats = Array.from({ length: 10 }, () => att({ firstExposure: false }));
    const unseen = Array.from({ length: 3 }, () => att({ firstExposure: true }));
    const r = estimateMastery(repeats, new Map()).value;
    const u = estimateMastery(unseen, new Map()).value;
    expect(u).toBeGreaterThan(r);
  });
  it('caps mastery without a transfer success', () => {
    const many = Array.from({ length: 12 }, () => att({}));
    expect(estimateMastery(many, new Map()).value).toBeLessThan(0.8);
    const withTransfer = [...many, att({ transfer: true })];
    expect(estimateMastery(withTransfer, new Map()).value).toBeGreaterThan(0.8);
  });
  it('decays with time since last success', () => {
    const old = Array.from({ length: 6 }, () => att({ at: Date.now() - 60 * 86400000 }));
    const fresh = Array.from({ length: 6 }, () => att({}));
    expect(estimateMastery(old, new Map()).value).toBeLessThan(estimateMastery(fresh, new Map()).value);
  });
  it('ignores disputed attempts', () => {
    expect(estimateMastery([att({ disputed: true })], new Map()).label).toBe('No evidence');
  });
});

describe('scheduler', () => {
  it('maps score and confidence to FSRS grades', () => {
    expect(gradeFor(0, 4)).toBe(Rating.Again);
    expect(gradeFor(1, 1)).toBe(Rating.Hard);
    expect(gradeFor(1, 3)).toBe(Rating.Good);
    expect(gradeFor(1, 4)).toBe(Rating.Easy);
    expect(gradeFor(0.75, 3)).toBe(Rating.Good);
    expect(gradeFor(0.75, 4)).toBe(Rating.Good);
    expect(gradeFor(0.6, 4)).toBe(Rating.Hard);
  });
  it('has no minute-long steps: a miss is due tomorrow, and old Learning cards get day-level intervals', () => {
    const now = new Date('2026-01-01T10:00:00Z');
    const day = 86_400_000;
    const missed = review(newCard(now), 0, 3, now);
    expect(missed.due.getTime() - now.getTime()).toBeGreaterThanOrEqual(day * 0.9);
    // a card saved under the old rules: Learning state, due in 10 minutes
    const old = { ...newCard(now), state: State.Learning, learning_steps: 1, due: new Date(now.getTime() + 600_000), last_review: now, stability: 0.5, difficulty: 5, reps: 1 } as Card;
    const later = new Date(now.getTime() + 600_000);
    expect(review(old, 1, 3, later).due.getTime() - later.getTime()).toBeGreaterThanOrEqual(day * 0.9);
    expect(review(old, 0.3, 3, later).due.getTime() - later.getTime()).toBeGreaterThanOrEqual(day * 0.9);
  });
  it('schedules a confident answer further out than a guess', () => {
    const now = new Date('2026-01-01T10:00:00Z');
    const easy = review(newCard(now), 1, 4, now);
    const hard = review(newCard(now), 1, 1, now);
    expect(new Date(easy.due).getTime()).toBeGreaterThan(new Date(hard.due).getTime());
  });
  describe('exam cap', () => {
    const start = new Date(2027, 0, 2, 10);
    const cap = new Date(2027, 0, 11); // local midnight, day before the exam
    const answer = (exam: string) => {
      let c = newCard(start);
      for (let i = 0; i < 4; i++) c = review(c, 1, 4, new Date(2027, 0, 2, 10 + i), false, false, exam);
      return c;
    };
    it('lands the next review before the exam', () => {
      expect(new Date(answer('2027-01-12').due).getTime()).toBeLessThanOrEqual(cap.getTime());
    });
    it('does not cap without an exam date', () => {
      expect(new Date(answer('').due).getTime()).toBeGreaterThan(cap.getTime());
    });
    it('spreads capped reviews over the last week; an answer inside that week is not capped again', () => {
      const card = answer(''); // mature card: its next review would land well after the exam
      const days = (now: Date) => new Set(Array.from({ length: 200 }, () => {
        const due = new Date(review(card, 1, 4, now, false, false, '2027-01-12').due);
        expect(due.getHours()).toBe(0);
        return due.getDate();
      }));
      expect([...days(new Date(2027, 0, 2, 10))].sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9, 10, 11]);
      const late = review(card, 1, 4, new Date(2027, 0, 6, 10), false, false, '2027-01-12');
      expect(new Date(late.due).getTime()).toBeGreaterThan(new Date(2027, 0, 12).getTime());
    });
    it('never clamps into the past once the day before has started', () => {
      const now = new Date(2027, 0, 11, 9);
      const c = review(newCard(now), 1, 4, now, false, false, '2027-01-12');
      expect(new Date(c.due).getTime()).toBeGreaterThan(now.getTime());
    });
  });
  it('picks difficulty from mastery', () => {
    expect(levelFor(0.1)).toBe(1);
    expect(levelFor(0.5)).toBe(2);
    expect(levelFor(0.9)).toBe(3);
  });
});

const baseGen = {
  transfer: false, options: [], correct_index: 0, option_explanations: [], answer: '', accepted_answers: [], steps: [],
  explanation: 'x', rubric: [], elaboration_prompt: '', elaboration_answer: '', beyond_materials: '',
  source_quote: 'extension at 72 °C lets Taq polymerase synthesise new DNA',
};

describe('item validation', () => {
  it('accepts a grounded cloze', () => {
    expect(validateItem({ ...baseGen, type: 'cloze', prompt: 'Extension at 72 °C uses ____ polymerase.', answer: 'Taq' }, PASSAGE)).toBeNull();
  });
  it('rejects an untraceable quote', () => {
    expect(validateItem({ ...baseGen, type: 'cloze', prompt: 'x ____', answer: 'Taq', source_quote: 'Taq comes from Thermus aquaticus found in hot springs' }, PASSAGE)).toMatch(/quote/);
  });
  it('rejects a cloze whose answer is not in the passage', () => {
    expect(validateItem({ ...baseGen, type: 'cloze', prompt: 'x ____', answer: 'Pfu' }, PASSAGE)).toMatch(/not in passage/);
  });
  it('checks mcq structure', () => {
    expect(validateItem({ ...baseGen, type: 'mcq', prompt: 'q', options: ['a', 'b', 'c'], correct_index: 0 }, PASSAGE)).toMatch(/4 options/);
    expect(validateItem({ ...baseGen, type: 'mcq', prompt: 'q', options: ['a', 'b', 'c', 'd'], correct_index: 5 }, PASSAGE)).toMatch(/range/);
  });
  it('rejects a multiple choice with options of noticeably uneven length, whichever option is long', () => {
    const opts = ['It is heat-stable so survives repeated 95 °C denaturation steps', 'It copies DNA faster', 'It needs no primers', 'It proofreads its errors'];
    expect(uneven(opts)).toBe(true);
    expect(validateItem({ ...baseGen, type: 'mcq', prompt: 'Why is Taq used in PCR?', options: opts, correct_index: 0 }, PASSAGE)).toMatch(/uneven/);
    // a long distractor is caught too, not just a long right answer
    expect(uneven(['It copies DNA faster', 'It is heat-stable so survives repeated 95 °C denaturation steps', 'It needs no primers', 'It proofreads its errors'])).toBe(true);
    // similar lengths pass, and so do short options a few letters apart
    expect(uneven(['It survives 95 °C denaturation', 'It copies DNA much faster', 'It needs no primers at all', 'It proofreads every error'])).toBe(false);
    expect(uneven(['Denaturation', 'Helicase', 'Primase', 'Ligase'])).toBe(false);
  });
});

function item(p: Partial<Item>): Item {
  return {
    id: 'it' + Math.random(), moduleId: 'M', iloIds: ['A-01'], type: 'cloze', level: 1, transfer: false, prompt: 'p', options: [],
    correctIndex: 0, distractorWhy: [], answer: 'denaturation', acceptedAnswers: ['denaturing'], steps: ['a', 'b', 'c', 'd'],
    explanation: '', rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
    source: { chunkId: 'c', fileName: 'L1.pdf', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' },
    cacheKey: '', model: '', createdAt: 0, status: 'active', card: newCard(), seenCount: 0, ...p,
  };
}

describe('local marking', () => {
  it('accepts exact, synonym and near-miss spellings', () => {
    const it1 = item({});
    expect(markCloze(it1, 'Denaturation').score).toBe(1);
    expect(markCloze(it1, 'denaturing').score).toBe(1);
    expect(markCloze(it1, 'denaturaton').score).toBe(1);
    expect(markCloze(it1, 'annealing').score).toBe(0);
  });
  it('does not take another term for a spelling slip', () => {
    const score = (answer: string, typed: string) => markCloze(item({ answer, acceptedAnswers: [] }), typed).score;
    for (const [answer, typed] of [
      ['hemizygous', 'homozygous'], ['endonuclease', 'exonuclease'], ['endoribonuclease', 'exoribonuclease'], ["3' untranslated region", "5' untranslated region"],
      ["3' untranslated region", "3' translated region"], ["5' cap", "3' cap"], ['RNA polymerase II', 'RNA polymerase I'], ['eIF4E', 'eIF4G'], ['expression', 'repression'],
      ['hypermethylated', 'hypomethylated'], ['intergenic', 'intragenic'], ['paracentric', 'pericentric'], ['hydrophilic', 'hydrophobic'], ['nucleotide', 'nucleoside'],
    ]) expect(score(answer, typed), typed).toBe(0);
    for (const [answer, typed] of [
      ['hemizygous', 'hemizygus'], ['endonuclease', 'endonuclase'], ["3' untranslated region", "3' untranslatd region"], ['RNA polymerase II', 'RNA polymerse II'],
      ['mutations', 'mutation'], ['homology-directed repair', 'homology directed repair'], ['hybridisation', 'hybridization'],
    ]) expect(score(answer, typed), typed).toBe(1);
  });
  it('gives partial credit for order', () => {
    const it1 = item({ type: 'order' });
    expect(markOrder(it1, ['a', 'b', 'c', 'd']).score).toBe(1);
    const partial = markOrder(it1, ['a', 'b', 'd', 'c']).score;
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(1);
  });
});

describe('session selection', () => {
  it('every 4th question is a waiting exam-style one, even with overdue reviews; questions with no ILO can be picked', () => {
    const overdue = (id: string, ilo: string) => item({ id, iloIds: [ilo], seenCount: 2, card: { ...newCard(new Date(0)), state: 2, due: new Date(0), last_review: new Date(0), stability: 1 } as any });
    const due = ['d1', 'd2', 'd3', 'd4', 'd5'].map((id, k) => overdue(id, `D-0${k}`));
    const ev = item({ id: 'ev', iloIds: ['E-01'], type: 'short', evidence: true });
    const paperQ = item({ id: 'pp', iloIds: [], type: 'multi', paper: { id: 'p', label: 'GEN 2025 Q1', figs: [] } });
    const fileOf = (i: Item) => i.id;
    // 3 served so far: the next one is the 4th
    expect(selectNext([...due, ev], { served: ['x1', 'x2', 'x3'], retry: [] }, {}, fileOf)?.id).toBe('ev');
    // other slots still go to overdue reviews
    expect(selectNext([...due, ev], { served: ['x1'], retry: [] }, {}, fileOf)?.id).toMatch(/^d/);
    expect(selectNext([...due, paperQ], { served: ['x1', 'x2', 'x3'], retry: [] }, {}, fileOf)?.id).toBe('pp');
  });
  it('the backlog (due before today) comes before reviews that fell due today', () => {
    const now = new Date(2026, 11, 8, 15);
    const at = (id: string, due: Date) => item({ id, iloIds: [id], seenCount: 2, card: { ...newCard(due), state: 2, due, last_review: new Date(due.getTime() - 864e5 * 20), stability: 30 } as any });
    const today = ['t1', 't2', 't3'].map((id) => at(id, new Date(2026, 11, 8, 9)));
    const old = at('old', new Date(2026, 11, 7, 20));
    expect(selectNext([...today, old], { served: ['x1'], retry: [] }, {}, (i) => i.id, now)?.id).toBe('old');
  });
  it('interleaves ILOs rather than blocking', () => {
    const a1 = item({ id: 'a1', iloIds: ['A-01'] });
    const a2 = item({ id: 'a2', iloIds: ['A-01'] });
    const b1 = item({ id: 'b1', iloIds: ['A-02'], source: { ...a1.source, fileName: 'L2.pdf' } });
    const next = selectNext([a1, a2, b1], { served: ['a1'], retry: [] }, { 'A-01': 0, 'A-02': 0 }, (i) => i.source.fileName);
    expect(next?.id).toBe('b1');
  });
  it('brings a wrong answer back after a gap', () => {
    const items = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6'].map((id, k) => item({ id, iloIds: [`A-0${k}`] }));
    const next = selectNext(items, { served: ['x1', 'x2', 'x3', 'x4', 'x5'], retry: [{ itemId: 'x1', after: 5 }] }, {}, (i) => i.source.fileName);
    expect(next?.id).toBe('x1');
  });
});

describe('pricing', () => {
  it('prices haiku far below opus', () => {
    const u = { input_tokens: 1000, output_tokens: 1000 };
    expect(costGBP('claude-haiku-5-5', u)).toBeLessThan(costGBP('claude-opus-5-5', u) / 30);
  });
  it('treats unknown models as expensive', () => {
    // Haiku: five times the rate once the whole prompt, cached part included, passes 100,000 tokens
    const haiku = (input: number, cached: number) => costGBP('claude-haiku-5-5', { input_tokens: input, output_tokens: 1000, cache_read_input_tokens: cached });
    expect(haiku(20_000, 80_000)).toBeCloseTo((0.002 + 0.0005 + 0.0008) * 0.8, 8);
    expect(haiku(20_000, 80_001) / haiku(20_000, 80_000)).toBeCloseTo(5, 3);
    expect(costGBP('claude-sonnet-5-6', { input_tokens: 1e6, output_tokens: 1e6 })).toBe(costGBP('claude-sonnet-5-5', { input_tokens: 1e6, output_tokens: 1e6 })); // not the dearest row, which unknown models get
    expect(costGBP('mystery', { input_tokens: 1e6, output_tokens: 0 })).toBeGreaterThanOrEqual(8);
  });
});

import { computeGame, dayKey, levelFor as gameLevel, xpForAttempt } from '../src/engine/game';
import { CONF_PROB } from '../src/engine/mastery';

describe('game layer', () => {
  it('rewards honest confidence: expected calibration XP peaks at your true belief', () => {
    // If you truly believe you're right with probability q, which reported confidence maximises expected XP?
    for (const [q, honest] of [[0.25, 1], [0.5, 2], [0.75, 3], [0.95, 4]] as const) {
      const expected = (c: 1 | 2 | 3 | 4) => {
        const right = xpForAttempt(att({ confidence: c, score: 1, response: 'r' })).parts.find((p) => p.label === 'Honest confidence')!.xp;
        const wrong = xpForAttempt(att({ confidence: c, score: 0, response: 'r' })).parts.find((p) => p.label === 'Honest confidence')!.xp;
        return q * right + (1 - q) * wrong;
      };
      const best = ([1, 2, 3, 4] as const).reduce((b, c) => (expected(c) > expected(b) ? c : b), 1 as 1 | 2 | 3 | 4);
      expect(best).toBe(honest);
      expect(CONF_PROB[best]).toBeCloseTo(q, 1);
    }
  });
  it('pays the same for a guess as for Submit, and leaves the XP of older rated answers alone', () => {
    const now = (confidence: 2 | 3, score: number) => xpForAttempt(att({ unrated: true, confidence, score, response: 'r' })).total;
    expect(now(2, 1)).toBe(now(3, 1));
    expect(now(2, 0)).toBe(now(3, 0));
    expect(now(3, 1)).toBeGreaterThan(now(3, 0));
    expect(xpForAttempt(att({ confidence: 4, score: 1, response: 'r' })).total).toBe(40); // 10 new + 10 correct + 20 honest
  });
  it('gives more XP for new questions than repeats', () => {
    expect(xpForAttempt(att({ firstExposure: true })).total).toBeGreaterThan(xpForAttempt(att({ firstExposure: false })).total);
  });
  it('still rewards trying first ("I don\'t know")', () => {
    expect(xpForAttempt(att({ response: '', score: 0 })).total).toBeGreaterThan(0);
  });
  it('has rising level thresholds', () => {
    expect(gameLevel(0).level).toBe(1);
    expect(gameLevel(99).level).toBe(1);
    expect(gameLevel(100).level).toBe(2);
    expect(gameLevel(300).level).toBe(3);
    expect(gameLevel(300).title).toBe('Gene');
  });
  it('keeps the daily target bonus at 100 XP without changing past XP totals', () => {
    const now = new Date('2026-12-19T12:00:00').getTime();
    const before = computeGame([], [], now).xp;
    const after = computeGame([], [], now, [], [dayKey(now)]).xp;
    expect(after - before).toBe(100);
  });
  it('adds essay XP without a streak boost and counts it as a study day, not a graded answer', () => {
    const now = new Date('2026-11-24T12:00:00').getTime();
    const g = computeGame([], [], now, [], [], [{ at: now, xp: 100 }]);
    expect(g.xp).toBe(100); expect(g.todayXp).toBe(100); expect(g.boostXpToday).toBe(0);
    expect(g.studiedToday).toBe(true); expect(g.answeredToday).toBe(0);
  });
  it('derives streak, quests and badges from history', () => {
    const now = new Date('2026-11-24T12:00:00').getTime();
    const day = 86400000;
    const sessions = [0, 1, 2].map((d) => ({ id: 's' + d, moduleId: 'M', startedAt: now - d * day, endedAt: now - d * day + 600000, attemptIds: ['x'], masteryBefore: {} }));
    const attempts = Array.from({ length: 6 }, (_, i) => att({ at: now - 1000 * (10 - i), sessionId: 's0', response: 'r', itemId: 'i' + i }));
    const g = computeGame(attempts, sessions, now);
    expect(g.streak).toBe(3);
    expect(g.quests).toHaveLength(3);
    expect(g.badges.find((b) => b.id === 'run5')!.earned).toBe(true);
    expect(g.badges.find((b) => b.id === 'streak3')!.earned).toBe(true);
    expect(g.xp).toBeGreaterThan(0);
  });
});

describe('help chat hints', () => {
  it('a correct answer after a hint is scheduled sooner', () => {
    expect(gradeFor(1, 4, true)).toBe(Rating.Hard);
    expect(gradeFor(0, 4, true)).toBe(Rating.Again);
  });
  it('hinted answers count as half evidence', () => {
    const clean = Array.from({ length: 4 }, () => att({}));
    const hinted = Array.from({ length: 4 }, () => att({ hinted: true }));
    expect(estimateMastery(hinted, new Map()).value).toBeLessThan(estimateMastery(clean, new Map()).value);
  });
  it('the prompt tells the helper not to reveal answers before the student has answered', async () => {
    const { tutorUser, TUTOR_SYSTEM, VISUAL_RULES } = await import('../src/ai/prompts');
    const before = tutorUser({ ilo: 'x', passage: 'p', where: 'w', question: 'q', options: [], answered: false, studentAnswer: '', correctAnswer: 'SECRET', history: [], message: 'what is it?' });
    expect(before).not.toContain('SECRET');
    expect(before).toContain('NOT answered');
    expect(TUTOR_SYSTEM).toMatch(/never state/i);
    expect(TUTOR_SYSTEM).toContain(VISUAL_RULES);
  });
});

describe('stuck points', () => {
  const a = (n: number, itemId: string, score: number, extra: Partial<Attempt> = {}) => ({ id: `s${n}`, itemId, at: n, score, ...extra }) as Attempt;
  const miss = (ids: string[], start = 1) => ids.map((id, k) => a(start + k, id, 0));
  it('is stuck at 3 misses since the last right answer, summed over the point', () => {
    const [x, y] = [item({ id: 'x', point: 'P' }), item({ id: 'y', point: 'P' })];
    const s = stuckPoints([x, y], miss(['x', 'x', 'y']));
    expect(s.get('P')).toEqual(new Map([['x', 2], ['y', 1]]));
    expect(stuckPoints([x, y], miss(['x', 'x'])).size).toBe(0);
  });
  it('a right answer resets it; a disputed miss and an elaboration do not count', () => {
    const x = item({ id: 'x' });
    expect(stuckPoints([x], [...miss(['x', 'x']), a(3, 'x', 1), ...miss(['x', 'x'], 4)]).size).toBe(0);
    expect(stuckPoints([x], [...miss(['x', 'x']), a(3, 'x', 0, { disputed: true }), a(4, 'x', 1, { elaboration: true })]).size).toBe(0);
  });
  it('60% or better is not a miss', () => {
    const x = item({ id: 'x' });
    expect(stuckPoints([x], [1, 2, 3].map((n) => a(n, 'x', 0.6))).size).toBe(0);
    expect(stuckPoints([x], [1, 2, 3].map((n) => a(n, 'x', 0.59))).size).toBe(1);
  });
  it('counts misses on a retired older version', () => {
    const x = item({ id: 'x', mergedFrom: ['old'] });
    expect(stuckPoints([x], miss(['old', 'old', 'x'])).get('x')?.get('x')).toBe(3);
  });
  it('selectNext asks the least-missed question of a stuck point even if it was seen more', () => {
    const answered = { ...newCard(), state: 2, due: new Date(0), last_review: new Date(0), stability: 1 } as any;
    const [x, y] = [item({ id: 'x', point: 'P', seenCount: 1, card: answered }), item({ id: 'y', point: 'P', seenCount: 5, card: answered })];
    const stuck = new Map([['P', new Map([['x', 3], ['y', 0]])]]);
    expect(selectNext([x, y], { served: [], retry: [] }, {}, (i) => i.id, new Date(), new Map(), stuck)?.id).toBe('y');
    expect(selectNext([x, y], { served: [], retry: [] }, {}, (i) => i.id)?.id).toBe('x');
    // a stuck point's pending retry is skipped in favour of its least-missed question
    expect(selectNext([x, y], { served: ['a', 'b', 'c', 'd', 'e'], retry: [{ itemId: 'x', after: 5 }] }, {}, (i) => i.id, new Date(), new Map(), stuck)?.id).toBe('y');
  });
});
