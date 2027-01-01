import { describe, expect, it } from 'vitest';
import { clauses, type Scene, sceneProblem, stageLength, stateAt } from '../src/scenes/spec';
import { CATALOGUE } from '../src/scenes/catalogue';
import { readyScenes, sceneKey } from '../src/scenes/store';
import { isSyncedGameKey } from '../src/sync/reset';
import fixes from '../src/scenes/ready/fixes.json';
import l4 from '../src/scenes/ready/genetics-l4.json';

const text = 'UvrB recruits UvrC, which cuts the damaged strand on either side of the lesion. The gap is filled in about 30 nucleotides.';
const good: Scene = { f: 'dna', names: { p1: 'UvrC' }, start: { lesion: 'bulky' }, stages: [{ to: 1, set: { p1: 'left' }, show: ['p1'] }, { to: 2, set: { gap: 12 } }] };

describe('lesson scenes', () => {
  it('never changes the words of a step', () => {
    for (const t of [text, ...Object.keys(l4)]) expect(clauses(t).join('')).toBe(t);
  });
  it('accepts a sound scene and turns down anything the 3D parts were not checked for', () => {
    expect(sceneProblem(good, text)).toBeNull();
    const bad = (o: object) => sceneProblem({ ...good, ...o }, text);
    expect(bad({ f: 'dragon' })).toBeTruthy();
    expect(bad({ start: { lesion: 'purple' } })).toBeTruthy();
    expect(bad({ start: { gap: 99 } })).toBeTruthy();
    expect(bad({ start: { gap: '5' } })).toBeTruthy();
    expect(bad({ stages: [{ to: 1 }] })).toBeTruthy(); // would hide the end of the step
    expect(bad({ stages: [{ to: 2 }, { to: 1 }] })).toBeTruthy();
    expect(bad({ stages: [{ to: 2, show: ['nothing'] }] })).toBeTruthy();
    expect(bad({ names: { gap: '45 nucleotides' } })).toBeTruthy(); // a number the step doesn't give
    expect(sceneProblem(null, text)).toBeTruthy();
  });
  it('every shipped L4 scene is sound', () => {
    for (const [t, s] of Object.entries(l4)) expect(sceneProblem(s, t), t).toBeNull();
  });
  it('every correction is sound, and one that removes a scene is kept as null', async () => {
    for (const [text, scene] of Object.entries(fixes)) if (scene) expect(sceneProblem(scene, text), text).toBeNull();
    const removed = Object.entries(fixes).find(([, x]) => !x)![0];
    expect((await readyScenes('any'))[removed]).toBeNull();
  });
  it('a stage ends where the next one starts, with every change finished', () => {
    const end = stateAt(good, 0, stageLength(good.stages[0])), next = stateAt(good, 1, 0);
    expect(end['p1.left']).toBeCloseTo(1); expect(end['p1.off']).toBeCloseTo(0); expect(next).toEqual(end);
  });
  it('every state has a label list and a starting value the checks accept', () => {
    for (const f of Object.values(CATALOGUE)) for (const k of Object.values(f.keys)) if (Array.isArray(k.is) && k.from !== undefined) expect(k.is).toContain(k.from);
  });
  it('syncs under a kind of record older versions of the app already keep', () => expect(isSyncedGameKey(sceneKey('L|GEN-1'))).toBe(true));
});
