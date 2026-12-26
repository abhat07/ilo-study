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

import { bossStatus, pickBoss, pickRematch } from '../src/engine/boss';

describe('boss', () => {
  const it2 = (id: string, extra: Partial<Item> = {}): Item => ({
    id, moduleId: 'M', iloIds: ['A'], type: 'cloze', level: 1, transfer: false, prompt: id, options: [], correctIndex: 0, distractorWhy: [], answer: 'x',
    acceptedAnswers: [], steps: [], explanation: '', rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
    source: { chunkId: 'c', fileName: 'f', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' }, cacheKey: id, model: 'm', createdAt: 0,
    status: 'active', card: newCard(), seenCount: 1, lectureId: 'L', ...extra,
  });
  const lec = (id: string): Lecture => ({ id, moduleId: 'M', number: 1, title: id, fileIds: [], iloIds: ['A'], updatedAt: 0 });
  const lost = (at: number, upd = at) => ({ at, upd, won: false, used: [] });
  it('picks the most-missed questions you have met, and a fresh set next time', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => it2(id));
    items.push(it2('unseen', { seenCount: 0 }));
    const misses = [att(1, 'A', 3, 0, { itemId: 'g' }), att(2, 'A', 3, 0, { itemId: 'g' }), att(3, 'A', 3, 0, { itemId: 'f' })];
    const first = pickBoss(items, misses).map((i) => i.id);
    expect(first.slice(0, 2)).toEqual(['g', 'f']);
    expect(first).toHaveLength(5);
    expect(first).not.toContain('unseen');
    const second = pickBoss(items, misses, first).map((i) => i.id);
    expect(second.slice(0, 2).every((id) => !first.includes(id))).toBe(true); // the 2 not used last time come first
    expect(second).toHaveLength(5); // topped up from last time's set
  });
  it('allows only the chosen rematch, and keeps it until fought', () => {
    const t = new Date(2026, 11, 4, 15).getTime();
    const day = 86_400_000, map = new Map([['A', lost(t - 3 * day)], ['B', lost(t - 2 * day)], ['C', lost(t - day)]]);
    const items = ['A', 'B', 'C'].flatMap((id) => Array.from({ length: 5 }, (_, n) => it2(`${id}${n}`, { lectureId: id })));
    const lectures = ['A', 'B', 'C'].map(lec), chosen = pickRematch(map, items, lectures, t)!;
    expect(['A', 'B', 'C']).toContain(chosen);
    expect(pickRematch(map, items, lectures, t + day)).toBe(chosen);
    expect(['A', 'B', 'C'].filter((id) => bossStatus(map.get(id), id === chosen) === 'ready')).toEqual([chosen]);
    map.set(chosen, { ...map.get(chosen)!, upd: t });
    expect(pickRematch(map, items, lectures, t)).toBeUndefined();
    expect(pickRematch(map, items, lectures, t + day)).not.toBeUndefined();
    map.set(chosen, { ...map.get(chosen)!, upd: t, won: true });
    expect(bossStatus(map.get(chosen), false)).toBe('won');
    expect(pickRematch(map, items, lectures, t)).toBeUndefined();
    expect(pickRematch(map, items, lectures, t + day)).not.toBe(chosen);
  });
  it('does not let a first try use or change today’s rematch slot', () => {
    const t = new Date(2026, 11, 4, 15).getTime(), day = 86_400_000;
    const map = new Map([['A', lost(t - day)]]), items = ['A', 'B'].flatMap((id) => Array.from({ length: 5 }, (_, n) => it2(`${id}${n}`, { lectureId: id })));
    const lectures = ['A', 'B'].map(lec), chosen = pickRematch(map, items, lectures, t);
    map.set('B', lost(t));
    expect(bossStatus(map.get('B'), false)).toBe('wait');
    expect(pickRematch(map, items, lectures, t)).toBe(chosen);
  });
  it('does not displace a pending pick with a later loss', () => {
    const t = new Date(2026, 11, 4, 15).getTime(), day = 86_400_000;
    const map = new Map([['A', lost(t - day)]]), items = ['A', 'B'].flatMap((id) => Array.from({ length: 5 }, (_, n) => it2(`${id}${n}`, { lectureId: id })));
    const lectures = ['A', 'B'].map(lec), chosen = pickRematch(map, items, lectures, t);
    map.set('B', lost(t + 1));
    expect(pickRematch(map, items, lectures, t + day)).toBe(chosen);
  });
  it('skips deleted lectures and lectures with fewer than five met questions', () => {
    const t = new Date(2026, 11, 4, 15).getTime(), map = new Map([['gone', lost(t - 86_400_000)], ['few', lost(t - 86_400_000)]]);
    const items = Array.from({ length: 4 }, (_, n) => it2(`few${n}`, { lectureId: 'few' }));
    expect(pickRematch(map, items, [lec('few')], t)).toBeUndefined();
  });
  it('has no rematch without records', () => {
    expect(pickRematch(new Map(), [], [], new Date(2026, 11, 4, 15).getTime())).toBeUndefined();
  });
});

import { kvWinner } from '../src/sync/merge';

describe('boss record sync', () => {
  it('keeps the latest try when two devices differ', () => {
    const lost = { key: 'reef:boss:L', value: { at: 1, upd: 1, won: false, used: [] } };
    const won = { key: 'reef:boss:L', value: { at: 1, upd: 2, won: true, used: [] } };
    expect(kvWinner(lost, won)).toBe(won);
    expect(kvWinner(won, lost)).toBe(won);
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
