import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { newCard } from '../src/engine/scheduler';
import { nextItem, openNext, recordAttempt, selectNext, startSession, type SessionCtx } from '../src/engine/session';
import { ideaOf, joinSubtopics, newWritten, pointOf, reviewOrder, reviewScope, scheduleHistory, unreviewed } from '../src/learn/points';
import { latestScores, lectureState, lessonSections, nextLessonStep } from '../src/learn/progress';
import { setExamDate, setUploadsComplete } from '../src/plan/store';
import { computeTarget, loadTarget, reviewCounts } from '../src/plan/target';
import type { Attempt, Item, LearnSection, Lecture } from '../src/types';

const DAY = 86_400_000, T = Date.now() - 20 * DAY;
const L: Lecture = { id: 'M-L9', moduleId: 'M', number: 9, title: 'Nine', fileIds: [], iloIds: ['O0', 'O1', 'O2', 'O3', 'O4'], updatedAt: 1 };
const item = (id: string, s: number, o: Partial<Item> = {}): Item => ({ id, moduleId: 'M', lectureId: L.id, sectionId: 'S' + s, iloIds: ['O' + s], type: 'cloze', level: 2, prompt: id, answer: 'x', cacheKey: 'k' + id, status: 'active', seenCount: 0, createdAt: T, card: newCard(new Date(T)), source: { chunkId: 'c', quote: '', fileName: 'f' + id, locator: { kind: 'page', page: 1 }, chunkHash: '' }, rubric: [], pointIndex: 0, ...o }) as Item;
const marks = (n: number) => [{ point: 'p', marks: n }] as Item['rubric'];
/** Five sections of six steps: steps 0-2 have a quick and a written question, steps 3-5 only a written one, and one written question links the section. */
const items = () => [0, 1, 2, 3, 4].flatMap((s) => [
  item(`q${s}`, s), item(`w${s}`, s, { type: 'short', pointIndex: 1 }), item(`gap${s}`, s, { type: 'short', pointIndex: 4, rubric: marks(3) }), item(`end${s}`, s, { type: 'short', pointIndex: -1, kind: 'link', rubric: marks(s === 2 ? 2 : 4) }),
]);
const sections = (readTo = 6): LearnSection[] => [0, 1, 2, 3, 4].map((s) => ({ id: 'S' + s, moduleId: 'M', lectureId: L.id, iloId: 'O' + s, order: s, title: 't', intro: '', points: Array.from({ length: 6 }, (_, k) => ({ text: `step ${k}`, quote: '', chunkId: 'c' })), itemIds: [`q${s}`, `w${s}`, `gap${s}`, `end${s}`], chunkIds: [], updatedAt: 1, readTo }) as any);
const map = (xs: Item[]) => new Map(xs.map((i) => [i.id, i]));
const asked = (xs: Item[]) => lessonSections(sections(), map(xs)).map((s) => s.itemIds);
const LESSON = [['q0', 'end0'], ['q1', 'end1'], ['q2'], ['q3', 'end3'], ['q4', 'end4']];
const att = (itemId: string, o: Partial<Attempt> = {}): Attempt => ({ id: 'a' + itemId, itemId, moduleId: 'M', iloIds: [], sessionId: 's', at: T, confidence: 3, response: 'r', score: 1, durationMs: 1, mark: {}, ...o }) as any;

describe('a written question closes a section', () => {
  it('in four of its sections at most, those with the longest question', () => expect(asked(items())).toEqual(LESSON));
  it('and the choice stays put when it, or another, is answered or retired', () => {
    expect(asked(items().map((i) => (['w0', 'end2', 'end3'].includes(i.id) ? { ...i, seenCount: 1 } : i)))).toEqual(LESSON);
    const gone = asked(items().map((i) => (i.id === 'end0' ? { ...i, seenCount: 1, status: 'retired' as const } : i)));
    expect(gone).toEqual([['q0'], ...LESSON.slice(1)]);
  });
  it('after every step is read', () => {
    const xs = items().filter((i) => i.id !== 'end0'), [sec] = lessonSections(sections(5), map(xs));
    expect(sec.itemIds).toEqual(['q0', 'gap0']); // none links the section: one on the topic with no quick question
    const next = (readTo: number) => nextLessonStep({ section: { ...sec, readTo }, items: map(xs), latest: latestScores([att('q0')]), askedThisSitting: [], reviewPool: [] });
    expect(next(5)).toEqual({ kind: 'read', index: 5 });
    expect(next(6)).toMatchObject({ kind: 'item', item: { id: 'gap0' } });
  });
});

