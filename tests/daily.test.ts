import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { computeGame } from '../src/engine/game';
import { finishPaper, logPaper, markAnswer, paperFor, paperPool, percent, pickPaper, saveAnswers, startPaper, tierOf, type DailyPaper, PAPER_PREFIX } from '../src/engine/daily';
import { endOfToday, isDue, newCard } from '../src/engine/scheduler';
import { recordAttempt, selectNext, startSession } from '../src/engine/session';
import { reviewCounts } from '../src/plan/target';
import { dayKey } from '../src/engine/streak';
import { animalFor, ANIMALS, choosePaper, countsOf, loadValley, paperOffers, savedRewards, START_KEY } from '../src/valley/state';
import type { Attempt, Item } from '../src/types';

const DAY = 86_400_000;
const card = (days: number) => ({ ...newCard(), due: new Date(Date.now() + days * DAY), last_review: new Date(Date.now() - 4 * DAY), state: 2, stability: 3, difficulty: 5, reps: 2 }) as unknown as Item['card'];
const mk = (id: string, over: Partial<Item> = {}): Item => ({
  id, moduleId: 'M', iloIds: ['I'], type: 'mcq', level: 1, transfer: false, prompt: 'p', answer: 'a', cacheKey: id, options: [], status: 'active', seenCount: 0,
  card: newCard(), source: { fileName: id }, createdAt: Date.now() - 9 * DAY, ...over,
} as unknown as Item);
const at = (itemId: string, over: Partial<Attempt> = {}): Attempt => ({ id: `${itemId}-${Math.random()}`, itemId, moduleId: 'M', iloIds: ['I'], sessionId: 's', at: Date.now() - 4 * DAY, confidence: 3, response: 'r', score: 1, firstExposure: false, transfer: false, level: 1, durationMs: 1, mark: { by: 'auto', score: 1, reasoning: '' }, ...over });
const put = async (items: Item[], attempts: Attempt[] = []) => { const d = await db(); for (const i of items) await d.put('items', i); for (const a of attempts) await d.put('attempts', a); };
const practise = async (i: Item, score: number) => recordAttempt({ ...await startSession('M'), quick: true }, i, 'r', 3, { by: 'auto', score, reasoning: '' }, 1);
const get = async (id: string) => (await (await db()).get('items', id)) as Item;
const due = (i: Item) => isDue(i.card, endOfToday());

describe('MCQ practice and the review schedule', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  const pair = (days: number) => [mk('q', { point: 'P', card: card(days) }), mk('w', { point: 'P', type: 'short', seenCount: 2, card: card(days) })];

  it('a right answer leaves a written review due, and does not count towards the review goal', async () => {
    const [q, w] = pair(-1);
    await put([q, w], [at('w')]);
    expect((await practise(q, 1)).retry).toBe(true);
    expect((await get('w')).card).toEqual(w.card);
    const d = await db();
    expect(reviewCounts(await d.getAll('items'), await d.getAll('attempts'), Date.now())).toMatchObject({ dueNow: 1, reviewsToday: 0 });
  });

  it('a right answer clears a due point with no written question', async () => {
    await put([mk('q', { seenCount: 1, card: card(-1) })], [at('q')]);
    await practise(await get('q'), 1);
    expect(due(await get('q'))).toBe(false);
    const d = await db();
    expect(reviewCounts(await d.getAll('items'), await d.getAll('attempts'), Date.now())).toMatchObject({ dueNow: 0, reviewsToday: 1 });
  });

  it('drilling a point that is not due changes nothing', async () => {
    const q = mk('q', { seenCount: 1, card: card(5) });
    await put([q], [at('q')]);
    await practise(q, 1);
    expect((await get('q')).card).toEqual(q.card);
  });

  it('a miss brings the point back sooner, never later', async () => {
    const [q, w] = pair(20);
    await put([q, w], [at('w')]);
    await practise(q, 0);
    expect(+new Date((await get('w')).card.due)).toBeLessThan(+new Date(w.card.due));
    const [x, y] = [mk('x', { seenCount: 1, card: card(1) }), mk('y', { seenCount: 1, card: card(-1) })];
    await put([x, y], [at('x'), at('y')]);
    await practise(x, 0); await practise(y, 0);
    expect(+new Date((await get('x')).card.due)).toBeLessThanOrEqual(+new Date(x.card.due));
    expect(due(await get('y'))).toBe(true);
  });

  it('a point first met in MCQ practice is not due the same day', async () => {
    await put([mk('q', { point: 'P' }), mk('w', { point: 'P', type: 'short' })]);
    await practise(await get('q'), 1);
    expect(due(await get('w'))).toBe(false);
  });
});

