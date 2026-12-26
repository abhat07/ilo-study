import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportBackup, importBackup } from '../src/backup';
import { __resetDbForTests, db } from '../src/db';
import { dayKey } from '../src/engine/streak';
import { emptySnapshot, mergeSnapshots } from '../src/sync/merge';
import { enforceReset } from '../src/sync/reset';
import type { Attempt } from '../src/types';
import { LANDMARKS, READY } from '../src/valley/ready';
import { SPECIES } from '../src/valley/species';
import { KINDS } from '../src/valley/animals';
import { ANIMALS, choosePick, countsOf, loadValley, newsFor, offerId, offersFor, ranked, recordFinishedLectures, START_KEY, type Rec } from '../src/valley/state';
import { Glider, Herd, homesFor } from '../src/valley/herd';
import * as world from '../src/valley/world';

const DAY = 86_400_000, NOW = new Date(2026, 10, 10, 12).getTime();
const GEN = 'LIFE50011', AMB = 'LIFE50016';
const essayTry = (lectureId: string, at: number, pct: number) => ({ at, upd: at, lectureId, moduleId: GEN, n: 0, answers: [], mark: { pct, parts: [], feedback: '', gaps: [] }, best: pct, counts: true });
const attempt = (at: number, i = 0, more: Partial<Attempt> = {}) => ({ id: `a${at}-${i}`, itemId: `i${i}`, moduleId: GEN, sessionId: 's', at, score: 1, response: 'x', confidence: 3, mark: { by: 'auto' }, ...more }) as unknown as Attempt;
const put = async (key: string, value: unknown) => { await (await db()).put('kv', value, key); };
const kv = async (prefix: string) => { const d = await db(), out: Record<string, any> = {}; for (const k of (await d.getAllKeys('kv')).map(String)) if (k.startsWith(prefix)) out[k] = await d.get('kv', k); return out; };
const answers = async (days: number[], each = 1) => { const d = await db(); for (const t of days) for (let i = 0; i < each; i++) await d.put('attempts', attempt(t + i * 1000, i)); };
const mods = async () => { const d = await db(); await loadValley(undefined, NOW - 400 * DAY); await d.delete('kv', START_KEY); return d.getAll('modules'); };
const idOf = (list: { id: string; short: string }[], what: string) => list.find((m) => m.id.includes(what) || m.short.toUpperCase().includes(what === GEN ? 'GEN' : 'AMB'))!.id;
const home = (id: string) => READY.find((r) => r.id === id)?.module;
const done = (n: number, tag: string) => Array.from({ length: n }, (_, i) => ({ lecture: { id: `${tag}${i}`, iloIds: ['o'] }, st: { done: true } }));

const ROOM = READY.reduce((s, r) => s + r.room, 0);
/** Every place taken, but for `free` of the first kind named. */
const fill = async (free: Record<string, number> = {}) => { for (const r of READY) for (let i = 0; i < r.room - (free[r.id] ?? 0); i++) await put(`valley:lec:${r.id}${i}`, { at: NOW, id: r.id, how: '' }); };
const box = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) };
beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });

describe('what can be earned', () => {
  it('the ready list matches the world: same animals, same number of places, a model and a small picture for each', () => {
    const room = new Map<string, number>();
    for (const p of world.PLACES) room.set(p.kind, (room.get(p.kind) ?? 0) + 1);
    expect(Object.fromEntries(READY.map((r) => [r.id, r.room]))).toEqual(Object.fromEntries(room));
    const models = Object.keys(import.meta.glob('../art/valley/pack/*.glb'));
    for (const r of READY) for (const part of ['walk', 'far']) expect(models).toContain(`../art/valley/pack/${r.id}-${part}.glb`);
    const stills = Object.keys(import.meta.glob('../src/valley/stills/*.webp'));
    for (const r of READY) expect(stills, 'make it with valley.still() in src/valley/viewer.ts').toContain(`../src/valley/stills/${r.id}.webp`);
    expect(LANDMARKS.map((l) => l.id.replace('-', ' ')).sort()).toEqual(Object.keys(world.LANDMARKS).sort());
  });
  it('the bank holds the 70 the plan keeps, each with a fact', () => {
    expect(new Set(SPECIES.map((s) => s.id)).size).toBe(70);
    for (const s of SPECIES) expect(s.fact.length).toBeGreaterThan(20);
    for (const gone of ['tyrannosaurus', 'smilodon', 'woolly-mammoth', 'meganeura']) expect(SPECIES.some((s) => s.id === gone)).toBe(false);
    expect(ANIMALS.filter((a) => a.rarity === 'rare').map((a) => a.id).sort()).toEqual(['archelon', 'carcharodontosaurus', 'mosasaurus', 'quetzalcoatlus', 'shonisaurus', 'spinosaurus', 'tanystropheus', 'therizinosaurus', 'yutyrannus']);
  });
  it('only the land animals are called dinosaurs, not the sea and sky ones or the Tanystropheus', () => {
    for (const a of ANIMALS) expect(/^Dinosaur/.test(a.group), a.id).toBe(home(a.id) === 'GEN' || a.id === 'spinosaurus');
  });
  it('every animal has a still or walking pose in the fact file model', () => {
    for (const a of ANIMALS) expect(KINDS[a.id]?.moves.Walk || KINDS[a.id]?.moves.Stop, a.id).toBeTruthy();
  });
});