describe('reviews after the lesson', () => {
  const due = { ...newCard(new Date(T)), state: 2, reps: 1, stability: 2, difficulty: 5, last_review: new Date(T), due: new Date(Date.now() - DAY) } as Item['card'];
  const lesson = new Set(LESSON.flat());
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
  async function setup() {
    const d = await db(), xs = items().map((i) => (lesson.has(i.id) ? { ...i, seenCount: 1, card: due } : i));
    await d.put('modules', { id: 'M', short: 'M', name: 'M', createdAt: 1, iloStatus: 'confirmed' });
    await d.put('lectures', L);
    for (const s of sections()) await d.put('sections', s);
    for (const i of xs) await d.put('items', i);
    for (const id of lesson) await d.put('attempts', att(id));
    return { d, xs, ...(await reviewScope()) };
  }
  it('every question the lesson held back can be reached, the left-over section and untested topics first', async () => {
    const { xs, ok, fresh } = await setup();
    expect(xs.filter((i) => !ok(i))).toEqual([]);
    expect(fresh.map((i) => i.id)).toEqual(['end2', 'gap0', 'gap1', 'gap2', 'gap3', 'gap4', 'w0', 'w1', 'w2', 'w3', 'w4']);
    expect(newWritten([], xs, sections())).toEqual([]);
  });
  const run = async (o: Partial<SessionCtx>, score = 1) => {
    const { d, ok, fresh } = await setup(), ctx = await startSession('M', ok, true), out: string[] = [];
    Object.assign(ctx, { fresh, ...o });
    for (let n = 0; n < 60; n++) {
      const it = await nextItem(ctx);
      if (!it) break;
      out.push(it.id);
      await recordAttempt(ctx, it, 'r', 3, { by: 'auto', score }, 1);
    }
    return { d, out };
  };
  it('stops at the limit, and brings in only the day\'s new written questions', async () => {
    expect((await run({ limit: 3, freshLeft: 5 })).out).toHaveLength(3);
  });
  it('asks a topic\'s quick or long question, never its unseen written one, plus the day\'s new ones, then ends', async () => {
    const { out } = await run({ freshLeft: 2 });
    expect(out.filter((id) => !lesson.has(id))).toEqual(['end2', 'gap0']);
    expect(out).toHaveLength(6); // five topics, one of them through its new written question, and one never asked before
  });
  it('carries on through every question you haven\'t seen once the lectures are finished', async () => {
    const { out } = await run({ freshLeft: 2, open: true });
    expect(items().map((i) => i.id).filter((id) => !lesson.has(id) && !out.includes(id))).toEqual([]);
  });
  it('a miss on a question first met in review does not reopen the lecture', async () => {
    const { d } = await run({ freshLeft: 5 }, 0);
    const [xs, attempts] = [await d.getAll('items'), await d.getAll('attempts')], m = map(xs);
    expect(attempts.some((a) => a.extra)).toBe(true);
    expect(lectureState(L, lessonSections(sections(), m), m, latestScores(attempts)).done).toBe(true);
  });
  it('an open review turns to topics never asked, then ones not reviewed yet, before unseen questions', () => {
    const later = { ...due, due: new Date(Date.now() + 9 * DAY) }, xs = items().filter((i) => i.sectionId === 'S0').map((i) => (lesson.has(i.id) ? { ...i, seenCount: 1, card: later } : i));
    const order: string[] = [];
    for (let it; (it = openNext(xs, { served: order }, {}, new Set())); ) order.push(it.id);
    expect(order[0]).toBe('gap0');
    expect(new Set(order.slice(1, 3))).toEqual(new Set(['q0', 'end0']));
    expect(order[3]).toBe('w0');
  });
});

describe('a topic with a quick and a long question', () => {
  it('takes turns between them in review, once the long one has been answered', () => {
    const on = (seen: number, long: number) => [item('q', 0, { seenCount: seen }), item('w', 0, { type: 'short', pointIndex: 1 }), item('end', 0, { type: 'short', pointIndex: -1, point: 'st_S0_1', seenCount: long })].sort(reviewOrder)[0].id;
    expect([on(1, 0), on(2, 1), on(1, 2)]).toEqual(['q', 'end', 'q']);
  });
});

