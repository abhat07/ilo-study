import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import type { Attempt } from '../src/types';
import { READY } from '../src/valley/ready';
import type { LectureRow } from '../src/learn/overview';
import { noticesFor } from '../src/valley/notices';
import { eventsFor, seasonStatus } from '../src/valley/seasons';
import { nextRewards, type NextModule } from '../src/valley/next';
import { animalFor, countsOf, loadValley, pick, START_KEY, type Due, type ValleyState } from '../src/valley/state';

const NOW = new Date(2026, 10, 10, 12).getTime(), DAY = 86_400_000;
const put = async (key: string, value: unknown) => { await (await db()).put('kv', value, key); };
const row = (id: string, number: number, done = false, iloIds = ['o']): LectureRow => ({ lecture: { id, moduleId: 'LIFE50011', title: `Lecture ${number}`, number, iloIds, fileIds: [], updatedAt: NOW }, st: { done, frac: 0.4, started: true, sections: 1, expected: 2, due: 0 }, questions: 0, correct: 0, mins: { total: 20, left: 10, recap: 0 } });
const mod = (lectures: LectureRow[]): NextModule[] => [{ m: { id: 'LIFE50011', short: 'GEN', name: 'Genetics' }, lectures, complete: false }];
const stub = (v: ValleyState, patch: Partial<ValleyState['toward']> = {}): ValleyState => ({ ...v, toward: { ...v.toward, ...patch } });

beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });

