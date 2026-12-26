import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { computeGame } from '../src/engine/game';
import { pickQuick, quickCount } from '../src/engine/quick';
import { endOfToday, isDue, newCard } from '../src/engine/scheduler';
import { recordAttempt, startSession } from '../src/engine/session';
import { reviewCounts } from '../src/plan/target';
import { loadValley, savedRewards, START_KEY } from '../src/valley/state';
import type { Attempt, Item } from '../src/types';

const DAY = 86_400_000;
const card = (days: number) => ({ ...newCard(), due: new Date(Date.now() + days * DAY), last_review: new Date(Date.now() - 4 * DAY), state: 2, stability: 3, difficulty: 5, reps: 2 }) as unknown as Item['card'];
const mk = (id: string, over: Partial<Item> = {}): Item => ({
  id, moduleId: 'M', iloIds: ['I'], type: 'mcq', level: 1, transfer: false, prompt: 'p', answer: 'a', cacheKey: id, options: [], status: 'active', seenCount: 0,
  card: newCard(), source: { fileName: id }, createdAt: Date.now() - 9 * DAY, ...over,
} as unknown as Item);
const at = (itemId: string, over: Partial<Attempt> = {}): Attempt => ({ id: `${itemId}-${Math.random()}`, itemId, moduleId: 'M', iloIds: ['I'], sessionId: 's', at: Date.now() - 4 * DAY, confidence: 3, response: 'r', score: 1, firstExposure: false, transfer: false, level: 1, durationMs: 1, mark: { by: 'auto', score: 1, reasoning: '' }, ...over });
const put = async (items: Item[], attempts: Attempt[] = []) => { const d = await db(); for (const i of items) await d.put('items', i); for (const a of attempts) await d.put('attempts', a); };
const quick = async (i: Item, score: number) => recordAttempt({ ...await startSession('M'), quick: true }, i, 'r', 3, { by: 'auto', score, reasoning: '' }, 1);
const get = async (id: string) => (await (await db()).get('items', id)) as Item;
const due = (i: Item) => isDue(i.card, endOfToday());

describe('Quick and the review schedule', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  const pair = (days: number) => [mk('q', { point: 'P', card: card(days) }), mk('w', { point: 'P', type: 'short', seenCount: 2, card: card(days) })];

  it('a right answer leaves a written review due, and does not count towards the review goal', async () => {
    const [q, w] = pair(-1);
    await put([q, w], [at('w')]);
    expect((await quick(q, 1)).retry).toBe(true);
    expect((await get('w')).card).toEqual(w.card);
    const d = await db();
    expect(reviewCounts(await d.getAll('items'), await d.getAll('attempts'), Date.now())).toMatchObject({ dueNow: 1, reviewsToday: 0 });
  });

  it('a right answer clears a due point with no written question', async () => {
    await put([mk('q', { seenCount: 1, card: card(-1) })], [at('q')]);
    await quick(await get('q'), 1);
    expect(due(await get('q'))).toBe(false);
    const d = await db();
    expect(reviewCounts(await d.getAll('items'), await d.getAll('attempts'), Date.now())).toMatchObject({ dueNow: 0, reviewsToday: 1 });
  });

  it('drilling a point that is not due changes nothing', async () => {
    const q = mk('q', { seenCount: 1, card: card(5) });
    await put([q], [at('q')]);
    await quick(q, 1);
    expect((await get('q')).card).toEqual(q.card);
  });

  it('a miss brings the point back sooner, never later', async () => {
    const [q, w] = pair(20);
    await put([q, w], [at('w')]);
    await quick(q, 0);
    expect(+new Date((await get('w')).card.due)).toBeLessThan(+new Date(w.card.due));
    const [x, y] = [mk('x', { seenCount: 1, card: card(1) }), mk('y', { seenCount: 1, card: card(-1) })];
    await put([x, y], [at('x'), at('y')]);
    await quick(x, 0); await quick(y, 0);
    expect(+new Date((await get('x')).card.due)).toBeLessThanOrEqual(+new Date(x.card.due));
    expect(due(await get('y'))).toBe(true);
  });

  it('a point first met in Quick is not due the same day', async () => {
    await put([mk('q', { point: 'P' }), mk('w', { point: 'P', type: 'short' })]);
    await quick(await get('q'), 1);
    expect(due(await get('w'))).toBe(false);
  });
});

describe('Quick rewards', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });

  it('earns no XP, quests included', () => {
    const many = Array.from({ length: 60 }, (_, k) => at('q' + k, { at: Date.now(), quick: true, firstExposure: k % 2 === 0 }));
    expect(computeGame(many, []).xp).toBe(0);
  });

  it('counts only right answers, each question once a day', () => {
    const t = Date.now();
    expect(quickCount([at('a', { at: t, quick: true }), at('a', { at: t, quick: true }), at('a', { at: t - DAY, quick: true }), at('b', { at: t, quick: true, response: '', score: 0 }), at('c', { at: t })])).toBe(2);
    expect(quickCount([at('a', { at: t, quick: true, score: 0 }), at('b', { at: t, quick: true, score: 0.5 })])).toBe(0);
    expect(quickCount([at('a', { at: t, quick: true, score: 0 }), at('a', { at: t + 1, quick: true })])).toBe(1);
  });

  it('the 50th right answer brings one animal, once', async () => {
    const d = await db(), rows = Array.from({ length: 50 }, (_, k) => at('q' + k, { at: Date.now(), quick: true }));
    await d.put('kv', { at: Date.now() - DAY }, START_KEY);
    for (const a of rows.slice(1)) await d.put('attempts', a);
    const got = async () => { await loadValley(); return (await savedRewards()).filter(([k]) => k.startsWith('valley:got:quick:')); };
    expect(await got()).toHaveLength(0);
    await d.put('attempts', rows[0]);
    const first = await got();
    expect(first.map(([k]) => k)).toEqual(['valley:got:quick:1']);
    expect(first[0][1].id).not.toBe('');
    expect(await got()).toEqual(first);
  });
});

describe('what Quick asks next', () => {
  it('due points, then misses, then unseen, then repeats; never a written question', () => {
    const items = [mk('w', { type: 'short' }), mk('seen', { seenCount: 1, card: card(9) }), mk('new'), mk('miss', { seenCount: 1, card: card(9) }), mk('due', { seenCount: 1, card: card(-1) })];
    const tries = [at('seen'), at('miss', { score: 0 }), at('due')], order: string[] = [];
    for (let k = 0; k < 4; k++) { const i = pickQuick(items, tries, order)!; order.push(i.id); tries.push(at(i.id, { at: Date.now() })); }
    expect(order).toEqual(['due', 'miss', 'new', 'seen']);
  });

  it('never runs out, and asks a miss once more that day', () => {
    const items = Array.from({ length: 12 }, (_, k) => mk('q' + k)), tries: Attempt[] = [], served: string[] = [];
    for (let k = 0; k < 40; k++) { const i = pickQuick(items, tries, served)!; served.push(i.id); tries.push(at(i.id, { at: Date.now() - 1000 + k, score: k === 0 ? 0 : 1 })); }
    expect(served.slice(1, 9)).toContain(served[0]);
    expect(served.some((x, k) => x === served[k + 1])).toBe(false);
  });
});
