import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REVIEWS_IN_ANKI, ankiDayKey, ankiPollState, finishLectureToAnki, pollForAnkiReply } from '../src/anki';
import { dueKeys } from '../src/learn/points';
import { reviewCounts, reviewForecast } from '../src/plan/target';
import { computeGame } from '../src/engine/game';
import { estimateMastery } from '../src/engine/mastery';
import { nextLessonStep } from '../src/learn/progress';
import { markAnswer, paperPool } from '../src/engine/daily';
import { nextItem } from '../src/engine/session';
import { emptySnapshot, mergeSnapshots } from '../src/sync/merge';
import { newCard } from '../src/engine/scheduler';
import { __resetDbForTests, db } from '../src/db';
import { syncOnce } from '../src/sync/sync';
import { MemoryRemote } from '../src/sync/remote';
import type { Attempt, Item } from '../src/types';

const DAY = 86_400_000;
const cacheStatus = (value: unknown) => localStorage.setItem('ilo-anki-status-v1', JSON.stringify(value));
const item = (id: string, moduleId = 'M'): Item => ({
  id, moduleId, iloIds: ['I'], type: 'mcq', level: 1, transfer: false, prompt: 'Question?', answer: 'Answer', options: ['A', 'B'], correctIndex: 0,
  cacheKey: id, status: 'active', seenCount: 1, card: { ...newCard(), due: new Date(0), stability: 3 }, source: { fileName: 'lecture.pdf' }, createdAt: 1,
} as unknown as Item);
const status = (at: number, days: Record<string, Record<string, number>>, due: Record<string, number>) => ({ v: 1 as const, at, ok: true, problem: null, days, due, lectures: {} });

