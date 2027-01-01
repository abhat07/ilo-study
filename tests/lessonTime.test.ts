import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { newCard } from '../src/engine/scheduler';
import { recordAttempt, startSession } from '../src/engine/session';
import { reviewable, scheduleHistory, sharePointCards } from '../src/learn/points';
import { latestScores, lectureState, lessonSections, markRead, nextLessonStep } from '../src/learn/progress';
import { fieldNotes } from '../src/valley/extras';
import { reviewCounts } from '../src/plan/target';
import type { Attempt, Confidence, Item, LearnSection, Lecture } from '../src/types';

const DAY = 86_400_000;
const T = Date.UTC(2026, 11, 20, 12);
const item = (o: Partial<Item>): Item => ({ id: 'a', moduleId: 'M', lectureId: 'LIFE50011-L1', sectionId: 'S', iloIds: ['O1'], type: 'short', level: 2, prompt: 'p', answer: 'x', cacheKey: 'k' + o.id, status: 'active', seenCount: 0, createdAt: T, card: newCard(new Date(T)), source: { chunkId: 'c', quote: '', fileName: 'f', locator: { kind: 'page', page: 1 }, chunkHash: '' }, rubric: [], pointIndex: 0, ...o }) as Item;
const section = (itemIds: string[], o: Partial<LearnSection> = {}): LearnSection => ({ id: 'S', moduleId: 'M', lectureId: 'LIFE50011-L1', iloId: 'O1', order: 0, title: 't', intro: '', points: Array.from({ length: 6 }, (_, k) => ({ text: `step ${k}`, quote: '', chunkId: 'c' })), itemIds, chunkIds: [], updatedAt: 1, ...o }) as any;
const map = (items: Item[]) => new Map(items.map((i) => [i.id, i]));
const att = (itemId: string, score: number, o: Partial<Attempt> = {}): Attempt => ({ id: `${itemId}-${o.at ?? T}`, itemId, moduleId: 'M', iloIds: ['O1'], sessionId: 's', at: T, confidence: 3, response: 'r', score, durationMs: 1, mark: {}, ...o }) as any;
const lesson = () => [
  item({ id: 'quick', type: 'cloze' }), item({ id: 'link', kind: 'link', level: 3 }), item({ id: 'explain', pointIndex: 1 }), item({ id: 'apply', level: 3, pointIndex: 2 }),
  item({ id: 'sum', type: 'number', pointIndex: 2 }), item({ id: 'onlyLink', kind: 'link', pointIndex: 3 }),
];
const asks = (items: Item[]) => lessonSections([section(items.map((i) => i.id))], map(items))[0].itemIds;
const days = (c: Item['card'], from = Date.now()) => (new Date(c.due).getTime() - from) / DAY;

describe('one written question per subtopic, in lectures begun under that rule', () => {
  it('keeps quick questions and calculations, and the most demanding written one that is not a link-back', () => {
    expect(asks(lesson())).toEqual(['quick', 'apply', 'sum', 'onlyLink']);
    expect(asks([...lesson(), item({ id: 'loose', pointIndex: -1 })])).toContain('loose'); // in no subtopic: nothing would bring it back in review
  });
  it('keeps the one already answered, so a finished lecture stays finished when its question is retired', () => {
    const items = lesson().map((i) => ({ ...i, seenCount: ['apply', 'explain'].includes(i.id) ? 1 : 0 }));
    expect(asks(items)).toContain('apply');
    expect(asks(items.map((i) => (i.id === 'apply' ? { ...i, status: 'retired' as const } : i)))).toContain('explain');
    expect(asks(lesson().map((i) => (i.id === 'explain' ? { ...i, seenCount: 1 } : i)))).not.toContain('apply');
  });
  it('asks no other written question once the answered one was replaced by a fresh version', () => {
    const items = lesson().map((i) => (i.id === 'apply' ? { ...i, seenCount: 1, status: 'retired' as const } : i));
    const v = item({ id: 'v', level: 3, pointIndex: 2, seenCount: 1, cacheKey: 'variant|apply|1', mergedFrom: ['apply'] });
    const ids = items.map((i) => i.id);
    expect(lessonSections([section(ids)], map([...items, v]))[0].itemIds).not.toContain('explain');
    expect(lessonSections([section(ids)], map([...items, { ...v, seenCount: 0 }]))[0].itemIds).toContain('explain'); // after Start again
  });
  it('still counts finished sections for field notes', () => {
    const items = Array.from({ length: 10 }, (_, k) => [item({ id: `a${k}`, sectionId: `S${k}`, level: 3, seenCount: 1 }), item({ id: `b${k}`, sectionId: `S${k}` })]).flat();
    const secs = Array.from({ length: 10 }, (_, k) => section([`a${k}`, `b${k}`], { id: `S${k}`, readTo: 6, seenAt: 1 }));
    const attempts = secs.map((_, k) => att(`a${k}`, 1));
    expect(fieldNotes(secs, map(items), attempts, latestScores(attempts))).toHaveLength(1);
  });
});

