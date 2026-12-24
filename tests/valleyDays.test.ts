/** What the valley shows from day to day: the weather, notices, field notes, the weekly report and the demo's animals. */
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { latestScores } from '../src/learn/progress';
import type { Attempt, Item, LearnSection } from '../src/types';
import { fieldNotes, weatherFrom } from '../src/valley/extras';
import { noticesFor } from '../src/valley/notices';
import { computeWeek, weekStart } from '../src/valley/report';
import { eventsFor, seasonStatus } from '../src/valley/seasons';
import { GOT_PREFIX, LEC_PREFIX, loadValley, type ValleyState } from '../src/valley/state';

const DAY = 86_400_000, NOW = new Date(2026, 9, 7, 12).getTime(); // a Wednesday with no event near
const box = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) };
beforeEach(() => { box.clear(); (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });

const attempt = (at: number, itemId = 'i', score = 1) => ({ id: `${itemId}-${at}`, itemId, moduleId: 'm', sessionId: 's', at, score, response: 'x', confidence: 3, mark: { by: 'auto' } }) as unknown as Attempt;
const state = (more: Record<string, unknown> = {}) => ({
  game: { streakInfo: { repair: null } }, weather: { level: 0, due: 0, missed: 0 }, season: seasonStatus(NOW, new Map(), []), owned: [], toNext: 100, ...more,
}) as unknown as ValleyState;

describe('weather', () => {
  it('missed days bring cloud, rain, then ash, and no more than ash', () => {
    expect([0, 1, 2, 3, 9].map((d) => weatherFrom([], d).level)).toEqual([0, 1, 2, 3, 3]);
  });
});

describe('weather from reviews', () => {
  const late = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `q${i}`, status: 'active', seenCount: 1, card: { due: new Date(NOW - DAY), last_review: new Date(NOW - 9 * DAY), stability: 1, reps: 1, state: 2 } })) as unknown as Item[];
  it('more than 10, 30 and 60 overdue reviews bring cloud, rain and ash; the worse cause wins', () => {
    expect([10, 11, 31, 61].map((n) => weatherFrom(late(n), 0, new Date(NOW)).level)).toEqual([0, 1, 2, 3]);
    expect(weatherFrom(late(11), 2, new Date(NOW)).level).toBe(2);
  });
});

describe('notices', () => {
  it('says nothing on an ordinary clear day', () => expect(noticesFor(state(), NOW)).toEqual([]));
  it('puts a streak you can save first, then the weather and what clears it', () => {
    const [first, sky] = noticesFor(state({ game: { streakInfo: { repair: { saved: 12, need: 40, done: 39 } } }, weather: { level: 3, due: 80, missed: 1 } }), NOW);
    expect(first.short).toBe('Save your 12-day streak: 1 answer to go today');
    expect(sky.text).toBe('Volcanic ash over the valley: 80 reviews are overdue and you missed 1 day. Clear the reviews and the sky clears. Your animals are safe.');
    expect(sky.urgent).toBe(true);
    expect(noticesFor(state({ weather: { level: 3, due: 0, missed: 14 } }), NOW)[0].short).toBe('Volcanic ash over the valley. One answer today clears it');
  });
  it('names each event up to its last day, and offers its animal only while there is time to earn it', () => {
    for (const ev of eventsFor(2026)) {
      const said = (at: number) => noticesFor(state({ season: seasonStatus(at, new Map(), []) }), at).find((n) => n.short === ev.name)?.text;
      expect(said(ev.from + DAY / 2), ev.id).toContain('arrives');
      expect(said(ev.to + DAY / 2), ev.id).toBe(`${ev.name}: ${ev.desc}`);
    }
    const exams = [{ short: 'GEN', at: new Date(2026, 5, 10).getTime() }], at = new Date(2026, 5, 1, 12).getTime();
    expect(noticesFor(state({ season: seasonStatus(at, new Map(), exams) }), at)[0].text).toContain('a Therizinosaurus arrives');
    const both = seasonStatus(at, new Map(), [...exams, { short: 'AMB', at: exams[0].at + 2 * DAY }]), texts = (more = {}) => noticesFor(state({ season: both, ...more }), at).map((n) => n.text);
    expect(texts().map((t) => t.includes('a Therizinosaurus arrives'))).toEqual([true, false]); // room for one, so only one run promises it
    expect(texts({ owned: [{ animal: { id: 'therizinosaurus', room: 1 }, count: 1 }] }).join()).not.toContain('Therizinosaurus');
    expect(texts({ toNext: undefined }).every((t) => t.includes('kept until there is room'))).toBe(true);
  });
});

describe('field notes', () => {
  it('ten finished sections leave one note, nine leave none', () => {
    const secs = Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, title: `Topic ${i}`, points: [{ text: 'p', label: 'Step' }], itemIds: [`q${i}`], readTo: 1, seenAt: 1 })) as unknown as LearnSection[];
    const items = new Map(secs.map((s) => [s.itemIds[0], { id: s.itemIds[0], pointIndex: 0, status: 'active' } as unknown as Item]));
    const tries = secs.map((s, i) => attempt(NOW - (20 - i) * DAY, s.itemIds[0]));
    const latest = latestScores(tries);
    const notes = fieldNotes(secs, items, tries, latest);
    expect(notes).toHaveLength(1);
    expect(notes[0].memory).toContain('Topic 0, Topic 1, Topic 2 and 7 more. 10 answers, 100% right.');
    expect(fieldNotes(secs.slice(1), items, tries, latest)).toEqual([]);
  });
});

describe('weekly report', () => {
  it('counts only that week, and names who arrived in it', () => {
    const start = weekStart(NOW), rec = (at: number, id: string) => ({ at, id, how: 'x' });
    const w = computeWeek([attempt(start - 1), attempt(start), attempt(start + DAY, 'j', 0)], [
      [`${LEC_PREFIX}old`, rec(start - 1, 'archelon')], [`${LEC_PREFIX}a`, rec(start, 'baryonyx')], [`${GOT_PREFIX}bosses:1`, rec(start + DAY, 'landmark:fossil-cliff')], [`${GOT_PREFIX}x`, rec(start + 7 * DAY, 'archelon')],
    ], start);
    expect([w.answered, w.correct, w.lectures]).toEqual([2, 1, 1]);
    expect(w.arrivals.map((a) => a.id)).toEqual(['baryonyx', 'landmark:fossil-cliff']);
  });
});

describe('demo mode', () => {
  it('has animals and a landmark to look at, puts them in once, and never touches real data', async () => {
    const { seedValley } = await import('../src/demo/seed');
    await seedValley();
    expect(await (await db()).getAllKeys('kv')).not.toContain('demo:valley');
    __resetDbForTests(); box.set('ilo.demo', '1');
    await seedValley();
    const v = await loadValley();
    expect(v.creatures).toBe(7);
    expect(v.places).toHaveLength(1);
    const d = await db();
    for (const k of await d.getAllKeys('kv')) if (String(k).startsWith('valley:')) await d.delete('kv', k); // "Start again"
    await seedValley();
    expect((await loadValley()).creatures).toBe(0);
  });
});
