import { describe, expect, it } from 'vitest';
import { makeAgent, separate, step, pose, bakeSwim, bakeCss } from '../src/reef/swim';
import { rng } from '../src/reef/art';

const W = 480, SAND = 200;
const run = (agents: ReturnType<typeof makeAgent>[], secs: number, r: () => number, cursor: any = null) => { for (let t = 0; t < secs * 60; t++) step(agents, 1 / 60, cursor, SAND - 22, r); };

describe('fish steer themselves', () => {
  it('stay in the water for minutes on end, and actually move about', () => {
    const r = rng('t1');
    const fish = Array.from({ length: 8 }, (_, i) => makeAgent('fish', 'g' + i, 40 + i * 50, 60 + i * 10, 1, 12, 22, SAND - 22, W, r));
    const xs = new Set<number>();
    for (let k = 0; k < 120; k++) {
      run(fish, 1, r);
      for (const a of fish) {
        expect(a.x).toBeGreaterThan(-5); expect(a.x).toBeLessThan(W + 5);
        expect(a.y).toBeGreaterThan(10); expect(a.y).toBeLessThan(SAND);
        xs.add(Math.round(a.x / 60));
      }
    }
    expect(xs.size).toBeGreaterThan(5);
  });
  it('a school stays together', () => {
    const r = rng('t2');
    const school = Array.from({ length: 12 }, (_, i) => makeAgent('school', 'chromis', 200 + (i % 4) * 6, 90 + i, 0.7, 12, 25, SAND - 30, W, r));
    run(school, 60, r);
    const cx = school.reduce((s, a) => s + a.x, 0) / school.length;
    expect(Math.max(...school.map((a) => Math.abs(a.x - cx)))).toBeLessThan(90);
  });
  it('a fast cursor nearby makes a fish dart away, then glide with its tail nearly still', () => {
    const r = rng('t3');
    const a = makeAgent('fish', 'g', 200, 100, 1, 12, 22, SAND - 22, W, r);
    step([a], 1 / 60, { x: 215, y: 100, speed: 500 }, SAND - 22, r);
    expect(a.mode).toBe('dart');
    run([a], 0.6, r);
    expect(a.mode).toBe('glide');
    expect(a.x).toBeLessThan(200);
    run([a], 0.8, r);
    expect(a.amp).toBeLessThan(6);
  });
});

const mk = (kind: any, flags = '', y = 100, cruise = 8, y0 = 22, y1 = SAND - 22, r = rng('m' + kind + flags)) => makeAgent(kind, kind, 200, y, 1, cruise, y0, y1, W, r, flags);

describe('every kind moves its own way', () => {
  it('a shark patrols: keeps moving, stays level, never hovers or darts', () => {
    const r = rng('shark');
    const s = mk('shark', '', 100, 7.5);
    let moving = 0, maxPitch = 0;
    for (let t = 0; t < 120 * 60; t++) {
      step([s], 1 / 60, { x: s.x + 5, y: s.y, speed: 900 }, SAND - 22, r);
      if (Math.hypot(s.vx, s.vy) > 4) moving++;
      maxPitch = Math.max(maxPitch, Math.abs(s.pitch));
      expect(['cruise', 'burst']).toContain(s.mode);
    }
    expect(moving / (120 * 60)).toBeGreaterThan(0.85); // slows only while turning round
    expect(maxPitch).toBeLessThan(0.3);
  });
  it('sand animals walk the seabed and stay on it; their legs move while walking', () => {
    const r = rng('crab');
    const c = mk('crawl', 'claws,ant', SAND + 15, 5, SAND + 6, SAND + 26);
    c.x0 = 12; c.x1 = W - 12;
    const xs: number[] = [];
    let walked = 0;
    for (let t = 0; t < 90 * 60; t++) {
      step([c], 1 / 60, null, SAND - 22, r);
      xs.push(c.x);
      if (c.walk > 0.5) walked++;
      expect(c.y).toBeGreaterThanOrEqual(SAND + 5);
      expect(c.y).toBeLessThanOrEqual(SAND + 27);
    }
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(30);
    expect(walked).toBeGreaterThan(60);
  });
  it('a startled hermit crab hides, then comes back out', () => {
    const r = rng('hermit');
    const c = mk('crawl', 'hide,claws', SAND + 15, 5, SAND + 6, SAND + 26);
    step([c], 1 / 60, { x: c.x + 10, y: c.y, speed: 500 }, SAND - 22, r);
    run([c], 1, r);
    expect(c.hide).toBeGreaterThan(0.9);
    run([c], 15, r);
    expect(c.hide).toBeLessThan(0.1);
  });
  it('a startled octopus jets away', () => {
    const r = rng('octo');
    const o = mk('crawl', 'octo', SAND + 15, 4, SAND + 6, SAND + 26);
    o.x0 = 12; o.x1 = W - 12;
    step([o], 1 / 60, { x: o.x + 10, y: o.y, speed: 500 }, SAND - 22, r);
    expect(o.mode).toBe('jet');
    run([o], 1.5, r);
    expect(o.x).toBeLessThan(175);
  });
  it('jellies pulse up and sink, staying in the water', () => {
    const r = rng('jelly');
    const j = mk('jelly', 'noflip', 80, 2, 18, 140);
    let up = 0, down = 0;
    for (let t = 0; t < 60 * 60; t++) {
      const y = j.y;
      step([j], 1 / 60, null, SAND - 22, r);
      if (j.y < y) up++; else down++;
      expect(j.y).toBeGreaterThan(5); expect(j.y).toBeLessThan(160);
    }
    expect(up).toBeGreaterThan(200); expect(down).toBeGreaterThan(200);
  });
  it('the wobbegong rests on the sand most of the time', () => {
    const r = rng('wob');
    const w = mk('rest', '', SAND + 2, 6, SAND - 70, SAND + 2);
    let resting = 0;
    for (let t = 0; t < 300 * 60; t++) { step([w], 1 / 60, null, SAND - 22, r); if (w.mode === 'hover') resting++; }
    expect(resting / (300 * 60)).toBeGreaterThan(0.5);
  });
  it('dropped food sinks and a nearby fish swims over and eats it', () => {
    const r = rng('food');
    const fish = mk('fish', '', 100, 12);
    const food = [{ x: 260, y: 90 }];
    for (let t = 0; t < 20 * 60 && food.length; t++) step([fish], 1 / 60, null, SAND - 22, r, food);
    expect(food).toHaveLength(0);
  });
});

