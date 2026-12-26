import { describe, expect, it } from 'vitest';
import { blindSpots, calibrationCurve } from '../src/engine/mastery';
import type { Attempt, Confidence } from '../src/types';

const att = (n: number, ilo: string, confidence: Confidence, score: number, extra: Partial<Attempt> = {}): Attempt => ({
  id: `a${n}`, itemId: `i${n}`, moduleId: 'M', iloIds: [ilo], sessionId: 's', at: n, confidence, response: 'r', score,
  firstExposure: true, transfer: false, level: 1, durationMs: 1, mark: { by: 'auto', score }, ...extra,
});

describe('calibration', () => {
  it('shows how often each confidence level was right, leaving out disputed answers', () => {
    const a = [att(1, 'A', 4, 1), att(2, 'A', 4, 0), att(3, 'A', 4, 1), att(4, 'A', 4, 1), att(5, 'B', 1, 0), att(6, 'B', 4, 0, { disputed: true })];
    const c = calibrationCurve(a);
    expect(c.map((b) => b.conf)).toEqual([1, 4]);
    expect(c[1]).toMatchObject({ n: 4, right: 0.75, said: 0.95 });
  });
  it('flags outcomes answered "sure" but often wrong, worst first', () => {
    const a = [
      ...[1, 2, 3].map((n) => att(n, 'A', 4, 0)), // sure and always wrong
      ...[4, 5, 6, 7].map((n) => att(n, 'B', 3, n === 4 ? 0 : 1)), // 1 in 4 wrong: fine
      ...[8, 9, 10].map((n) => att(n, 'C', 3, n === 8 ? 1 : 0)), // 2 in 3 wrong
      att(11, 'D', 4, 0), // too few
      ...[12, 13, 14].map((n) => att(n, 'E', 1, 0)), // wrong but said so: not a blind spot
    ];
    expect(blindSpots(a, ['A', 'B', 'C', 'D', 'E']).map((x) => x.iloId)).toEqual(['A', 'C']);
  });
});

import { lectureWrapped } from '../src/learn/wrapped';
import { newCard } from '../src/engine/scheduler';
import type { Item, LearnSection } from '../src/types';

