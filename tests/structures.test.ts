import { describe, expect, it } from 'vitest';
import { earnedStructures, kelpGrowth, STRUCTURES } from '../src/reef/structures';
import { offersFor } from '../src/reef/state';
import { PINNACLE_LEVEL, ROCK_PINNACLE } from '../src/reef/catalogue';

const none = { bossWins: 0, bestTarget: 0, longestStreak: 0, modulesFinished: 0, pinnacle: false };

describe('reef structures', () => {
  it('a new reef has none; each rule unlocks exactly its structure', () => {
    expect(earnedStructures(none)).toEqual([]);
    expect(earnedStructures({ ...none, bossWins: 1 })).toEqual(['bommie']);
    expect(earnedStructures({ ...none, bossWins: 5 })).toEqual(['bommie', 'sponges']);
    expect(earnedStructures({ ...none, bestTarget: 7 })).toEqual(['seawhips']);
    expect(earnedStructures({ ...none, longestStreak: 10 })).toEqual(['mangroves']);
    expect(earnedStructures({ ...none, longestStreak: 21 })).toEqual(['mangroves', 'basalt']);
    expect(earnedStructures({ ...none, pinnacle: true })).toEqual(['pinnacle']);
    expect(earnedStructures({ ...none, modulesFinished: 1 })).toEqual(['wreck']);
    expect(earnedStructures({ ...none, modulesFinished: 2 })).toEqual(['wreck', 'vents']);
  });
  it('one below each threshold earns nothing', () => {
    expect(earnedStructures({ bossWins: 0, bestTarget: 6, longestStreak: 9, modulesFinished: 0, pinnacle: false })).toEqual([]);
  });
  it('there are exactly 8, as agreed', () => expect(STRUCTURES).toHaveLength(8));
});

describe('kelp', () => {
  it('grows with lectures finished across modules and reaches the surface when all are done', () => {
    expect(kelpGrowth([{ done: 0, total: 9, complete: true }, { done: 0, total: 2, complete: false }], 20)).toBe(0);
    expect(kelpGrowth([{ done: 9, total: 9, complete: true }, { done: 10, total: 2, complete: false }], 20)).toBeCloseTo(19 / 29);
    expect(kelpGrowth([{ done: 9, total: 9, complete: true }, { done: 12, total: 12, complete: true }], 20)).toBe(1);
    expect(kelpGrowth([], 20)).toBe(0);
  });
});

describe('the rock pinnacle at level 10', () => {
  it('is one of the three choices at level 10 only, until you have it', () => {
    expect(offersFor(PINNACLE_LEVEL, new Set()).map((o) => o.id)).toContain(ROCK_PINNACLE.id);
    expect(offersFor(PINNACLE_LEVEL, new Set())).toHaveLength(3);
    expect(offersFor(PINNACLE_LEVEL - 1, new Set()).map((o) => o.id)).not.toContain(ROCK_PINNACLE.id);
    expect(offersFor(PINNACLE_LEVEL, new Set([ROCK_PINNACLE.id])).map((o) => o.id)).not.toContain(ROCK_PINNACLE.id);
  });
});