describe('exam marking', () => {
  const five = mk('five', { type: 'multi', options: ['a', 'b', 'c', 'd', 'e'], correctIndices: [0, 1] }), one = mk('one', { options: ['a', 'b', 'c', 'd'], correctIndex: 2 });
  const marks = (i: Item, ...p: number[]) => Math.round(markAnswer(i, p).exam * 100) / 100;

  it('gives a share for each right tick and takes one for each wrong', () => {
    expect([marks(five, 0, 1), marks(five, 0), marks(five, 0, 1, 2), marks(five, 0, 1, 2, 3), marks(five, 0, 2)]).toEqual([1, 0.5, 0.67, 0.33, 0.17]);
    expect(marks(five, 0, 1, 2, 3, 4)).toBeCloseTo(0);
    expect([marks(one, 2), marks(one, 0), marks(one, 2, 0)]).toEqual([1, -0.33, 0.67]);
  });

  it('with five options, a wrong tick costs 0.25, 0.33 or 0.5 for ONE, TWO or THREE right', () => {
    const q = (n: number) => mk('q', { type: n === 1 ? 'mcq' : 'multi', options: ['a', 'b', 'c', 'd', 'e'], correctIndex: 0, correctIndices: [0, 1, 2].slice(0, n) });
    expect([1, 2, 3].map((n) => marks(q(n), 4))).toEqual([-0.25, -0.33, -0.5]);
    for (const n of [1, 2, 3]) expect(marks(q(n), 0, 1, 2, 3, 4)).toBeCloseTo(0);
  });

  it('a blank is 0, and review never sees a mark below zero', () => {
    expect(markAnswer(five, []).exam).toBe(0);
    expect(markAnswer(five, [2])).toMatchObject({ exam: -1 / 3, mark: { score: 0 } });
    expect(markAnswer(mk('c', { type: 'cloze', acceptedAnswers: [] }), 'wrong').exam).toBe(0);
  });

  it('wrong ticks pull the total down, never below 0%', () => {
    const m = (exam: number) => ({ exam, mark: { by: 'auto', score: 0 } }) as const;
    expect(percent([m(1), m(1), m(-1 / 3), m(0)])).toBe(41.7);
    expect(percent([m(-1), m(0)])).toBe(0);
    expect([59.9, 60, 79.9, 99.9, 100].map(tierOf)).toEqual([0, 60, 70, 90, 100]);
  });
});

describe("the day's questions", () => {
  const pool = [...Array.from({ length: 60 }, (_, k) => mk('t' + k)), ...Array.from({ length: 60 }, (_, k) => mk('c' + k, { type: 'cloze' }))];
  const paper = (ids: string[], at = Date.now() - DAY): DailyPaper => ({ at, upd: at, ids, ans: {}, ms: {} });

  const exam = (id: string, right: number, over: Partial<Item> = {}) => mk(id, { status: 'exam', type: right === 1 ? 'mcq' : 'multi', options: ['a', 'b', 'c', 'd', 'e'], correctIndex: 0, correctIndices: [0, 1, 2].slice(0, right), ...over });

  it('20 different ones, all with ticks while there are enough', () => {
    const p = pickPaper(pool, [], []);
    expect(new Set(p.map((i) => i.id)).size).toBe(20);
    expect(p.every((i) => i.type === 'mcq')).toBe(true);
  });

  it('exam questions come first, in the exam mix; one already used gives way to new ones', () => {
    const stock = [1, 2, 3].flatMap((n) => Array.from({ length: 12 }, (_, k) => exam(`e${n}-${k}`, n)));
    const p = pickPaper([...pool, ...stock], [], []), count = (n: number) => p.filter((i) => i.id.startsWith(`e${n}-`)).length;
    expect([count(1), count(2), count(3)]).toEqual([8, 8, 4]);
    const next = pickPaper([...pool, ...stock], [paper(p.map((i) => i.id))], []);
    expect(next.filter((i) => i.status === 'exam').length).toBe(16); // all that were left
    expect(next.some((i) => p.includes(i))).toBe(false);
  });

  it('exam questions wait until their subtopic has been answered, and review never asks them', () => {
    const lesson = mk('l', { sectionId: 'S', pointIndex: 1, seenCount: 1 }), on = exam('on', 1, { point: 'st_S_2' }), off = exam('off', 1, { point: 'st_S_5' });
    expect(paperPool([lesson, on, off], () => true).map((i) => i.id)).toEqual(['l', 'on']);
    expect(selectNext([on], { served: [], retry: [] }, {}, () => '')).toBeNull();
  });

  it('leaves out those from recent papers while there are others', () => {
    const first = pickPaper(pool, [], []).map((i) => i.id), next = pickPaper(pool, [paper(first)], []).map((i) => i.id);
    expect(next.filter((id) => first.includes(id))).toEqual([]);
  });

  it('one per subtopic while there are enough', () => {
    const twins = pool.map((i, k) => ({ ...i, point: 'P' + (k >> 1) }));
    expect(new Set(pickPaper(twins, [], []).map((i) => i.point)).size).toBe(20);
  });
});