describe('lecture wrapped', () => {
  const item = (id: string, pointIndex: number, extra: Partial<Item> = {}): Item => ({
    id, moduleId: 'M', iloIds: ['A'], type: 'mcq', level: 1, transfer: false, prompt: 'Q ' + id, options: ['right', 'wrong', 'x', 'y'], correctIndex: 0,
    distractorWhy: [], answer: '', acceptedAnswers: [], steps: [], explanation: '', rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
    source: { chunkId: 'c', fileName: 'f', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' }, cacheKey: id, model: 'm', createdAt: 0,
    status: 'active', card: newCard(), seenCount: 1, kind: 'point', pointIndex, ...extra,
  });
  const sec: LearnSection = {
    id: 'S', moduleId: 'M', lectureId: 'L', iloId: 'A', order: 0, title: 'PCR', intro: '', chunkIds: [], itemIds: ['q1', 'q2', 'q3'], updatedAt: 0,
    visual: { kind: 'none', title: '', columns: [], items: [] },
    points: [{ text: 'Denature', quote: '', chunkId: 'c', label: 'Denaturation' }, { text: 'Anneal', quote: '', chunkId: 'c', label: 'Annealing' }],
  };
  it('finds the toughest step and a mistake you later got right', () => {
    const items = new Map([item('q1', 0), item('q2', 1), item('q3', 1, { status: 'retired' })].map((i) => [i.id, i]));
    const a = [
      att(1, 'A', 4, 1, { itemId: 'q1', response: 'right' }),
      att(2, 'A', 4, 0, { itemId: 'q2', response: 'wrong' }),
      att(3, 'A', 3, 0, { itemId: 'q2', response: 'wrong' }),
      att(4, 'A', 3, 1, { itemId: 'q2', response: 'right' }),
    ];
    const w = lectureWrapped([sec], items, a);
    expect(w.questions).toBe(2); // the retired one is left out
    expect(w.hardest).toMatchObject({ label: 'Annealing', misses: 2 });
    expect(w.beaten).toMatchObject({ prompt: 'Q q2', was: 'wrong', answer: 'right' });
    expect(w.firstTry).toBe(0.5);
  });
});

import { explainMode } from '../src/engine/marking';
import { conceptGraph } from '../src/learn/map';
import type { Chunk, Ilo, Lecture } from '../src/types';

describe('concept map', () => {
  const ilo = (id: string, order: number): Ilo => ({ id, moduleId: 'M', text: 'about ' + id, lecture: '', order });
  const lec = (n: number, iloIds: string[]): Lecture => ({ id: 'M-L' + n, moduleId: 'M', number: n, title: '', fileIds: [], iloIds, updatedAt: 0 });
  const chunk = (n: number, iloIds: string[]): Chunk => ({ id: 'c' + n, moduleId: 'M', fileId: 'f', fileName: 'f', locator: { kind: 'page', page: n }, text: '', hash: '', ocr: false, iloIds, mappedBy: 'ai', status: 'active', updatedAt: 0 });
  it('puts ILOs in lecture columns and joins ones that share 2+ passages or feed a module-wide ILO', () => {
    const g = conceptGraph(
      [ilo('A', 0), ilo('B', 1), ilo('C', 2), ilo('D', 3)],
      [lec(2, ['C']), lec(1, ['A', 'B'])],
      [chunk(1, ['A', 'C']), chunk(2, ['A', 'C']), chunk(3, ['A', 'B'])],
      [{ id: 's', moduleId: 'M', lectureId: 'M-L1', iloId: 'B', order: 0, title: '', intro: '', points: [], chunkIds: [], itemIds: [], updatedAt: 0, visual: { kind: 'none', title: '', columns: [], items: [] }, aims: ['M-M1'] }],
      [{ id: 'M-M1', text: 'big aim' }] as any,
    );
    expect(g.cols).toEqual(['L1', 'L2', 'Unplaced']);
    expect(g.nodes.find((n) => n.id === 'C')).toMatchObject({ col: 1, row: 0 });
    expect(g.nodes.find((n) => n.id === 'D')).toMatchObject({ col: 2 });
    expect(g.edges).toEqual(expect.arrayContaining([{ a: 'B', b: 'M-M1', kind: 'aim', weight: 1 }, { a: 'A', b: 'C', kind: 'shared', weight: 2 }]));
    expect(g.edges.some((e) => e.a === 'A' && e.b === 'B')).toBe(false); // only 1 shared passage
  });
});

import { confusablePairs } from '../src/engine/confusion';
import { selectNext } from '../src/engine/session';

describe('confusable ILOs', () => {
  const q = (id: string, ilo: string, extra: Partial<Item> = {}): Item => ({
    id, moduleId: 'M', iloIds: [ilo], type: 'cloze', level: 1, transfer: false, prompt: 'p ' + id, options: [], correctIndex: 0,
    distractorWhy: [], answer: '', acceptedAnswers: [], steps: [], explanation: '', rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
    source: { chunkId: 'c', fileName: 'f-' + ilo, locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' }, cacheKey: id, model: 'm', createdAt: 0,
    status: 'active', card: newCard(), seenCount: 0, ...extra,
  });
  const items = [
    q('a1', 'A', { answer: 'ligase', prompt: 'Which enzyme seals the backbone?' }),
    q('b1', 'B', { answer: 'polymerase', prompt: 'Which enzyme copies the template?' }),
    q('b2', 'B', { answer: 'primer' }),
    q('c1', 'C', { answer: 'agarose' }),
  ];
  it('finds a pair after two slips where you gave the other ILO’s answer', () => {
    const one = [att(1, 'A', 3, 0, { itemId: 'a1', response: 'polymerase' })];
    expect(confusablePairs(one, items).size).toBe(0);
    const two = [...one, att(2, 'B', 3, 0, { itemId: 'b1', response: 'Ligase' })];
    const p = confusablePairs(two, items);
    expect([...(p.get('A') ?? [])]).toEqual(['B']);
    expect([...(p.get('B') ?? [])]).toEqual(['A']);
  });
  it('mixed review asks the confusable ILO straight after', () => {
    const pairs = new Map([['A', new Set(['B'])], ['B', new Set(['A'])]]);
    const pool = [items[0], items[2], items[3]];
    const withPairs = selectNext(pool, { served: ['a1'], retry: [] }, { A: 0.5, B: 0.9, C: 0.1 }, (i) => i.source.fileName, new Date(), pairs);
    const without = selectNext(pool, { served: ['a1'], retry: [] }, { A: 0.5, B: 0.9, C: 0.1 }, (i) => i.source.fileName);
    expect(without?.id).toBe('c1'); // weakest ILO first normally
    expect(withPairs?.id).toBe('b2');
  });
});

import { classOf, essayRecs, essayStatus, essayXp, pickRetry, weighted, type EssayTry } from '../src/engine/essay';

describe('lecture essays', () => {
  const t = (lectureId: string, pct: number, at: number, counts = true, best = pct): EssayTry => ({ at, upd: at, lectureId, moduleId: 'M', n: 0, answers: [], mark: { pct, parts: [], feedback: '', gaps: [] }, best, counts });
  it.each([[39, 'fail'], [40, 'third'], [49, 'third'], [50, '2:2'], [59, '2:2'], [60, '2:1'], [69, '2:1'], [70, 'first'], [79, 'first'], [80, 'high first']] as const)('classifies %i as %s', (pct, cls) => expect(classOf(pct)).toBe(cls));
  it('weights parts and ignores practice in recommendations', () => {
    expect(weighted([{ weight: 25 }, { weight: 75 }], [{ pct: 80 }, { pct: 60 }])).toBe(65);
    expect(essayRecs([t('L', 39, 1), t('L', 99, 2, false)]).get('L')).toMatchObject({ best: 39, tries: 1 });
  });
  it('practice has no XP or effect on retry status', () => {
    const tries = [t('L', 30, 1), t('L', 99, 2, false)];
    expect(essayStatus(essayRecs(tries).get('L'), false)).toBe('wait');
    expect(essayXp(tries).map((x) => x.xp)).toEqual([20, 0]);
  });
  it('retry XP pays only the increase and a dispute never lowers the reward', () => {
    const tries = [t('L', 55, 1), t('L', 67, 2), t('L', 49, 3, true, 67)];
    expect(essayXp(tries).map((x) => x.xp)).toEqual([100, 0, 0]);
    expect(essayXp([tries[0], t('L', 75, 2)]).map((x) => x.xp)).toEqual([100, 50]);
  });
  it('picks a written retry once each day and ignores a miss from today', () => {
    const now = new Date(2026, 11, 4, 15).getTime(), day = 86_400_000;
    const recs = essayRecs([t('A', 40, now - day), t('B', 40, now - day + 3000)]), written = new Set(['essay:q:A:1', 'essay:q:B:1']);
    const lectures = [{ id: 'A' }, { id: 'B' }], picked = pickRetry(recs, written, lectures, now);
    expect(picked).toBeTruthy(); expect(pickRetry(recs, written, lectures, now + 1000)).toBe(picked);
    // one missed on a later day waits for the next pick
    const later = essayRecs([t('A', 40, now - 3 * day), t('B', 40, now - 3 * day + 5000), t('C', 40, now - day)]), all = [...lectures, { id: 'C' }], withC = new Set([...written, 'essay:q:C:1']);
    expect(pickRetry(later, withC, all, now)).toBe(pickRetry(essayRecs([t('A', 40, now - 3 * day), t('B', 40, now - 3 * day + 5000)]), withC, all, now));
    // random among those missed: the time of the last retry reshuffles them, so it isn't simply the first
    const firstWins = [...Array(20).keys()].filter((i) => pickRetry(essayRecs([t('Z', 30, now - 9 * day), t('Z', 60, now - day + i * 60_000), t('A', 40, now - 3 * day), t('B', 40, now - 2 * day)]), written, lectures, now) === 'A').length;
    expect(firstWins).toBeGreaterThan(0); expect(firstWins).toBeLessThan(20);
    // one a day: nothing more on the day of a retry, whatever it scored
    expect(pickRetry(essayRecs([t('A', 30, now - 3 * day), t('A', 45, now - 60_000), t('B', 40, now - 3 * day)]), new Set([...written, 'essay:q:A:2']), lectures, now)).toBeUndefined();
    expect(pickRetry(essayRecs([t('A', 40, now)]), written, lectures, now)).toBeUndefined();
    expect(pickRetry(recs, new Set(), lectures, now)).toBeUndefined();
  });
});

import { emptySnapshot, kvWinner, mergeSnapshots } from '../src/sync/merge';

describe('essay try sync', () => {
  it('keeps the disputed copy and separate tries from both devices', () => {
    const old = { key: 'essay:try:L:1', value: { at: 1, upd: 1, best: 54 } };
    const disputed = { key: 'essay:try:L:1', value: { at: 1, upd: 2, best: 62 } };
    expect(kvWinner(old, disputed)).toBe(disputed); expect(kvWinner(disputed, old)).toBe(disputed);
    const a = emptySnapshot(), b = emptySnapshot();
    a.stores.kv = [old]; b.stores.kv = [{ key: 'essay:try:L:2', value: { at: 2, upd: 2 } }];
    expect(mergeSnapshots(a, b).stores.kv.map((x) => x.key).sort()).toEqual(['essay:try:L:1', 'essay:try:L:2']);
  });
});

import { isNightAt } from '../src/valley/sun';

describe('night (London sunset to sunrise)', () => {
  const utc = (s: string) => new Date(s).getTime();
  it('matches published London times to within a few minutes', () => {
    // 4 Dec 2026: sunrise about 07:50, sunset about 15:53 (GMT)
    expect(isNightAt(utc('2026-12-04T07:40:00Z'))).toBe(true);
    expect(isNightAt(utc('2026-12-04T08:00:00Z'))).toBe(false);
    expect(isNightAt(utc('2026-12-04T15:45:00Z'))).toBe(false);
    expect(isNightAt(utc('2026-12-04T16:02:00Z'))).toBe(true);
    // 21 Jun 2027: sunrise about 04:43 BST (03:43Z), sunset about 21:21 BST (20:21Z)
    expect(isNightAt(utc('2027-06-21T03:30:00Z'))).toBe(true);
    expect(isNightAt(utc('2027-06-21T04:00:00Z'))).toBe(false);
    expect(isNightAt(utc('2027-06-21T20:10:00Z'))).toBe(false);
    expect(isNightAt(utc('2027-06-21T20:35:00Z'))).toBe(true);
  });
});

import { fieldNotes, weatherFrom } from '../src/valley/extras';
import { latestScores } from '../src/learn/progress';

describe('valley weather and field notes', () => {
  const card = (due: Date) => ({ ...newCard(), due, state: 2 as const /* Review: a card you have seen */ });
  const it3 = (id: string, seen: number, due: Date, extra: Partial<Item> = {}): Item => ({
    id, moduleId: 'M', iloIds: ['A'], type: 'cloze', level: 1, transfer: false, prompt: id, options: [], correctIndex: 0, distractorWhy: [], answer: 'x',
    acceptedAnswers: [], steps: [], explanation: '', rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
    source: { chunkId: 'c', fileName: 'f', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' }, cacheKey: id, model: 'm', createdAt: 0,
    status: 'active', card: card(due), seenCount: seen, kind: 'point', pointIndex: 0, ...extra,
  });
  it('gets stormier as overdue reviews pile up (unseen questions don’t count)', () => {
    const now = new Date(2026, 11, 4);
    const past = new Date(2026, 11, 1), future = new Date(2026, 11, 9);
    const make = (n: number) => Array.from({ length: n }, (_, k) => it3('d' + k, 1, past));
    expect(weatherFrom([...make(10), it3('new', 0, past), it3('later', 1, future)], 0, now)).toEqual({ due: 10, missed: 0, level: 0 });
    expect(weatherFrom(make(11), 0, now).level).toBe(1);
    expect(weatherFrom(make(31), 0, now).level).toBe(2);
    expect(weatherFrom(make(61), 0, now).level).toBe(3);
    expect(weatherFrom(make(0), 1, now).level).toBe(1);
    expect(weatherFrom(make(0), 5, now).level).toBe(3);
    expect(weatherFrom(make(31), 1, now).level).toBe(2);
  });
  it('leaves a field note for every 10 finished sections, remembering them', () => {
    const items: Item[] = [];
    const secs: LearnSection[] = [];
    const answers: Attempt[] = [];
    for (let k = 0; k < 21; k++) {
      items.push(it3('q' + k, 1, new Date()));
      secs.push({ id: 'S' + k, moduleId: 'M', lectureId: 'L', iloId: 'A', order: k, title: 'Topic ' + k, intro: '', chunkIds: [], itemIds: ['q' + k], updatedAt: 0,
        seenAt: 1, visual: { kind: 'none', title: '', columns: [], items: [] }, points: [{ text: 't', quote: '', chunkId: 'c', label: 'Step' }] });
      answers.push(att(100 + k, 'A', 3, 1, { itemId: 'q' + k, at: new Date(2026, 10, 1 + k).getTime() }));
    }
    const s = fieldNotes(secs, new Map(items.map((i) => [i.id, i])), answers, latestScores(answers));
    expect(s).toHaveLength(2);
    expect(s[0].memory).toContain('From 1 Nov: Topic 0, Topic 1, Topic 2 and 7 more. 10 answers, 100% right.');
    expect(s[1].memory).toContain('Topic 10');
  });
});

describe('explainMode', () => {
  it('only cloze explains automatically; MCQ-style answers use the button; short and number never call', () => {
    for (const t of ['mcq', 'multi', 'order'] as const) expect(explainMode(t, 0)).toBe('button');
    expect(explainMode('cloze', 0)).toBe('auto');
    expect(explainMode('short', 0)).toBe('none');
    expect(explainMode('number', 0.5)).toBe('none');
    for (const t of ['mcq', 'multi', 'order', 'cloze', 'short', 'number'] as const) expect(explainMode(t, 1)).toBe('none');
  });
});
