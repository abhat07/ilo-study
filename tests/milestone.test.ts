import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests } from '../src/db';
import { earnedSince, milestones, nudgeFor, seenOf } from '../src/valley/milestone';
import { loadValley, type ValleyState } from '../src/valley/state';

beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });

describe('study milestones', () => {
  it('orders the nearest milestone first and keeps the level when the valley is full', async () => {
    const v = await loadValley();
    const nearLevel = { ...v, game: { ...v.game, xp: v.game.level.next - 10 } };
    expect(milestones(nearLevel)[0].key).toMatch(/^level:/);
    const full = { ...v, toNext: undefined };
    expect(milestones(full).some((m) => m.key.startsWith('level:'))).toBe(true);
  });

  it('names an arrived animal and a new level', async () => {
    const v = await loadValley();
    const from = seenOf(v);
    const after = { ...v, toward: { ...v.toward, xp: from.xp + 500 }, game: { ...v.game, level: { ...v.game.level, level: from.level + 1 } }, recent: [{ key: `valley:got:xp:${from.xp}`, name: 'Gallimimus', id: 'gallimimus', how: '', at: 0 }, ...v.recent] } as ValleyState;
    expect(earnedSince(from, after)).toEqual(['Gallimimus', `Level ${from.level + 1}`]);
  });

  it('nudges only when the nearest milestone fits the answer window', async () => {
    const v = await loadValley();
    const close = { ...v, toNext: v.toward.perAnswer * 3 };
    expect(nudgeFor(close, { asked: false, answered: 1 })).toBeDefined();
    expect(nudgeFor(close, { asked: true, answered: 1 })).toBeUndefined();
    expect(nudgeFor(close, { asked: false, answered: 0 })).toBeUndefined();
    expect(nudgeFor({ ...close, toNext: v.toward.perAnswer * 4 }, { asked: false, answered: 1 })).toBeUndefined();
    expect(nudgeFor(close, { asked: false, answered: 1, left: 2 })).toBeUndefined();
  });
});