describe('animals keep out of each other', () => {
  const boxes = (a: any, b: any) => Math.abs(a.x + a.ox - b.x - b.ox) < a.rx + b.rx - 1 && Math.abs(a.y + a.oy - b.y - b.oy) < a.ry + b.ry - 1; // boxes are already 85% of the drawing, so a pixel of touching is not an overlap
  it('no two animals stay overlapped for more than a second, on the sand or in the water', () => {
    const r = rng('crowd');
    const sand = Array.from({ length: 10 }, (_, i) => {
      const a = makeAgent(i % 3 ? 'crawl' : 'fixed', 'c' + i, 40 + i * 40 + r() * 10, SAND + 6 + r() * 20, 1, 4, SAND + 6, SAND + 26, W, r, 'claws');
      a.x0 = 12; a.x1 = W - 12; a.rx = 11; a.ry = 6; a.oy = -6;
      return a;
    });
    const water = Array.from({ length: 16 }, (_, i) => {
      const a = makeAgent(i < 8 ? 'school' : 'fish', i < 8 ? 'chromis' : 'f' + i, 150 + (i % 4) * 3, 90 + i * 2, 0.7, 12, 22, SAND - 22, W, r);
      a.rx = 7; a.ry = 4;
      return a;
    });
    const all = [...sand, ...water];
    for (let k = 0; k < 300 && separate(all, 0.05, true); k++);
    const since = new Map<string, number>();
    let worst = 0;
    for (let t = 0; t < 90 * 60; t++) {
      step(all, 1 / 60, null, SAND - 22, r);
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const key = i + ':' + j;
        if (boxes(all[i], all[j])) { since.set(key, (since.get(key) ?? 0) + 1 / 60); worst = Math.max(worst, since.get(key)!); }
        else since.delete(key);
      }
    }
    expect(worst).toBeLessThan(1);
  });
});

describe('baked widget swimming', () => {
  const build = () => {
    const r = rng('bake');
    const agents = [makeAgent('fish', 'a', 100, 80, 1, 12, 22, SAND - 22, W, r), makeAgent('fixed', 'b', 50, 190, 1, 0, 22, SAND - 22, W, r)];
    const start = agents.map(pose);
    return { start, poses: bakeSwim(agents, SAND, r, 12, 1.5), css: "" };
  };
  it('is deterministic, starts where the animals start, and replays as CSS keyframes', () => {
    const a = build(), b = build();
    a.css = bakeCss(a.poses); b.css = bakeCss(b.poses);
    expect(a.poses).toEqual(b.poses);
    expect(a.css).toEqual(b.css);
    expect(a.poses.map((p) => p[0])).toEqual(a.start);
    expect(a.poses[0]).toHaveLength(8);
    expect(a.css).toMatch(/^@keyframes bk0\{0%\{transform:translate\(/);
  });
});
