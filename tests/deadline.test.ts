import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { capToExam, newCard, review } from '../src/engine/scheduler';
import { askable, nextItem, recordAttempt, reviewLeft, startSession } from '../src/engine/session';
import { joinSubtopics, reviewable } from '../src/learn/points';
import { daysToExam, learnUntil, parseDay, reviseShare } from '../src/plan/deadline';
import { loadPlan } from '../src/plan/load';
import { computePlan } from '../src/plan/plan';
import { computeTarget, dayGoals, loadTarget, reviewGoals, type TargetModuleIn } from '../src/plan/target';
import { setExamDate, setLearnBy } from '../src/plan/store';
import { canonical, emptySnapshot, kvWinner, mergeSnapshots } from '../src/sync/merge';
import { isSyncedGameKey } from '../src/sync/reset';
import type { Item } from '../src/types';

const EXAM = '2027-01-12';
const at = (s: string) => new Date(s + 'T10:00:00');
const iso = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const card = (last: Date, due: Date, reps = 3) => ({ ...newCard(last), state: 2, reps, stability: 60, difficulty: 5, last_review: last, due }) as Item['card'];
const item = (o: Partial<Item>): Item => ({ id: 'a', moduleId: 'M', iloIds: ['O1'], type: 'cloze', prompt: 'p', answer: 'x', cacheKey: 'k' + o.id, status: 'active', seenCount: 0, createdAt: 1, card: newCard(new Date(1)), source: { chunkId: 'c', quote: '', fileName: 'f', locator: { kind: 'page', page: 1 }, chunkHash: '' }, ...o }) as Item;