describe('topics never reviewed', () => {
  const now = Date.now(), card = (due: number) => ({ ...newCard(new Date(T)), state: 2, reps: 3, stability: 5, difficulty: 5, last_review: new Date(now - 2 * DAY), due: new Date(due) }) as Item['card'];
  const xs = [item('old', 0, { seenCount: 4, card: card(now - DAY) }), item('wrong', 1, { seenCount: 2, card: card(now - DAY) }), item('later', 2, { seenCount: 1, card: card(now + 9 * DAY) }), item('lesson', 3, { seenCount: 1, card: card(now - DAY) })];
  const missed = new Map([[ideaOf(xs[1]), { at: now - DAY, itemId: 'wrong' }]]);
  const never = unreviewed(xs, [att('old'), att('old', { at: now - 2 * DAY }), att('wrong'), att('wrong', { at: now - DAY }), att('later', { at: now - 2 * DAY }), att('lesson', { at: now - 2 * DAY }), att('lesson', { at: now - 2 * DAY }), att('lesson', { at: now - DAY, retry: true })]); // a re-ask isn't a review
  const order = (open: boolean) => { const served: string[] = []; for (let it; (it = selectNext(xs, { served, retry: [], review: true, open }, {}, () => '', new Date(now), undefined, undefined, missed, never)); ) served.push(it.id); return served; };
  it('are those answered on one day only, however many questions the lesson asked', () => {
    expect([...never].sort()).toEqual([pointOf(xs[2]), pointOf(xs[3])].sort());
    expect(unreviewed(xs, [att('lesson', { at: now })]).size).toBe(0); // learnt today: not yet
  });
  it('come before what you got wrong, and an unlimited review takes them before their date', () => {
    expect(order(false)).toEqual(['lesson', 'wrong', 'old']);
    expect(new Set(order(true).slice(0, 2))).toEqual(new Set(['lesson', 'later']));
    expect(order(true).slice(2)).toEqual(['wrong', 'old']);
  });
});

it('a right quick answer is a weak pass until the topic has a written one', () => {
  const pair = [item('q', 0), item('w', 0, { type: 'short', pointIndex: 1 })], h = (...as: Attempt[]) => scheduleHistory(pair, new Map(pair.map((i) => [i.id, as.filter((a) => a.itemId === i.id)]))).map((a) => [a.itemId, a.confidence]);
  expect(h(att('q'))).toEqual([['q', 2]]);
  expect(h(att('q'), att('w', { at: T + DAY }), att('q', { id: 'later', at: T + 3 * DAY }))).toEqual([['w', 3], ['q', 3]]);
  expect(scheduleHistory([pair[0]], new Map([['q', [att('q')]]]))[0].confidence).toBe(3); // nothing written to ask
});

describe('the number to do once the lectures are finished', () => {
  const now = Date.now(), card = (due: number) => ({ ...newCard(new Date(T)), state: 2, reps: 1, stability: 5, difficulty: 5, last_review: new Date(now - 2 * DAY), due: new Date(due) }) as Item['card'];
  it('counts topics never reviewed before their date too, as the review asks them', () => {
    const xs = [item('due', 0, { seenCount: 1, card: card(now - DAY) }), item('later', 1, { seenCount: 1, card: card(now + 9 * DAY) }), item('unseen', 2)], done = [att('due'), att('later')];
    expect(reviewCounts(xs, done, now, 'M').dueNow).toBe(1);
    expect(reviewCounts(xs, done, now, 'M', true).dueNow).toBe(2);
    // reviewed through a question since replaced: not waiting
    expect(reviewCounts([...xs, item('gone', 1, { status: 'retired', seenCount: 1 })], [...done, att('gone', { at: now - 2 * DAY })], now, 'M', true).dueNow).toBe(1);
  });
  it('is everything waiting, while the day still counts as done at its minutes', () => {
    const m = { id: 'M', short: 'M', lectures: 1, uploaded: 1, complete: true, progress: 1, dueNow: 400, dueMinutes: 200, freshLeft: 5 }, learnBy = now + 5 * DAY;
    const at = (o: object) => { const mods = [{ ...m, ...o }]; return computeTarget(mods, { at: now, base: { M: 1 }, goal: { M: 0 }, lead: 'M', reviews: { M: 240 } }, new Set(), learnBy, now).modules[0]; };
    expect(at({ open: true }).toDo).toBe(405);
    expect(at({ open: false }).toDo).toBe(240);
    expect(at({ open: true, reviewsToday: 240, dueNow: 165, freshLeft: 0 })).toMatchObject({ toDo: 165, reviewsHit: true });
    expect(at({ open: true, reviewsToday: 405, dueNow: 0, freshLeft: 0 }).toDo).toBe(0);
  });
});

