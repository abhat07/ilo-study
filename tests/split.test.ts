import { describe, expect, it } from 'vitest';
import { DETECTED, detectBreaks, partFile } from '../src/learn/split';
import { cuesToChunks, parseCues } from '../src/ingest/text';
import type { Chunk } from '../src/types';

const PCR = 'polymerase primers denaturation annealing extension template amplification thermocycler magnesium nucleotides'.split(' ');
const CAS = 'crispr guide rna cas9 nuclease pam cleavage repair homology knockout editing'.split(' ');
const words = (pool: string[], k: number) => Array.from({ length: 40 }, (_, j) => pool[(j * 7 + k) % pool.length]).join(' ');
/** Two-minute passages; `gapAt` adds a pause before that passage, `open` is said at its start. */
function transcript(n: number, opts: { switchAt?: number; gapAt?: number; gapSec?: number; open?: string } = {}): Pick<Chunk, 'text' | 'locator'>[] {
  let t = 0;
  return Array.from({ length: n }, (_, i) => {
    if (i === opts.gapAt) t += opts.gapSec ?? 0;
    const pool = opts.switchAt !== undefined && i >= opts.switchAt ? CAS : PCR;
    const text = (i === opts.gapAt && opts.open ? opts.open + ' ' : 'so the ') + words(pool, i);
    const c = { text, locator: { kind: 'time' as const, start: t, end: t + 120 } }; // real passages are cut at 2 minutes or 150 words
    t += 120;
    return c;
  });
}

describe('finding two lectures in one transcript', () => {
  it('finds the break: a long pause, "welcome back" and a new topic', () => {
    const best = detectBreaks(transcript(24, { switchAt: 13, gapAt: 13, gapSec: 600, open: 'Okay, welcome back everyone.' }))[0];
    expect(best.index).toBe(13);
    expect(best.score).toBeGreaterThanOrEqual(DETECTED);
    expect(best.reasons.join(' ')).toMatch(/10-minute pause.*welcome back/);
  });
  it('finds a change of topic even when the lecturer runs straight on', () => {
    expect(detectBreaks(transcript(24, { switchAt: 11 }))[0].index).toBe(11);
  });
  it('does not claim a break in a single lecture', () => {
    const best = detectBreaks(transcript(24))[0];
    expect(best.score).toBeLessThan(DETECTED);
  });
  it('needs enough transcript to judge', () => {
    expect(detectBreaks(transcript(4))).toEqual([]);
  });
});

describe('the two parts', () => {
  it('read back as the same passages with the original times', async () => {
    const part = transcript(6).slice(3) as Chunk[];
    const f = partFile(part, 'L8 transcript - PCR (second part)');
    expect(f.name).toBe('L8 transcript - PCR (second part).vtt');
    const back = cuesToChunks(parseCues(await f.text()));
    expect(back.map((c) => c.locator)).toEqual(part.map((c) => c.locator));
    expect(back.map((c) => c.text)).toEqual(part.map((c) => c.text));
  });
});
