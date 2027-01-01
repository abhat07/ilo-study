import { describe, expect, it } from 'vitest';
import { moves, type Scene, sceneProblem, sentences, stageLengths, stateAt, tidy } from '../src/scenes/spec';
import { CATALOGUE } from '../src/scenes/catalogue';
import { about } from '../src/scenes/about';
import { final, readyScenes, sceneKey } from '../src/scenes/store';
import { isSyncedGameKey } from '../src/sync/reset';
import fixes from '../src/scenes/ready/fixes.json';
import l4 from '../src/scenes/ready/genetics-l4.json';
import l5 from '../src/scenes/ready/genetics-l5.json';
import amb5 from '../src/scenes/ready/amb-l5.json';
import { isFlat, picture } from '../src/scenes/flat';
import { newProblem } from '../src/scenes/write';

const shipped = [l4, l5, amb5].flatMap((x) => Object.entries(x)) as [string, Scene | null][];

const text = 'UvrB recruits UvrC, which cuts the damaged strand on either side of the lesion. The gap is filled in about 30 nucleotides.';
const good: Scene = { f: 'dna', names: { p1: 'UvrC' }, start: { lesion: 'bulky' }, stages: [{ set: { p1: 'left' }, show: ['p1'] }, { set: { gap: 12 } }] };

describe('lesson scenes', () => {
  it('wraps names sooner on a phone, where the words are drawn bigger', () => {
    const s: Scene = { f: 'chart', names: { a: 'control cells', b: 'treated cells', c: 'mutant cells', d: 'rescued cells' }, stages: [{ set: {} }] };
    expect(picture(s, 0, 0)).toContain('>control cells<');
    expect(picture(s, 0, 0, 1.5)).toContain('>control<');
  });

  it('never changes the words of a step', () => {
    for (const t of [text, ...Object.keys(l4)]) expect(sentences(t).join('')).toBe(t);
  });
  it('accepts a sound scene and turns down anything the 3D parts were not checked for', () => {
    expect(sceneProblem(good, text)).toBeNull();
    const bad = (o: object) => sceneProblem({ ...good, ...o }, text);
    expect(bad({ f: 'dragon' })).toBeTruthy();
    expect(bad({ start: { lesion: 'purple' } })).toBeTruthy();
    expect(bad({ start: { gap: 99 } })).toBeTruthy();
    expect(bad({ start: { gap: '5' } })).toBeTruthy();
    expect(bad({ stages: [] })).toBeTruthy();
    expect(bad({ stages: [{ show: ['nothing'] }] })).toBeTruthy();
    expect(bad({ stages: [{ say: 'cuts 45 nucleotides' }] })).toBeTruthy();
    expect(bad({ names: { gap: '45 nucleotides' } })).toBeTruthy(); // a number the step doesn't give
    expect(sceneProblem(null, text)).toBeTruthy();
  });
  it('every shipped scene passes the same checks as the Mac\'s', () => {
    for (const [t, s] of shipped) if (s) expect(newProblem(s, t), t).toBeNull();
  });
  it('every flat animation draws from start to end without a broken shape', () => {
    for (const [t, raw] of shipped) {
      if (!raw || !isFlat(raw)) continue;
      const s = tidy(raw);
      stageLengths(s).forEach((len, n) => { for (let k = 0; k <= 10; k++) { const svg = picture(s, n, len * k / 10); expect(svg, t).not.toMatch(/NaN|undefined|Infinity/); expect(svg.length).toBeGreaterThan(200); } });
    }
  });
  it('a chart is still with its bars in place; one that changes an amount already there moves', () => {
    const chart = (stages: Scene['stages'], start = {}) => tidy({ f: 'chart', names: { a: 'one', b: 'two' }, start, stages });
    const grown = chart([{ set: { a: 0.9 }, show: ['a'] }, { set: { b: 0.1 }, show: ['b'] }]);
    expect(moves(grown)).toBe(false); expect(grown.start).toMatchObject({ a: 0.9, b: 0.1 }); expect(grown.stages[0].show).toEqual(['b', 'a']);
    expect(moves(chart([{ set: { b: 0.2 } }], { a: 1, b: 1 }))).toBe(true);
  });
  it('turns down bars that disagree with the step, and movement with no caption', () => {
    const bars = (b: number) => newProblem({ f: 'chart', names: { a: 'one', b: 'two' }, start: { a: 1, b }, stages: [{ say: 'fewer errors' }] }, 'Accuracy improves about 100-fold.');
    expect(bars(0.1)).toContain('100-fold'); expect(bars(0.01)).toBeNull();
    expect(newProblem(good, text)).toContain('caption');
  });
  it('every correction is sound, and one that removes a scene is kept as null', async () => {
    for (const [text, scene] of Object.entries(fixes)) if (scene) expect(sceneProblem(scene, text), text).toBeNull();
    const removed = Object.entries(fixes).find(([, x]) => !x)![0];
    expect((await readyScenes('any'))[removed]).toBeNull();
  });
  it('a stage ends where the next one starts, with every change finished', () => {
    const end = stateAt(good, 0, stageLengths(good)[0]), next = stateAt(good, 1, 0);
    expect(end['p1.left']).toBeCloseTo(1); expect(end['p1.off']).toBeCloseTo(0); expect(next).toEqual(end);
  });
  it('every state has a label list and a starting value the checks accept', () => {
    for (const f of Object.values(CATALOGUE)) for (const k of Object.values(f.keys)) if (Array.isArray(k.is) && k.from !== undefined) expect(k.is).toContain(k.from);
  });
  it('shows the proofreading site only in a step about proofreading', () => {
    const at = (set: Record<string, number>) => picture({ f: 'polymerase', stages: [{ set }] }, 0, 0);
    expect(at({ added: 2 })).not.toContain('proofreading'); expect(at({ wrong: 1 })).toContain('proofreading');
  });
  it('gives every step something to look at: the thing it is about, and a sound picture of it', () => {
    const kind = (t: string, section = '') => { const s = about(t, section); expect(sceneProblem(s, t)).toBeNull(); return s.start?.kind ?? s.f; };
    expect(kind('DNA polymerase I has three activities.')).toBe('polymerase');
    expect(kind('RNA polymerase binds the promoter.')).toBe('rnapol');
    expect(kind('T4 DNA ligase joins the insert to the vector.')).toBe('ligase');
    expect(kind('The two viruses split about 30 years ago.')).not.toBe('argonaute');
    expect(kind('A cellular phosphatase removes the phosphate from eIF2.')).not.toBe('phosphatase');
    expect(kind('Exonucleases chew mRNA from one end.')).not.toBe('exonuclease'); // the model is an enzyme that works on DNA
    expect(kind('Each plaque comes from one phage.')).toBe('phage');
    expect(kind('Learn the order of the steps.', 'Histone marks')).toBe('nucleosome');
    expect(kind('Learn the order of the steps.')).toBe('dna');
  });
  it('lets a new scene replace an older correction, but not a removal or a hand-made one', () => {
    expect([{ x: good }, { x: null }, { x: { ...good, r: 3 } }, {}].map((r) => final(r as Record<string, Scene | null>, 'x'))).toEqual([false, true, true, false]);
  });
  it('syncs under a kind of record older versions of the app already keep', () => expect(isSyncedGameKey(sceneKey('L|GEN-1'))).toBe(true));
});
