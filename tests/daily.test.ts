import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { computeGame } from '../src/engine/game';
import { finishPaper, logPaper, markAnswer, paperFor, paperPool, percent, paperId, pickPaper, saveAnswers, startPaper, tierOf, todaysPapers, type DailyPaper, PAPER_PREFIX } from '../src/engine/daily';
import { endOfToday, isDue, newCard } from '../src/engine/scheduler';
import { recordAttempt, selectNext, startSession } from '../src/engine/session';
import { reviewCounts } from '../src/plan/target';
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

const exam = (id: string, right = 1, over: Partial<Item> = {}) => mk(id, { status: 'exam', type: right === 1 ? 'mcq' : 'multi', options: ['a', 'b', 'c', 'd', 'e'], correctIndex: 0, correctIndices: [0, 1, 2].slice(0, right), distractorWhy: [], iloIds: [], point: 'P', ...over });
/** Something answered on the exam questions' subtopic. */
const known = (over: Partial<Item> = {}) => mk('known', { point: 'P', seenCount: 1, iloIds: [], ...over });

describe("the day's questions", () => {
  const stock = [1, 2, 3].flatMap((n) => Array.from({ length: 14 }, (_, k) => exam(`e${n}-${k}`, n, { point: undefined })));
  const paper = (ids: string[], at = Date.now() - DAY): DailyPaper => ({ at, upd: at, ids, ans: {}, ms: {} });

  it('20 different ones in the exam mix, unused ones first', () => {
    const p = pickPaper(stock, []), count = (n: number) => p.filter((i) => i.id.startsWith(`e${n}-`)).length;
    expect(new Set(p).size).toBe(20);
    expect([count(1), count(2), count(3)]).toEqual([8, 8, 4]);
    expect(pickPaper(stock, [paper(p.map((i) => i.id))]).some((i) => p.includes(i))).toBe(false);
  });

  it('one per subtopic while there are enough', () => {
    const twins = stock.map((i, k) => ({ ...i, point: 'P' + (k >> 1) }));
    expect(new Set(pickPaper(twins, []).map((i) => i.point)).size).toBe(20);
  });

  it("only that module's exam questions, on subtopics you've answered, rested for a week; review never asks them", () => {
    const items = [known(), mk('easy', { options: ['a', 'b', 'c', 'd'], seenCount: 1 }), exam('on'), exam('off', 1, { point: 'Q' }), exam('other', 1, { moduleId: 'N' }), exam('recent'), exam('rested')];
    expect(paperPool(items, () => true, [paper(['recent']), paper(['rested'], Date.now() - 8 * DAY)], 'M').map((i) => i.id)).toEqual(['on', 'rested']);
    expect(selectNext([exam('on')], { served: [], retry: [] }, {}, () => '')).toBeNull();
  });
});

describe('a paper from start to reward', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  const day = paperId(Date.now(), 'M');
  const modules = async () => { const d = await db(); for (const id of ['M', 'N']) await d.put('modules', { id, name: id, short: id, createdAt: 1 } as any); };

  it('keeps the same questions, is marked once and records each answer once, with no XP', async () => {
    await put([known(), ...Array.from({ length: 30 }, (_, k) => exam('q' + k))]);
    const p = (await startPaper('M'))!;
    expect((await startPaper('M'))!.ids).toEqual(p.ids);
    await saveAnswers(day, Object.fromEntries(p.ids.slice(0, 19).map((id, k) => [id, [k < 16 ? 0 : 1]])), {});
    const done = await finishPaper(day);
    expect(done.pct).toBe(76.3); // 16 right, 3 wrong at -1/4, 1 blank
    await saveAnswers(day, {}, {});
    expect((await finishPaper(day)).pct).toBe(76.3);
    await Promise.all([logPaper(day), logPaper(day)]); await logPaper(day);
    const rows = await (await db()).getAll('attempts');
    expect(rows).toHaveLength(20);
    expect(rows.every((a) => a.quick && a.score >= 0)).toBe(true);
    expect(computeGame(rows, []).xp).toBe(0);
    expect(Object.keys((await paperFor(day))!.ans)).toHaveLength(19);
  });

  it('leaving before you start saves nothing', async () => { await saveAnswers(day, {}, {}); expect(await paperFor(day)).toBeUndefined(); });

  it('keeps checked answers when an older tab saves different selections', async () => {
    await put([known(), ...Array.from({ length: 20 }, (_, k) => exam('q' + k))]);
    const p = (await startPaper('M'))!, [first, second] = p.ids;
    await saveAnswers(day, { [first]: [0] }, {}, [first]);
    await saveAnswers(day, { [first]: [1], [second]: [1] }, {});
    const saved = (await paperFor(day))!;
    expect(saved.checked).toEqual([first]);
    expect(saved.ans).toEqual({ [first]: [0], [second]: [1] });
  });

  it('each module has its own paper and reward, and today counts what is left', async () => {
    await modules();
    await put([known(), known({ id: 'k2', moduleId: 'N' }), ...['M', 'N'].flatMap((m) => Array.from({ length: 22 }, (_, k) => exam(m + k, 1, { moduleId: m })))]);
    const d = await db(), now = Date.now();
    await d.put('kv', { at: now - DAY }, START_KEY);
    await d.put('kv', { at: now - DAY, id: 'triceratops', how: '' }, 'valley:lec:x');
    for (const m of ['M', 'N']) expect((await startPaper(m))!.ids.every((id) => id.startsWith(m))).toBe(true);
    expect((await todaysPapers()).map((x) => [x.m.id, !!x.p])).toEqual([['M', true], ['N', true]]);
    for (const m of ['M', 'N']) {
      const id = paperId(now, m), p = (await paperFor(id))!;
      await saveAnswers(id, Object.fromEntries(p.ids.slice(0, 13).map((q) => [q, [0]])), {});
      expect((await finishPaper(id)).pct).toBe(65);
      expect((await loadValley()).toward.papers.map((x) => x.moduleId)).toEqual(m === 'M' ? ['N'] : []);
    }
    expect((await savedRewards()).filter(([k]) => k.startsWith('valley:got:paper:')).map(([k]) => k).sort()).toEqual(['M', 'N'].map((m) => `valley:got:paper:${paperId(now, m)}`));
  });

  it('too few exam questions: no paper, however many easy ones there are', async () => { await put([known(), exam('a'), ...Array.from({ length: 40 }, (_, k) => mk('e' + k, { seenCount: 1, iloIds: [] }))]); expect(await startPaper('M')).toBeUndefined(); });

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

  it('below 60% brings nothing', async () => { const { v, ids } = await after(59.9); expect([ids, v.choices]).toEqual([[], []]); });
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