describe('who is drawn', () => {
  it('only as many as you have, up to the room there is, and an animal behaves the same whoever else is there', () => {
    expect(homesFor(() => 0)).toEqual([]);
    expect(homesFor(() => 99)).toHaveLength(world.PLACES.length);
    expect(homesFor((k) => (k === 'triceratops' ? 2 : 0)).map((h) => h.kind)).toEqual(['triceratops', 'triceratops']);
    const seeds = (count: (k: string) => number) => { const out: Record<string, number> = {}; const h = new Herd(99, (kind, seed) => { out[kind] ??= seed; return new Glider(); }, homesFor(count)); return { out, stego: h.members.find((m) => m.kind === 'stegosaurus')! }; };
    const all = seeds(() => 99), one = seeds((k) => (k === 'stegosaurus' ? 1 : 0));
    expect(one.out.stegosaurus).toBe(all.out.stegosaurus);
    expect([one.stego.walker.x, one.stego.walker.z, one.stego.until]).toEqual([all.stego.walker.x, all.stego.walker.z, all.stego.until]);
  });
});

describe('arrivals', () => {
  it('a lecture brings an animal of its own module, new ones first, every third one rare, then any with room, then nothing', () => {
    for (const module of ['GEN', 'AMB'] as const) {
      const have = new Map<string, number>(), mine = READY.filter((r) => r.module === module), room = mine.reduce((s, r) => s + r.room, 0);
      for (let i = 0; i < ROOM; i++) {
        const a = ranked(`lecture ${i}`, have, { module, rare: i % 3 === 2 })[0];
        expect(home(a.id) === module).toBe(i < room);
        if (i === 2) expect(a.rarity).toBe('rare');
        if (i < mine.length) expect(have.has(a.id)).toBe(false);
        expect(have.get(a.id) ?? 0).toBeLessThan(a.room);
        have.set(a.id, (have.get(a.id) ?? 0) + 1);
      }
      expect(ranked('one more', have, { module })).toEqual([]);
    }
  });
  it('finished lectures from before arrive with their own date, in one message; past streaks, levels and essays do not count', async () => {
    const list = await mods(), g = idOf(list, GEN), a = idOf(list, AMB);
    await answers(Array.from({ length: 30 }, (_, i) => NOW - (i + 1) * DAY), 30);
    for (let i = 0; i < 4; i++) await put(`reef:lec:G${i}`, { at: NOW - (20 - i) * DAY, moduleId: g, index: i });
    await put('reef:lec:A0', { at: NOW - 3 * DAY, moduleId: a, index: 0 });
    await put('reef:boss:G0', { at: 1, upd: NOW - 5 * DAY, won: true, used: [] });
    const v = await loadValley(undefined, NOW);
    expect(v.game.level.level).toBeGreaterThan(2);
    expect(v.pending).toEqual([]);
    expect(v.places).toEqual([]);
    expect(v.creatures).toBe(5);
    const recs = await kv('valley:lec:');
    expect(recs['valley:lec:G0'].at).toBe(NOW - 20 * DAY);
    expect(home(recs['valley:lec:A0'].id)).toBe('AMB');
    expect(newsFor(Object.entries(recs) as [string, Rec][])).toEqual(["<b>5 animals</b> have arrived in your valley for the lectures you've finished"]);
    expect(await kv('valley:got:')).toEqual({});
    expect(Object.keys(await kv('reef:'))).toHaveLength(6); // the old records are left alone
  });
  it('a lecture finished now is saved once, even when two screens ask at the same moment', async () => {
    const g = idOf(await mods(), GEN);
    await Promise.all([recordFinishedLectures(g, done(3, 'L')), recordFinishedLectures(g, done(3, 'L')), loadValley(undefined, NOW)]);
    const v = await loadValley(undefined, NOW);
    expect(v.creatures).toBe(3);
    expect(v.owned).toHaveLength(3);
  });
});