describe('next valley rewards', () => {
  it('previews the same animal the next 500 XP saves', async () => {
    await put(START_KEY, { at: NOW });
    const v = await loadValley(undefined, NOW), rewards = nextRewards(v, [], NOW), xp = rewards.find((r) => r.key.endsWith('xp:1'))!;
    const id = pick({ key: xp.key, how: 'Every 500 XP', xp: 1 } satisfies Due, countsOf(v));
    expect(xp.animal).toBe(id);
    expect(xp.what).toBe(animalFor(id!)?.name);
    const d = await db();
    for (let i = 0; i < 40; i++) await d.put('attempts', { id: `xp-${i}`, itemId: `item-${i}`, moduleId: 'LIFE50011', sessionId: 's', at: NOW + i + 1, score: 1, response: 'answer', confidence: 3, mark: { by: 'auto' }, firstExposure: true } as unknown as Attempt);
    await loadValley(undefined, NOW + 1000);
    expect((await d.get('kv', xp.key) as { id: string }).id).toBe(id);
  });

  it("leaves out saved rewards and says today's answer can finish a streak", async () => {
    await put(START_KEY, { at: NOW });
    const v = await loadValley(undefined, NOW), saved = stub(v, { saved: new Set([...v.toward.saved, 'valley:got:night:20', ...[7, 14, 21, 30, 60, 100, 10].map((n) => `valley:got:streak:${n}`)]), streak: 2 });
    saved.game.streakInfo.studiedToday = false;
    expect(nextRewards(saved, [], NOW).some((r) => r.key === 'valley:got:night:20')).toBe(false);
    const streak = nextRewards(saved, [], NOW).find((r) => r.key === 'valley:got:streak:3');
    expect(streak?.days).toBe(0);
    expect(streak?.need).toBe('Answer a question today');
  });

  it('calls the third unfinished lecture rare and omits a saved lecture', async () => {
    await put(START_KEY, { at: NOW });
    const v = await loadValley(undefined, NOW);
    const lectures = [row('A', 1), row('B', 2), row('C', 3)];
    const saved = stub(v, { saved: new Set([...v.toward.saved, 'valley:lec:A', 'valley:lec:B']) });
    const rewards = nextRewards(saved, mod(lectures), NOW);
    expect(rewards.some((r) => r.key === 'valley:lec:A')).toBe(false);
    expect(rewards.find((r) => r.key === 'valley:lec:C')?.what).toBe('Rare animal');
  });

  it('shows newest known arrivals and omits waiting rewards', async () => {
    await put(START_KEY, { at: NOW });
    await put('valley:got:old', { at: NOW - DAY, id: 'triceratops', how: 'Older' });
    await put('valley:got:new', { at: NOW, id: 'landmark:fossil-cliff', how: 'First essay passed' });
    await put('valley:got:wait', { at: NOW + 1, id: '', how: 'Waiting' });
    await put('valley:got:unknown', { at: NOW + 2, id: 'no-such-animal', how: 'Unknown' });
    for (const a of READY) for (let i = 0; i < a.room; i++) await put(`valley:lec:fill-${a.id}-${i}`, { at: NOW - 2 * DAY, id: a.id, how: 'Full' });
    const v = await loadValley(undefined, NOW);
    expect(v.recent.slice(0, 2).map((r) => r.key)).toEqual(['valley:got:new', 'valley:got:old']);
    expect(v.recent.some((r) => ['valley:got:wait', 'valley:got:unknown'].includes(r.key))).toBe(false);
  });

  it('counts today once towards an event, and leaves out one that can no longer be earned', async () => {
    await put(START_KEY, { at: NOW });
    const v = await loadValley(undefined, NOW), ev = eventsFor(2026).find((e) => e.name === 'Winter aurora')!; // 19 to 23 December, 3 goal days
    const on = (dayOfMonth: number, goals: number[]) => {
      const at = new Date(2026, 11, dayOfMonth, 12).getTime(), season = seasonStatus(at, new Map(goals.map((d) => [new Date(2026, 11, d).getTime(), 20])));
      return { row: nextRewards({ ...v, season }, [], at).find((r) => r.key.endsWith(ev.id)), said: noticesFor({ ...v, season }, at).some((n) => n.text.includes('arrives')) };
    };
    expect(on(21, []).row).toMatchObject({ days: 2, note: '3 days left' });
    expect(on(21, [21])).toMatchObject({ row: { days: 2 }, said: true });
    expect(on(22, [22])).toEqual({ row: undefined, said: false }); // one day left and two needed
    expect(on(17, []).row).toMatchObject({ days: 4, note: 'Starts in 2 days' });
  });

  it('shows the first written essay with its animal and landmark, then the five-essay row', async () => {
    await put(START_KEY, { at: NOW }); await put('essay:q:A:0', { at: NOW });
    const rows = nextRewards(await loadValley(undefined, NOW), mod([row('A', 1, true)]), NOW);
    expect(rows.find((r) => r.key === 'valley:got:essay:A')).toMatchObject({ need: 'Write: the GEN lecture 1 essay', note: 'Today’s essay · 2:1 or better', minutes: 15, path: '#/m/LIFE50011/l/A/essay' });
    expect(rows.find((r) => r.key === 'valley:got:essay:A')?.what).toContain('Fossil cliff');
    expect(rows.find((r) => r.key === 'valley:got:bosses:5')?.need).toBe('Get a 2:2 or better in 5 more essays');
  });

  it('leads with one essay a day for lectures already done, earliest first', async () => {
    await put(START_KEY, { at: NOW }); await put('valley:lec:A', { at: NOW, id: '', how: '' });
    const v = await loadValley(undefined, NOW), lectures = mod([row('C', 3, true), row('B', 2, true), row('A', 1, false)]);
    const essays = (recs: [string, any][]) => nextRewards(stub(v, { essays: { recs: new Map(recs), written: new Set(['essay:q:A:0', 'essay:q:B:0', 'essay:q:C:0']) }, essaysPassed: 0 }), lectures, NOW);
    const done = (at: number) => ({ at, upd: at, best: 72, tries: 1 });
    expect(essays([])[0].key).toBe('valley:got:essay:A'); // finished before, though questions were added since
    expect(essays([['A', done(NOW - DAY)]])[0].key).toBe('valley:got:essay:B');
    expect(essays([['A', done(NOW)]]).some((r) => r.key.startsWith('valley:got:essay'))).toBe(false); // one a day
  });

  it('puts today’s retry first, keeps it until completed and never shows unwritten questions', async () => {
    await put(START_KEY, { at: NOW });
    const v = await loadValley(undefined, NOW);
    const state = stub(v, { essays: { recs: new Map([['A', { at: NOW - DAY, upd: NOW - DAY, best: 42, tries: 1 }]]), written: new Set(['essay:q:A:1', 'essay:q:C:0']), retry: 'A' }, essaysPassed: 0 });
    const rewards = nextRewards(state, mod([row('A', 1, false), row('B', 2, true), row('C', 3, true)]), NOW);
    expect(rewards[0]).toMatchObject({ key: 'valley:got:essay:A', need: 'Retry: the GEN lecture 1 essay', note: 'Today’s retry · 2:1 or better', path: '#/m/LIFE50011/l/A/essay' });
    expect(rewards.some((r) => r.key === 'valley:got:essay:C')).toBe(true);
    expect(rewards.some((r) => r.key === 'valley:got:essay:B')).toBe(false);
  });
});
