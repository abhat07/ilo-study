import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { essaysToWrite } from '../src/learn/essays';
import { essayBatch, ESSAYS_PER_RUN } from '../src/learn/writer';
import { lectureOverview } from '../src/learn/overview';

vi.mock('../src/learn/overview', () => ({ lectureOverview: vi.fn() }));

const row = (id: string, number: number, done: boolean, started: boolean) => ({
  lecture: { id, moduleId: 'M', number, title: id, fileIds: [], iloIds: ['I'], updatedAt: 0 },
  st: { done, started },
});

beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });

describe('lecture essay writing order', () => {
  it('caps a whole writer run at four essays, including its remaining budget', () => {
    expect(ESSAYS_PER_RUN).toBe(4);
    expect(essayBatch([1, 2, 3, 4, 5, 6])).toEqual([1, 2, 3, 4]);
    expect(essayBatch([5, 6], 2)).toEqual([5, 6]);
  });
  it('writes missed essays first, then finished, then started, and stops after a 2:2', async () => {
    vi.mocked(lectureOverview).mockImplementation(async (id) => id === 'N' ? [row('missed elsewhere', 9, true, false) as any] : [
      row('started', 3, false, true) as any,
      row('finished', 2, true, false) as any,
      row('missed', 1, true, false) as any,
      row('passed', 4, true, false) as any,
    ]);
    const d = await db();
    await d.put('kv', { at: 1, upd: 1, lectureId: 'missed elsewhere', moduleId: 'N', n: 0, answers: [], mark: { pct: 45 }, best: 45, counts: true }, 'essay:try:missed elsewhere:1');
    await d.put('kv', { at: 1, upd: 1, lectureId: 'missed', moduleId: 'M', n: 0, answers: [], mark: { pct: 40 }, best: 40, counts: true }, 'essay:try:missed:1');
    await d.put('kv', { at: 2, upd: 2, lectureId: 'passed', moduleId: 'M', n: 0, answers: [], mark: { pct: 50 }, best: 50, counts: true }, 'essay:try:passed:2');
    await d.put('kv', { at: 3 }, 'essay:q:started:0');
    expect((await essaysToWrite(['M', 'N'])).map(({ lecture, n }) => [lecture.id, n])).toEqual([['missed', 1], ['missed elsewhere', 1], ['finished', 0]]);
  });
  it('writes the next two lectures of each module before you start them, after everything else, and no further', async () => {
    vi.mocked(lectureOverview).mockImplementation(async () => [row('started', 2, false, true), row('next', 3, false, false), row('after', 4, false, false), row('later', 5, false, false)] as any);
    expect((await essaysToWrite(['M'])).map((x) => x.lecture.id)).toEqual(['started', 'next', 'after']);
    await (await db()).put('kv', { at: 3 }, 'essay:q:next:0'); // once written, it doesn't move on to a third
    expect((await essaysToWrite(['M'])).map((x) => x.lecture.id)).toEqual(['started', 'after']);
  });
});