describe('Anki replaces ILO spaced reviews', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
      clear: () => values.clear(),
    } });
  });

  it('serves no scheduled review and does not forecast ILO reviews', async () => {
    expect(REVIEWS_IN_ANKI).toBe(true);
    expect(dueKeys([item('q')])).toEqual(new Set());
    expect(reviewForecast([item('q')], Date.now())).toEqual([]);
    await expect(nextItem({ review: true, record: { moduleId: 'M' }, served: [], retry: [] } as any)).resolves.toBeNull();
    expect(computeGame([], [], Date.now()).quests.some((q) => q.id === 'review5')).toBe(false);
  });

  it('uses Anki due and today answers for the daily target', () => {
    const now = new Date(2026, 11, 29, 12).getTime();
    cacheStatus(status(now, { [ankiDayKey(now)]: { M: 7 } }, { M: 12 }));
    expect(reviewCounts([item('q')], [], now, 'M')).toMatchObject({ dueNow: 12, dueMinutes: 5, reviewsToday: 7 });
  });

  it('never calls a day missed when Anki was last read during it, or only the status was updated since', () => {
    const noon = (d: number) => new Date(2026, 11, d, 12).getTime();
    const anki = { ...status(noon(28), { '2026-12-26': { M: 5 } }, {}), readAt: noon(27) };
    const { streakInfo } = computeGame([], [], noon(28), [], [], [], anki);
    expect(streakInfo.missedInARow).toBe(0);
    expect(streakInfo.streak).toBe(1);
  });
  it('counts genuine Anki answers for streaks, and treats days after a stale snapshot as unknown', () => {
    const now = new Date(2026, 11, 29, 12).getTime();
    const lastKnown = new Date(2026, 11, 27, 12).getTime();
    const file = status(lastKnown, { [ankiDayKey(lastKnown)]: { M: 3 } }, {});
    const game = computeGame([], [], now, [], [], [], file);
    expect(game.streak).toBe(1);
    expect(game.streakInfo.days.find((d) => d.key === '2026-12-28')?.status).toBe('today');
    expect(game.streakInfo.studiedToday).toBe(false);
  });

  it('treats past inactive days as missed when no Anki status has ever arrived', () => {
    const now = new Date(2026, 11, 29, 12).getTime();
    const active = { id: 'a', itemId: 'q', moduleId: 'M', iloIds: ['I'], sessionId: 's', at: new Date(2026, 11, 27, 12).getTime(), confidence: 3, score: 1, response: 'A', firstExposure: true, transfer: true, level: 1, durationMs: 1, mark: { by: 'auto', score: 1, reasoning: '' } } as Attempt;
    const game = computeGame([active], [], now);
    expect(game.streak).toBe(0);
    expect(game.streakInfo.days.find((d) => d.key === '2026-12-28')?.status).toBe('missed');
  });

  it('starts the finish helper only once after an explicit finish click', () => {
    const launch = vi.fn();
    finishLectureToAnki('L1', launch);
    finishLectureToAnki('L1', launch);
    expect(launch).toHaveBeenCalledTimes(1);
    expect(launch).toHaveBeenCalledWith('finish', 'L1');
  });

  it('polls every ten seconds until the clicked lecture is sent', async () => {
    vi.useFakeTimers();
    const clickedAt = Date.now();
    const writing = { ...status(clickedAt + 1, {}, {}), lectures: { L1: { state: 'writing' as const, cards: 0, at: clickedAt + 1 } } };
    const sent = { ...status(clickedAt + 2, {}, {}), lectures: { L1: { state: 'sent' as const, cards: 12, at: clickedAt + 2 } } };
    const refresh = vi.fn().mockResolvedValueOnce(writing).mockResolvedValueOnce(sent);
    pollForAnkiReply('L1', clickedAt, refresh);
    expect(ankiPollState('L1')).toMatchObject({ active: true, writing: false });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(ankiPollState('L1')).toMatchObject({ active: true, writing: true });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(ankiPollState('L1')).toMatchObject({ active: false, failed: false });
    expect(refresh).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('shows a failed poll after four minutes with no helper reply', async () => {
    vi.useFakeTimers();
    pollForAnkiReply('L1', Date.now(), vi.fn().mockResolvedValue(null));
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(ankiPollState('L1')).toMatchObject({ active: false, failed: true });
    vi.useRealTimers();
  });

  it('does not apply forgetting to ILO mastery', () => {
    const q = item('q');
    const attempt = { id: 'a', itemId: 'q', moduleId: 'M', iloIds: ['I'], sessionId: 's', at: Date.now() - 30 * DAY, confidence: 3, response: 'A', score: 1, firstExposure: true, transfer: true, level: 1, durationMs: 1, mark: { by: 'auto', score: 1, reasoning: '' } } as Attempt;
    expect(estimateMastery([attempt], new Map([['q', q]])).retention).toBe(1);
  });

  it('keeps in-lesson wrong-answer retries and MCQ paper practice', () => {
    const q = { ...item('q'), sectionId: 'S', pointIndex: 0 };
    const section = { id: 'S', moduleId: 'M', lectureId: 'L', iloId: 'I', order: 0, points: [{ text: 'first' }, { text: 'second' }], itemIds: ['q'], readTo: 1 } as any;
    const retry = nextLessonStep({ section, items: new Map([['q', q]]), latest: new Map([['q', { score: 0.2, at: 1 }]]), askedThisSitting: ['other'], reviewPool: [item('old')] });
    expect(retry).toMatchObject({ kind: 'item', item: { id: 'q' }, review: false });

    const learned = { ...item('learned'), point: 'P', seenCount: 1 };
    const exam = { ...item('exam'), point: 'P', status: 'exam' as const };
    expect(paperPool([learned, exam], () => true, [], 'M')).toContainEqual(exam);
    expect(markAnswer(exam, [0]).mark.score).toBe(1);
  });

  it('keeps the newest anki:send request through a snapshot merge', () => {
    const older = emptySnapshot(), newer = emptySnapshot();
    older.stores.kv.push({ key: 'anki:send:L1', value: { at: 10 } });
    newer.stores.kv.push({ key: 'anki:send:L1', value: { at: 20 } });
    expect(mergeSnapshots(older, newer).stores.kv).toContainEqual({ key: 'anki:send:L1', value: { at: 20 } });
  });

  it('round-trips anki:send through syncOnce', async () => {
    __resetDbForTests();
    const d = await db();
    await d.put('kv', { at: 123 }, 'anki:send:L1');
    const remote = new MemoryRemote();
    await syncOnce(remote, 'mac');
    await d.clear('kv');
    __resetDbForTests();
    await syncOnce(remote, 'phone');
    expect(await (await db()).get('kv', 'anki:send:L1')).toEqual({ at: 123 });
  });
});