describe('a paper from start to reward', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  const day = dayKey(Date.now());

  it('keeps the same questions, is marked once and records each answer once, with no XP', async () => {
    await put(Array.from({ length: 30 }, (_, k) => mk('q' + k, { iloIds: [], options: ['a', 'b', 'c', 'd'], distractorWhy: [], correctIndex: 1, seenCount: 1, card: card(5) })));
    const p = (await startPaper())!;
    expect((await startPaper())!.ids).toEqual(p.ids);
    await saveAnswers(day, Object.fromEntries(p.ids.slice(0, 19).map((id, k) => [id, [k < 16 ? 1 : 0]])), {});
    const done = await finishPaper(day);
    expect(done.pct).toBe(75); // 16 right, 3 wrong at -1/3, 1 blank
    await saveAnswers(day, {}, {});
    expect((await finishPaper(day)).pct).toBe(75);
    await Promise.all([logPaper(day), logPaper(day)]); await logPaper(day);
    const rows = await (await db()).getAll('attempts');
    expect(rows).toHaveLength(20);
    expect(rows.every((a) => a.quick && a.score >= 0)).toBe(true);
    expect(computeGame(rows, []).xp).toBe(0);
    expect(Object.keys((await paperFor(day))!.ans)).toHaveLength(19);
  });

  it('leaving before you start saves nothing', async () => { await saveAnswers(day, {}, {}); expect(await paperFor(day)).toBeUndefined(); });

  it('too few questions open: no paper', async () => { await put([mk('a')]); expect(await startPaper()).toBeUndefined(); });

  const HAVE = ['triceratops', 'pteranodon'];
  /** The valley with two kinds in it, after one finished paper. */
  const after = async (pct: number, have = HAVE) => {
    const d = await db(), now = Date.now();
    await d.put('kv', { at: now - DAY }, START_KEY);
    for (const id of have) await d.put('kv', { at: now - DAY, id, how: '' }, `valley:lec:${id}`);
    await d.put('kv', { at: now, upd: now, done: now, pct, ids: [], ans: {}, ms: {} } satisfies DailyPaper, PAPER_PREFIX + day);
    const v = await loadValley(), got = async () => (await savedRewards()).filter(([k]) => k.startsWith('valley:got:paper:')).map(([, r]) => r.id);
    return { v, got, ids: await got() };
  };
  const rare = (id: string) => animalFor(id)!.rarity === 'rare';

  it('below 60% brings nothing', async () => { const { v, ids } = await after(59.9); expect([ids, v.choices, v.toward.paper]).toEqual([[], [], 'done']); });
  it('60% brings another of a kind you have, once', async () => {
    const { ids, got } = await after(60);
    expect(HAVE).toContain(ids[0]);
    await loadValley();
    expect(await got()).toEqual(ids);
  });
  it('70% offers more of what you have first', async () => {
    const { v, ids } = await after(70), offers = paperOffers(v.choices[0], countsOf(v)).map((a) => a.id);
    expect(ids).toEqual([]);
    expect(offers).toHaveLength(3);
    expect(offers.slice(0, 2).sort()).toEqual([...HAVE].sort());
  });
  it('80% brings a new kind and keeps the rare ones back', async () => { const { ids } = await after(85); expect(HAVE).not.toContain(ids[0]); expect(rare(ids[0])).toBe(false); });
  it('80% is a choice once every kind is here', async () => { const { v, ids } = await after(85, ANIMALS.map((a) => a.id)); expect([ids, v.choices.length]).toEqual([[], 1]); });
  it('90% offers three new kinds, one rare, and the choice is saved once', async () => {
    const { v, got } = await after(90), offers = paperOffers(v.choices[0], countsOf(v));
    expect(offers.filter((a) => a.rarity === 'rare')).toHaveLength(1);
    expect(offers.some((a) => HAVE.includes(a.id))).toBe(false);
    await choosePaper(v.choices[0], offers[1].id);
    await choosePaper(v.choices[0], offers[2].id);
    expect(await got()).toEqual([offers[1].id]);
    expect((await loadValley()).choices).toEqual([]);
  });
  it('100% brings a rare one and a choice', async () => { const { v, ids } = await after(100); expect(rare(ids[0])).toBe(true); expect(v.choices).toHaveLength(1); });
});