describe('review time', () => {
  it('uses your own speed for the question each due subtopic asks next', () => {
    const now = T + 10 * DAY, card = { ...newCard(new Date(T)), state: 2, reps: 1, stability: 2, last_review: new Date(T), due: new Date(T + DAY) } as Item['card'];
    const items = [item({ id: 'w', pointIndex: 1, seenCount: 1, card }), item({ id: 'c2', type: 'cloze', pointIndex: 3, seenCount: 1, card })];
    const slow = Array.from({ length: 5 }, (_, k) => att('c2', 1, { id: 'c' + k, at: T + k, durationMs: 48_000 })); // 48 s + 12 s of feedback
    expect(reviewCounts(items, slow, now)).toMatchObject({ dueNow: 2, dueMinutes: (100 * 1.7 + 60) / 60 }); // no written speed yet: the usual 100 s, plus the wait for its mark
    // a topic with both is reviewed with its quick one
    expect(reviewCounts([...items, item({ id: 'q', type: 'cloze', pointIndex: 1, seenCount: 9, card })], slow, now).dueMinutes).toBe(2);
  });
});

describe('same-day repeats', () => {
  const items = map([item({ id: 'q' })]), sec = section(['q'], { readTo: 6, seenAt: 1 });
  const state = (score: number) => {
    const latest = latestScores([att('q', score)]);
    return { next: nextLessonStep({ section: sec, items, latest, askedThisSitting: [], reviewPool: [] }), done: lectureState({ id: 'LIFE50011-L1', moduleId: 'M', iloIds: ['O1'] } as Lecture, [sec], items, latest).done };
  };
  it('a half-right answer is done with for the lesson; a miss is asked once more', () => {
    expect(state(0.5)).toEqual({ next: null, done: true });
    expect(state(0.49)).toMatchObject({ next: { kind: 'item' }, done: false });
  });
});

describe('written answers set the review date', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  async function setup(types: Item['type'][] = ['cloze', 'short']) {
    const d = await db();
    const items = types.map((type, k) => item({ id: 'i' + k, type, pointIndex: k }));
    for (const i of items) await d.put('items', i);
    await d.put('sections', section(items.map((i) => i.id)));
    const ctx = await startSession('M');
    const answer = async (id: string, score: number, confidence: Confidence = 4) => { await recordAttempt(ctx, (await d.get('items', id))!, 'r', confidence, { by: 'auto', score }, 1); return days((await d.get('items', 'i0'))!.card); };
    return { d, answer };
  }
  it('whatever a right quick answer said, before it or after it on the same day', async () => {
    const { d, answer } = await setup();
    expect(await answer('i0', 1)).toBeLessThan(6); // on its own: "Fairly sure" at most
    const due = await answer('i1', 0.6, 3);
    expect(due).toBeLessThan(3);
    expect(await answer('i0', 1)).toBeCloseTo(due, 2);
    expect(String((await d.get('items', 'i0'))!.card.due)).toBe(String((await d.get('items', 'i1'))!.card.due));
  });
  it('a missed quick question still brings the subtopic back', async () => {
    const { answer } = await setup();
    const due = await answer('i1', 1);
    expect(due).toBeGreaterThan(6);
    expect(await answer('i0', 0)).toBeLessThan(due);
  });
  it('a subtopic with no written question is scheduled as before', async () => {
    const { answer } = await setup(['cloze', 'mcq']);
    expect(await answer('i0', 1)).toBeGreaterThan(6);
  });
  it('a schedule rebuilt after a sync counts the same answers', () => {
    const items = [item({ id: 'c', type: 'cloze', seenCount: 2 }), item({ id: 'w', pointIndex: 1, seenCount: 1, card: { ...newCard(new Date(T)), reps: 9 } })];
    const h = new Map([['c', [att('c', 1, { at: T - DAY, confidence: 4 }), att('c', 1, { at: T + 1000, confidence: 4 }), att('c', 1, { at: T + 5 * DAY, confidence: 4 })]], ['w', [att('w', 0.6)]]]);
    expect(scheduleHistory(items, h).map((a) => [a.itemId, a.at, a.confidence])).toEqual([['w', T, 3], ['c', T + 5 * DAY, 3]]);
    const [a, b] = sharePointCards(items, new Map([...h].map(([k, v]) => [k, v.slice(0, 2)])));
    expect(String(a.card.due)).toBe(String(b.card.due));
    expect(days(a.card, T)).toBeLessThan(3);
  });
  it('a held-back written question is reviewed only once its step is read and its subtopic answered', async () => {
    const d = await db();
    for (const i of lesson()) await d.put('items', i);
    await d.put('sections', section(lesson().map((i) => i.id), { readTo: 1 }));
    await d.put('lectures', { id: 'LIFE50011-L1', moduleId: 'M', number: 1, title: 'One', fileIds: [], iloIds: ['O1'], updatedAt: 1 });
    const ok = async (id: string) => (await reviewable())((await d.get('items', id))!);
    await markRead('S', 1);
    expect(await ok('explain')).toBe(false);
    await d.put('items', { ...lesson()[0], seenCount: 1 });
    expect(await ok('explain')).toBe(true);
    expect(await ok('apply')).toBe(false); // asked in the lesson first
    expect((await d.get('sections', 'S'))!.itemIds).toHaveLength(6); // nothing leaves the stored lesson
  });
});
