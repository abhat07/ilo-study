// The living valley: every kind has a way of life, a new one lives like the rest, and an animal that is followed does something at once. How busy each part of the valley is, and the scenes have files of their own (valleyLifeForest and so on).
import { describe, expect, it } from 'vitest';
import { GAIT, Herd } from '../src/valley/herd';
import { HABITS, MOUTH } from '../src/valley/habits';
import { LIFE, WAYS } from '../src/valley/life';
import { PLACES, plants, STANDINS } from '../src/valley/world';
import { ask, FIRST } from '../src/valley/doings';
import { moverOf } from './helpers/valleyActs';
import { Meter } from './helpers/valleyBusy';
import { hold, lively, living, valley } from './helpers/valleyLife';

const KINDS = [...new Set(PLACES.map((p) => p.kind))];
it('knows how every animal lives', () => {
  const missing = KINDS.flatMap((k) => { const l = LIFE[k]; return !l ? [`${k}: no entry in LIFE`] : [...(WAYS[l.way] ? [] : [`${k}: no such way of life as ${l.way}`]), ...(l.why.length > 20 ? [] : [`${k}: "why" says too little`]), ...(['known', 'likely', 'guess'].includes(l.sure) ? [] : [`${k}: say how sure that is`]), ...((HABITS[k] ?? []).length > 1 ? [] : [`${k}: needs two or more acts of its own in HABITS`])]; });
  expect(missing).toEqual([]);
});

describe('an animal that is followed', () => {
  it.each(['forest', 'bend', 'plain', 'coast'])('is visibly doing something within five seconds, every one of them, in the %s', (area) => {
    const h = valley(living(area)), late: string[] = []; while (h.time < 40) h.step(1 / 60);
    for (const m of h.members) { h.watch(m); let seen = false; for (let k = 0; k < 300; k++) { h.step(1 / 60); if (k % 15 === 0 && Meter.visible(m)) seen = true; } if (!seen && !m.doing.rest) late.push(`${m.kind} at ${h.time | 0} s`); h.watch(undefined); for (let k = 0; k < 420; k++) h.step(1 / 60); }
    expect(late).toEqual([]);
  }, 600_000);
});

it('nothing starts in the first seconds, and in a group no two start the same thing at the same moment', () => {
  const h = new Herd(PLACES.length, moverOf); h.green = plants(); expect(h.time).toBeLessThan(FIRST); while (h.time < FIRST - 0.1) { h.step(1 / 60); expect(h.members.some((m) => m.doing.now || m.doing.rest || m.doing.heed)).toBe(false); }
  const was = h.members.map(() => ''), began = new Map<string, number>(), together: string[] = [];
  while (h.time < 200) { h.step(1 / 60); h.members.forEach((m, i) => { const n = m.doing.now?.habit; if ((n?.name ?? '') === was[i]) return; was[i] = n?.name ?? ''; if (!n || m.doing.game || m.doing.duel || m.route < 0) return; const key = `${m.kind} ${m.route} ${n.name}`, last = began.get(key) ?? -9; if (h.time - last < 0.3) together.push(`${key} at ${h.time.toFixed(1)}`); began.set(key, h.time); }); }
  expect(together).toEqual([]);
}, 600_000);

const LAND = (Object.keys(WAYS) as (keyof typeof WAYS)[]).filter((w) => !['seaHunter', 'longNeck', 'seaGiant', 'flyer'].includes(w));
it.each(LAND)('a new kind lives like the rest once it is named a %s, and needs nothing more', (way) => {
  const like = 'iguanodon', kind = `new ${way}`, route = PLACES.find((p) => p.kind === like)!.route; STANDINS[kind] = STANDINS[like]; GAIT[kind] = GAIT[like]; MOUTH[kind] = MOUTH[like]; LIFE[kind] = { way, home: ['forest', 'made up'], why: 'made up for this test', sure: 'guess' };
  const h = new Herd(1, (_, seed) => moverOf(like, seed), [{ kind, route, at: 10, n: 90 }]); h.green = plants(); hold(lively(h)); for (const t of [LIFE, STANDINS, GAIT, MOUTH] as Record<string, unknown>[]) delete t[kind];
}, 600_000);

it('a valley nobody lives in yet runs all the same', () => { const h = new Herd(0, moverOf); h.green = plants(); for (let i = 0; i < 3000; i++) h.step(1 / 5); expect(h.members).toHaveLength(0); });

it('a followed flyer or swimmer is never idle for long while its own act has to wait', () => {
  for (const kind of ['pteranodon', 'liopleurodon']) {
    const h = valley(living('coast')), m = h.members.find((o) => o.kind === kind && o.y)!, own = HABITS[kind][0]; while (h.time < 40) h.step(1 / 60);
    h.watch(m); let idle = 0, most = 0;
    for (let k = 0; k < 3600; k++) { m.doing.shown = -999; ask(h, m); h.begun.set(`${m.kind}${m.route}${own.name}`, h.time + 1); h.step(1 / 60); const d = m.doing; idle = d.now || d.watching(h.time) || d.rest || d.game || d.trip ? 0 : idle + 1 / 60; most = Math.max(most, idle); }
    expect(most, kind).toBeLessThan(3);
  }
}, 600_000);