it('the number falls by one an answer and reaches nothing, with new written questions on waiting topics too', async () => {
  (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests();
  const d = await db(), now = Date.now(), lesson = new Set(LESSON.flat());
  await d.put('modules', { id: 'M', short: 'M', name: 'M', createdAt: 1, iloStatus: 'confirmed' });
  await d.put('lectures', { ...L, userEdited: true });
  for (const o of L.iloIds) await d.put('ilos', { id: o, moduleId: 'M', text: 'x', lecture: 'Lecture 9', order: 0 });
  for (const s of sections()) await d.put('sections', s);
  const due = { ...newCard(new Date(T)), state: 2, reps: 1, stability: 2, difficulty: 5, last_review: new Date(T), due: new Date(now - DAY) } as Item['card'];
  for (const i of items()) await d.put('items', lesson.has(i.id) ? { ...i, seenCount: 1, card: due } : i);
  for (const id of lesson) await d.put('attempts', att(id));
  await setUploadsComplete('M', true);
  await setExamDate('M', '2099-01-12');
  await joinSubtopics('M'); // as on opening the app
  const number = async () => (await loadTarget())!.modules[0], start = await number();
  expect(start).toMatchObject({ open: true, queue: [] });
  const { ok, fresh } = await reviewScope(), ctx = await startSession('M', ok, true), seen = [start.toDo];
  Object.assign(ctx, { open: true, fresh, freshLeft: start.freshLeft });
  while (seen[seen.length - 1] > 0 && seen.length < 40) {
    await recordAttempt(ctx, (await nextItem(ctx))!, 'r', 3, { by: 'auto', score: 1 }, 1);
    seen.push((await number()).toDo);
  }
  expect(seen).toEqual(Array.from({ length: start.toDo + 1 }, (_, k) => start.toDo - k));
  expect(await nextItem(ctx)).not.toBeNull(); // and there is still more to do after it
});

describe('new written questions past the daily five', () => {
  // ten topics with a quick question and an unseen written one, all waiting; the first `n` never reviewed since their lesson
  const run = async (n: number, o: Partial<SessionCtx>) => {
    (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests();
    const d = await db(), now = Date.now(), card = { ...newCard(new Date(T)), state: 2, reps: 2, stability: 2, difficulty: 5, last_review: new Date(now - 3 * DAY), due: new Date(now - DAY) } as Item['card'];
    const xs = Array.from({ length: 10 }, (_, k) => [item(`q${k}`, 0, { pointIndex: k * 3, seenCount: 2, card }), item(`w${k}`, 0, { type: 'short', pointIndex: k * 3, card })]).flat();
    for (const i of xs) await d.put('items', i);
    for (let k = 0; k < 10; k++) for (const at of k < n ? [T] : [T, now - 3 * DAY]) await d.put('attempts', att(`q${k}`, { id: `${k}-${at}`, at }));
    const ctx = await startSession('M', () => true, true), out: string[] = [];
    Object.assign(ctx, { fresh: xs.filter((i) => i.type === 'short'), freshLeft: 0, ...o });
    for (let k = 0; k < 10; k++) { const it = (await nextItem(ctx))!; out.push(it.id); await recordAttempt(ctx, it, 'r', 3, { by: 'auto', score: 1 }, 1); }
    return out;
  };
  const places = (out: string[]) => out.flatMap((id, k) => (id.startsWith('w') ? [k + 1] : []));
  it('keep coming once the lectures are finished, each in place of a waiting topic', async () => {
    const out = await run(0, { open: true });
    expect(places(out)).toEqual([5, 10]);
    expect(new Set(out.map((id) => id.slice(1))).size).toBe(10); // ten answers, ten topics
  });
  it('but only after every topic has been reviewed, and never while lectures are left', async () => {
    expect(places(await run(7, { open: true }))).toEqual([10]);
    expect(places(await run(0, {}))).toEqual([]);
  });
});