describe('streaks, targets and essays', () => {
  it('a counted lecture essay after the valley starts brings its reward', async () => {
    await put(START_KEY, { at: NOW });
    await put('essay:try:X:' + NOW, essayTry('X', NOW, 70));
    await loadValley(undefined, NOW);
    const saved = await kv('valley:got:');
    expect(saved['valley:got:essay-first:X'].how).toBe('A First in a lecture essay');
    expect(saved['valley:got:bosses:1'].how).toBe('First essay passed');
  });

  it.each([[60, 'essay:X', false], [70, 'essay-first:X', true], [80, 'essay-top:X', true]] as const)('awards the correct essay animal tier at %i', async (pct, key, rare) => {
    await put(START_KEY, { at: NOW }); await put('essay:try:X:' + NOW, essayTry('X', NOW, pct));
    await loadValley(undefined, NOW);
    const saved = await kv('valley:got:');
    expect(saved[`valley:got:${key}`]).toBeTruthy();
    if (rare) expect(ANIMALS.find((a) => a.id === saved['valley:got:essay-first:X'].id)!.rarity).toBe('rare');
    if (pct === 80) expect(saved['valley:got:essay-first:X']).toBeTruthy();
  });

  it('a dispute that lifts a 2:1 to a high First brings two animals in all, not three', async () => {
    await put(START_KEY, { at: NOW }); await put('essay:try:X:' + NOW, essayTry('X', NOW, 65));
    await loadValley(undefined, NOW);
    await put('essay:try:X:' + NOW, essayTry('X', NOW, 85));
    await loadValley(undefined, NOW); await loadValley(undefined, NOW);
    expect(Object.keys(await kv('valley:got:essay')).sort()).toEqual(['valley:got:essay-first:X', 'valley:got:essay:X']);
  });

  it('practice tries never change essay rewards or XP', async () => {
    await put(START_KEY, { at: NOW }); await put('essay:try:X:' + NOW, { ...essayTry('X', NOW, 90), counts: false });
    const v = await loadValley(undefined, NOW);
    expect(await kv('valley:got:essay')).toEqual({}); expect(v.game.xp).toBe(0); expect(v.toward.essaysPassed).toBe(0);
  });

  it('count from the first opening, and a saved reward never turns into another animal', async () => {
    const g = idOf(await mods(), GEN), d = await db();
    await put(START_KEY, { at: NOW - 12 * DAY });
    await answers(Array.from({ length: 11 }, (_, i) => NOW - i * DAY));
    for (let i = 0; i < 7; i++) await put('target:done:' + dayKey(NOW - i * DAY), { at: NOW - i * DAY });
    await put('essay:try:X:' + (NOW - DAY), essayTry('X', NOW - DAY, 75));
    const first = await loadValley(undefined, NOW), saved = await kv('valley:got:');
    expect(first.places.map((p) => p.place.id).sort()).toEqual(['fern-marsh', 'fossil-cliff', 'nesting-ground']);
    expect(Object.keys(saved).sort()).toEqual(['essay-first:X', 'bosses:1', 'streak:10', 'streak:3', 'streak:7', 'target-week', 'target:3', 'target:7', 'xp:1', 'xp:2'].map((k) => 'valley:got:' + k).sort());
    expect(ANIMALS.find((a) => a.id === saved['valley:got:essay-first:X'].id)!.rarity).toBe('rare');
    await recordFinishedLectures(g, done(9, 'later'));
    for (const a of await d.getAll('attempts')) await d.delete('attempts', a.id);
    expect(await kv('valley:got:')).toEqual(saved);
    expect((await loadValley(undefined, NOW)).creatures).toBe(first.creatures + 9);
  });
  it('a landmark is never given twice: the second time an animal comes instead', async () => {
    await mods(); await put(START_KEY, { at: NOW - 12 * DAY });
    await put('valley:pick:2', { at: NOW - 11 * DAY, id: 'landmark:nesting-ground', how: 'Chosen at level 2' });
    await answers(Array.from({ length: 11 }, (_, i) => NOW - i * DAY));
    await loadValley(undefined, NOW);
    expect((await kv('valley:got:streak:10'))['valley:got:streak:10'].id).not.toContain('landmark:');
  });
});