describe('the exam is a hard deadline', () => {
  beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });

  it('a schedule past the exam lands in its last week, on the same day on every device', () => {
    const late = card(at('2026-12-19'), at('2027-06-11'));
    for (const key of ['a', 'b', 'sg_X_1', 'sg_X_2', 'zz']) {
      const due = new Date(capToExam(late, EXAM, key).due);
      expect(+due).toBeGreaterThanOrEqual(+new Date(2027, 0, 5));
      expect(+due).toBeLessThanOrEqual(+new Date(2027, 0, 11));
      expect(+new Date(capToExam({ ...late, due: late.due.toISOString() as any, last_review: late.last_review!.toISOString() as any }, EXAM, key).due)).toBe(+due);
    }
    const fine = card(at('2026-12-19'), at('2027-01-03'));
    expect(capToExam(fine, EXAM, 'a')).toBe(fine);
    const final = card(at('2027-01-08'), at('2027-03-01')); // answered in the last week: that was the final review
    expect(capToExam(final, EXAM, 'a')).toBe(final);
    expect(capToExam(late, '', 'a')).toBe(late);
  });

  it('a point first learnt in the last week still comes back before the exam', () => {
    for (let day = 5; day <= 10; day++) for (let i = 0; i < 40; i++) {
      const now = new Date(2027, 0, day, 14, i);
      const ok = (due: Date) => { expect(+due).toBeGreaterThan(+now); expect(+due).toBeLessThan(+new Date(2027, 0, 12)); };
      ok(new Date(review(newCard(now), 1, 3, now, false, false, EXAM).due));
      const synced = { ...review(newCard(now), 1, 3, now), due: at('2027-01-15') }; // a schedule rebuilt by a sync
      ok(new Date(capToExam(synced, EXAM, 'k' + i).due));
      expect(capToExam(synced, EXAM, 'k' + i)).toEqual(capToExam(synced, EXAM, 'k' + i));
    }
  });

  it('a new question joining a subtopic takes its date, and a late one is repaired', async () => {
    const d = await db();
    await setExamDate('M', iso(30));
    await d.put('sections', { id: 'S', moduleId: 'M', lectureId: 'L', iloId: 'O1', points: [{ text: 'one', quote: '', chunkId: 'c' }], itemIds: [] } as any);
    const soon = new Date(Date.now() + 86_400_000); // e.g. back tomorrow after a fix-it round
    await d.put('items', item({ id: 'old', point: 'st_S_0', seenCount: 2, card: card(new Date(), soon) }));
    await d.put('items', item({ id: 'new' }));
    await d.put('items', item({ id: 'late', iloIds: ['O9'], seenCount: 2, card: card(new Date(), new Date(Date.now() + 90 * 86_400_000)) }));
    await joinSubtopics('M');
    expect(+new Date((await d.get('items', 'new'))!.card.due)).toBe(+soon);
    expect(+new Date((await d.get('items', 'old'))!.card.due)).toBe(+soon);
    const due = +new Date((await d.get('items', 'late'))!.card.due);
    expect(due).toBeLessThan(parseDay(iso(30)));
    await joinSubtopics('M');
    expect(+new Date((await d.get('items', 'late'))!.card.due)).toBe(due); // settled
  });

  it('a sync merge holds the deadline too, using the newest exam date on either side', () => {
    const a = emptySnapshot(), b = emptySnapshot();
    a.stores.items = [item({ id: 'q', seenCount: 0, card: card(at('2026-12-19'), at('2027-06-11')) })];
    a.stores.kv = [{ key: 'plan:exam:M:1', value: { moduleId: 'M', date: '2027-09-01', at: 1 } }];
    b.stores.kv = [{ key: 'plan:exam:M:2', value: { moduleId: 'M', date: EXAM, at: 2 } }];
    const due = (s: typeof a) => +new Date(s.stores.items[0].card.due);
    expect(due(mergeSnapshots(a, b))).toBeLessThan(parseDay(EXAM));
    expect(due(mergeSnapshots(a, b))).toBe(due(mergeSnapshots(b, a)));
  });

  it('an unanswered group settles after one merge, so an idle app has nothing to upload', async () => {
    const a = emptySnapshot();
    a.stores.items = [item({ id: 'p', point: 'pt_p', card: newCard(new Date(1)) }), item({ id: 'r', point: 'pt_p', card: newCard(new Date(2)) })];
    const once = mergeSnapshots(a, a);
    await new Promise((r) => setTimeout(r, 5));
    expect(canonical(mergeSnapshots(a, once))).toBe(canonical(once));
  });

  it('core-concept picks sync, newest first', () => {
    expect(isSyncedGameKey('core:M')).toBe(true);
    const x = { key: 'core:M', value: { sig: 'z', ids: [], upd: 1 } }, y = { key: 'core:M', value: { sig: 'a', ids: [], upd: 2 } };
    expect(kvWinner(x, y)).toBe(y);
    expect(kvWinner(y, x)).toBe(y);
  });

  it('lessons left after the learn-by date spread up to the review days, never all on one day', () => {
    const now = +at('2027-01-02'), learnBy = parseDay('2026-12-31');
    expect(learnUntil(EXAM, learnBy, now)).toBe(parseDay('2027-01-10')); // 10 days left, 2 kept for review
    const m: TargetModuleIn = { id: 'A', short: 'AMB', exam: EXAM, lectures: 8, uploaded: 8, complete: true, progress: 0 };
    const rec = dayGoals([m], learnBy, now);
    expect(rec.goal.A).toBe(1);
    expect(computeTarget([m], rec, new Set(), learnBy, now).daysLeft).toBe(8);
    // a learn-by date after the exam can't push lessons past it
    expect(learnUntil(EXAM, parseDay('2027-02-01'), now)).toBe(parseDay('2027-01-10'));
    // no exam and no learn-by date ahead (a new module): not all today either
    expect(dayGoals([{ ...m, exam: '' }], learnBy, now).goal.A).toBeLessThan(0.5);
  });

  const both: TargetModuleIn[] = [
    { id: 'G', short: 'GEN', exam: '2027-01-14', lectures: 23, uploaded: 23, complete: true, progress: 1 },
    { id: 'A', short: 'AMB', exam: EXAM, lectures: 17, uploaded: 17, complete: true, progress: 1 },
  ];
  const LB = parseDay('2027-01-05');

  it('the earlier exam leads and its lessons finish first, without a longer day; both are done by the learn-by date', () => {
    const left: Record<string, number> = { G: 22, A: 16 }, doneOn: Record<string, string> = {};
    const loads: number[] = [];
    for (let k = 0; k < 18; k++) {
      const now = +new Date(2026, 11, 19 + k, 10);
      const rec = dayGoals(both.map((m) => ({ ...m, progress: m.lectures - left[m.id] })), LB, now);
      expect(rec.lead).toBe('A');
      loads.push(rec.goal.G + rec.goal.A);
      for (const id of ['G', 'A']) { left[id] -= rec.goal[id]; if (left[id] < 1e-6) doneOn[id] ??= new Date(now).toDateString(); }
    }
    expect(doneOn.A).toBe('Thu Dec 31 2026');
    expect(+new Date(doneOn.G)).toBeLessThanOrEqual(LB);
    expect(Math.max(...loads)).toBeLessThan(2.3); // 38 lectures over 18 days is 2.1 a day
  });

  it('revision tips towards the first exam a little more each day, then is all the second one', () => {
    const share = (d: number) => Math.round(reviseShare(EXAM, LB, +new Date(2027, 0, d, 10)) * 100);
    expect([6, 7, 8, 9, 10, 11].map(share)).toEqual([60, 66, 72, 78, 84, 90]);
    const due = both.map((m) => ({ ...m, progress: m.lectures, dueNow: 20 }));
    const at11 = +new Date(2027, 0, 11, 10);
    expect(reviewGoals(due, at11, LB)).toEqual({ G: 4, A: 20 });
    const t = computeTarget(due, dayGoals(due, LB, at11), new Set(), LB, at11);
    expect(t.modules.map((m) => [m.id, m.toDo, m.dueNow])).toEqual([['A', 20, 20], ['G', 4, 20]]);
    // AMB's exam is over: Genetics gets everything
    expect(reviewGoals([due[0]], +new Date(2027, 0, 12, 10), LB)).toEqual({ G: 20 });
    // a pile held back is shared over the two days left, and cleared on the last one
    expect(reviewGoals([{ ...due[0], dueNow: 118 }], +new Date(2027, 0, 12, 10), LB)).toEqual({ G: 60 });
    expect(reviewGoals([{ ...due[0], dueNow: 84 }], +new Date(2027, 0, 13, 10), LB)).toEqual({ G: 84 });
    // before the learn-by date every review still counts in full
    expect(reviewGoals(due, +new Date(2027, 0, 4, 10), LB)).toEqual({ G: 15, A: 15 });
    const plan = computePlan(both.map((m) => ({ id: m.id, short: m.short, exam: m.exam!, lectures: [], due: 0, weak: [] })), at11, LB);
    expect(plan.days[0].tasks.map((x) => [x.short, x.minutes])).toEqual([['GEN', 10], ['AMB', 70]]);
    expect(plan.days[2].tasks.map((x) => [x.short, x.minutes])).toEqual([['GEN', 80]]);
  });

  it('counts the questions a session has left without moving it on', async () => {
    const d = await db();
    const past = new Date(Date.now() - 86_400_000);
    for (const id of ['x', 'y', 'z']) await d.put('items', item({ id, iloIds: [id], seenCount: 1, card: card(new Date(Date.now() - 9 * 86_400_000), past) }));
    const ctx = await startSession('M', () => true);
    await nextItem(ctx);
    const before = structuredClone({ ...ctx, filter: undefined });
    expect(await askable(ctx, 1)).toBe(1);
    expect(await askable(ctx, 5)).toBe(2);
    expect({ ...ctx, filter: undefined }).toEqual(before);
    await nextItem(ctx);
    await nextItem(ctx);
    expect(await askable(ctx, 3)).toBe(0);
  });

  it('a held-back review stops at its part of the day', async () => {
    const d = await db();
    const past = new Date(Date.now() - 86_400_000);
    for (const id of ['x', 'y', 'z']) await d.put('items', item({ id, iloIds: [id], seenCount: 1, card: card(new Date(Date.now() - 9 * 86_400_000), past) }));
    const ctx = await startSession('M', () => true, true);
    ctx.limit = 2;
    const asked: string[] = [];
    for (let it = await nextItem(ctx); it; it = await nextItem(ctx)) {
      if (!asked.length) expect(await askable(ctx, 3)).toBe(1); // three are due, two are today's part
      asked.push(it.id);
      await recordAttempt(ctx, it, 'r', 3, { by: 'ai', score: asked.length === 1 ? 0.2 : 1 }, 1);
    }
    expect(new Set(asked).size).toBe(2);
    expect(asked).toHaveLength(3); // the miss is still asked again
    expect(await reviewLeft(ctx)).toBe(0);
  });

  it('changing the learn-by date works today out again', async () => {
    const d = await db();
    await d.put('modules', { id: 'M', short: 'M', name: 'M', createdAt: 1, iloStatus: 'confirmed' });
    await setExamDate('M', iso(40));
    await setLearnBy(iso(9));
    const a = (await loadTarget())!.modules.find((m) => m.id === 'M')!.goal;
    await new Promise((r) => setTimeout(r, 2));
    await setLearnBy(iso(19));
    const b = (await loadTarget())!.modules.find((m) => m.id === 'M')!.goal;
    expect([a, b]).toEqual([2, 1]); // 20 lectures assumed: over 10 days, then 20
  });

  it('the plan counts the same due reviews as Home, in a part-done lecture and outside lessons too', async () => {
    const due = card(at('2026-12-01'), at('2026-12-02'));
    const d = await db();
    await d.put('modules', { id: 'M', short: 'M', name: 'M', createdAt: 1, iloStatus: 'confirmed' });
    await d.put('ilos', { id: 'O1', moduleId: 'M', text: 'x', lecture: 'Lecture 1', order: 0 });
    await d.put('lectures', { id: 'M-L1', moduleId: 'M', number: 1, title: 'One', fileIds: [], iloIds: ['O1'], updatedAt: 1, userEdited: true });
    await d.put('sections', { id: 'S', moduleId: 'M', lectureId: 'M-L1', iloId: 'O1', order: 0, title: 't', intro: '', points: [{ text: 'a', quote: '', chunkId: 'c' }, { text: 'b', quote: '', chunkId: 'c' }], itemIds: ['q', 'new'], chunkIds: [], readTo: 1, updatedAt: 1 } as any);
    await d.put('items', item({ id: 'q', sectionId: 'S', lectureId: 'M-L1', pointIndex: 0, seenCount: 1, card: due }));
    await d.put('items', item({ id: 'new', sectionId: 'S', lectureId: 'M-L1', pointIndex: 5 }));
    await d.put('items', item({ id: 'extra', seenCount: 1, card: due }));
    await setExamDate('M', iso(20));
    expect((await loadTarget())!.modules[0].dueNow).toBe(2);
    expect((await loadPlan()).today.find((t) => t.due)?.label).toBe('M recap: 2 questions due');
  });

  it('the day before the exam asks for every review left', () => {
    const m: TargetModuleIn = { id: 'A', short: 'AMB', exam: EXAM, lectures: 1, uploaded: 1, complete: true, progress: 1, dueNow: 70 };
    expect(reviewGoals([m], +at('2027-01-10')).A).toBe(30);
    expect(reviewGoals([m], +at('2027-01-11')).A).toBe(70);
  });

  it('once the exam is over, the module is no longer reviewed or planned', async () => {
    const d = await db();
    await d.put('lectures', { id: 'L', moduleId: 'M', iloIds: ['O1'] } as any);
    await d.put('sections', { id: 'S', moduleId: 'M', lectureId: 'L', iloId: 'O1', points: [], itemIds: [], seenAt: 1 } as any);
    const q = item({ id: 'q', sectionId: 'S', lectureId: 'L', pointIndex: 0, seenCount: 1 });
    await d.put('items', q);
    await setExamDate('M', iso(0));
    expect((await reviewable())(q)).toBe(true); // still open on the day
    await new Promise((r) => setTimeout(r, 2));
    await setExamDate('M', iso(-1));
    expect(daysToExam(iso(-1))).toBe(-1);
    expect((await reviewable())(q)).toBe(false);
    const p = computePlan([{ id: 'M', short: 'M', exam: iso(-1), lectures: [], due: 4, weak: [{ id: 'O1', text: 'x', mastery: 0.1 }] }]);
    expect(p.today).toEqual([]);
    expect(p.weak).toEqual([]);
  });
});