describe('a full valley', () => {
  const later = NOW + DAY / 24;
  it('saves what you earn as waiting, shows no more animals than there is room for, and offers no choice it cannot show', async () => {
    const g = idOf(await mods(), GEN); await put(START_KEY, { at: NOW }); await fill();
    await answers([NOW + 60_000], 40);
    await recordFinishedLectures(g, done(1, 'late'));
    await put('essay:try:X:' + later, essayTry('X', later, 64));
    const v = await loadValley(undefined, later), got = await kv('valley:got:');
    expect(got['valley:got:essay:X'].id).toBe(''); expect(got['valley:got:bosses:1'].id).toBe('landmark:fossil-cliff');
    expect((await kv('valley:lec:late'))['valley:lec:late0'].id).toBe('');
    expect([v.creatures, v.toNext]).toEqual([ROOM, undefined]);
    for (const l of v.pending) expect(offersFor(l, countsOf(v)).every((o) => !('group' in o))).toBe(true); // landmarks only
    expect(v.waiting).toBe(Object.values({ ...got, ...(await kv('valley:lec:late')) }).filter((r) => !r.id).length + v.game.level.level - 1 - v.pending.length);
    expect((await loadValley(undefined, later)).waiting).toBe(v.waiting);
    expect(newsFor([['valley:got:essay:X', got['valley:got:essay:X']]])).toEqual(['Your valley is full, so this reward is waiting for room']);
  });
  it('lets the ones that waited in one a day, oldest first, however often it is opened', async () => {
    await mods(); await put(START_KEY, { at: NOW }); await fill({ triceratops: 3 });
    for (const [i, k] of ['a', 'b', 'c', 'd'].entries()) await put(`valley:got:${k}`, { at: NOW - 9 + i, id: '', how: 'x' });
    const inside = async (now: number) => { await Promise.all([loadValley(undefined, now), loadValley(undefined, now)]); await loadValley(undefined, now + 1000); return Object.entries(await kv('valley:got:')).filter(([, r]) => r.id === 'triceratops').map(([k]) => k.slice(-1)).sort().join(''); };
    expect(await inside(NOW)).toBe('a'); expect(await inside(NOW + DAY)).toBe('ab'); expect(await inside(NOW + 2 * DAY)).toBe('abc');
    expect(await inside(NOW + 3 * DAY)).toBe('abc'); // full again
    expect((await kv('valley:got:a'))['valley:got:a']).toEqual({ at: NOW - 9, id: 'triceratops', how: 'x', upd: NOW });
  });
  it('sync keeps an animal that has come in over the copy that still waits', () => {
    const A = emptySnapshot(), B = emptySnapshot(), key = 'valley:got:a';
    A.stores.kv = [{ key, value: { at: 5, id: '', how: 'x' } }]; B.stores.kv = [{ key, value: { at: 5, id: 'triceratops', how: 'x', upd: 9 } }];
    for (const m of [mergeSnapshots(A, B), mergeSnapshots(B, A)]) expect((m.stores.kv.find((k) => k.key === key)!.value as Rec).id).toBe('triceratops');
  });
  it('two exam runs bring a Therizinosaurus and another animal, both with room', async () => {
    const at = new Date(2027, 0, 11, 12).getTime(), list = await mods(); await put(START_KEY, { at: at - 30 * DAY });
    await answers(Array.from({ length: 10 }, (_, i) => at - i * DAY), 20);
    await loadValley(undefined, at);
    const runs = Object.entries(await kv('valley:got:season:exam')).map(([, r]) => r.id);
    expect(list.length).toBeGreaterThan(1); expect(runs).toHaveLength(2); expect(new Set(runs).size).toBe(2);
    expect((await loadValley(undefined, at)).owned.every((o) => o.count <= o.animal.room)).toBe(true);
  });
});

describe('level-ups', () => {
  it('offers three different things, new animals first, and only landmarks you do not have', () => {
    for (let level = 2; level < 40; level++) {
      const all = offersFor(level, new Map()), have = new Map([...READY.slice(0, 9).map((r) => [r.id, 1] as const), ['landmark:waterfall', 1] as const, ['landmark:fern-marsh', 1] as const, ['landmark:fossil-cliff', 1] as const, ['landmark:tidal-lagoon', 1] as const]);
      expect(new Set(all.map(offerId)).size).toBe(3);
      const later = offersFor(level, have).map(offerId);
      expect(new Set(later).size).toBe(3);
      expect(later.filter((id) => have.has(id))).toEqual([]);
      expect(later.filter((id) => id.startsWith('landmark:'))).toEqual(level % 4 === 2 ? ['landmark:nesting-ground'] : []);
    }
  });
  it('only levels reached after the first opening wait for a choice, and a choice is kept', async () => {
    await mods();
    await answers([NOW - 5 * DAY], 60);
    expect((await loadValley(undefined, NOW - 4 * DAY)).pending).toEqual([]);
    await answers([NOW - 3600_000], 200);
    const v = await loadValley(undefined, NOW);
    expect(v.pending.length).toBeGreaterThan(0);
    const level = v.pending[0], pick = offerId(offersFor(level, countsOf(v))[1]);
    await choosePick(level, pick);
    await choosePick(level, 'baryonyx'); // a second click changes nothing
    const after = await loadValley(undefined, NOW);
    expect(after.pending).not.toContain(level);
    expect((await kv('valley:pick:'))[`valley:pick:${level}`].id).toBe(pick);
  });
  it('a blank browser that opened the app first does not turn every past level into a choice', async () => {
    await mods();
    await loadValley(undefined, NOW - 10 * DAY); // blank, before its first sync
    await answers([NOW - 20 * DAY], 200); // then the history arrives
    const v = await loadValley(undefined, NOW);
    expect(v.game.level.level).toBeGreaterThan(1);
    expect(v.pending).toEqual([]);
  });
});

describe('sync, "Start again" and backup', () => {
  const row = (key: string, value: unknown) => ({ key, value });
  it('reef and valley records both survive a sync, and the earliest opening wins', () => {
    const A = emptySnapshot(), B = emptySnapshot();
    A.stores.kv = [row('valley:start', { at: 50 }), row('valley:lec:L', { at: 90, id: 'baryonyx', how: '' }), row('reef:pick:2', { at: 10, id: 'x' })];
    B.stores.kv = [row('valley:start', { at: 70 }), row('valley:lec:L', { at: 95, id: 'diplodocus', how: '' }), row('reef:boss:L', { at: 20, upd: 20, won: true, used: [] })];
    const kvs = Object.fromEntries(mergeSnapshots(A, B).stores.kv.map((k) => [k.key, k.value as any]));
    expect(Object.keys(kvs).sort()).toEqual(['reef:boss:L', 'reef:pick:2', 'valley:lec:L', 'valley:start']);
    expect(kvs['valley:start'].at).toBe(50);
    expect(kvs['valley:lec:L'].id).toBe('baryonyx');
    expect(mergeSnapshots(B, A).stores.kv).toEqual(expect.arrayContaining(mergeSnapshots(A, B).stores.kv));
  });
  it('an old app that drops the valley records from the shared copy loses nothing: the next sync puts them back', () => {
    const mine = emptySnapshot(), shared = emptySnapshot();
    mine.stores.kv = [row('valley:start', { at: 50 }), row('valley:got:streak:3', { at: 60, id: 'archelon', how: '' }), row('reef:pick:2', { at: 10, id: 'x' })];
    shared.stores.kv = mine.stores.kv.filter((k) => !k.key.startsWith('valley:'));
    expect(mergeSnapshots(mine, shared).stores.kv.map((k) => k.key).sort()).toEqual(['reef:pick:2', 'valley:got:streak:3', 'valley:start']);
  });
  it('"Start again" clears both, on this device and in the shared copy, and the valley then starts afresh', async () => {
    const A = emptySnapshot(), B = emptySnapshot();
    A.stores.kv = [row('valley:start', { at: 50 }), row('valley:lec:L', { at: 90, id: 'baryonyx' }), row('reef:pick:2', { at: 10 }), row('valley:lec:M', { at: 300, id: 'baryonyx' })];
    B.stores.kv = [row('progressResetAt', 200)];
    expect(mergeSnapshots(A, B).stores.kv.map((k) => k.key).sort()).toEqual(['progressResetAt', 'valley:lec:M']);
    const g = idOf(await mods(), GEN);
    await put('reef:lec:R', { at: NOW - DAY, moduleId: g, index: 0 });
    expect((await loadValley(undefined, NOW)).creatures).toBe(1);
    await enforceReset(NOW + 1000);
    const v = await loadValley(undefined, NOW + 2000);
    expect([v.creatures, v.pending.length]).toEqual([0, 0]);
    expect((await kv('valley:'))[START_KEY].at).toBe(NOW + 2000);
    await enforceReset(NOW + 1000); // the same reset again changes nothing
    expect((await kv('valley:'))[START_KEY].at).toBe(NOW + 2000);
  });
  it('a backup carries the valley', async () => {
    await put('valley:got:streak:3', { at: 60, id: 'archelon', how: '3-day streak' });
    const file = await exportBackup();
    (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests();
    await importBackup(file as any);
    expect((await kv('valley:got:'))['valley:got:streak:3'].id).toBe('archelon');
  });
});
