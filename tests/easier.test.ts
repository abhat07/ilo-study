import { describe, expect, it } from 'vitest';
import { splitTerms, needsSimple, simpleStep } from '../src/learn/simple';
import { maskLabel, builtTo, canRebuild, rebuildStart } from '../src/learn/buildUp';
import type { LearnSection, Visual } from '../src/types';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { __resetDbForTests, db } from '../src/db';
import { setBackend } from '../src/ai/client';
import { writeSimple, simpleFor } from '../src/learn/simple';

const section = (points: LearnSection['points'], visual: Visual): LearnSection => ({ id: 's', moduleId: 'm', lectureId: 'l', iloId: 'i', order: 1, title: 'T', intro: '', points, visual, chunkIds: [], itemIds: [], updatedAt: 1 });
const visual: Visual = { kind: 'compare', title: 'Compare', columns: ['A', 'B'], items: [{ label: '5\' cap', detail: '5\' cap | added first' }, { label: '(+)', detail: '(+) strand | positive' }, { label: 'Tail', detail: 'Tail | end' }] };

describe('simple lesson lines and build-up diagrams', () => {
  it('splits terms without changing text, with longest overlap and regex punctuation', () => {
    const text = "The 5' cap and (+) bind; capping and CAP are separate.";
    const parts = splitTerms(text, [{ term: 'cap', meaning: '' }, { term: "5' cap", meaning: '' }, { term: '(+)', meaning: '' }]);
    expect(parts.map((p) => 'text' in p ? p.text : p.term).join('')).toBe(text);
    expect(parts.filter((p) => 'term' in p).map((p) => (p as { term: string }).term)).toEqual(["5' cap", '(+)','CAP']);
  });
  it('does not show stale simple text and requests missing points', () => {
    const s = section([{ text: 'Fresh text', quote: '', chunkId: '' }], visual);
    const rec = { upd: 1, points: [{ forText: 'Old text', line: 'stale', terms: [] }] };
    expect(simpleStep(rec, s.points[0].text)).toBeUndefined();
    expect(needsSimple(s, rec)).toBe(true);
  });
  it('drops invalid terms and overlong lines when writing', async () => {
    (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests();
    const s = section([{ text: 'A polymerase copies DNA.', quote: '', chunkId: '' }], visual);
    setBackend(async () => ({ steps: [
      { index: 1, line: Array(36).fill('word').join(' '), terms: [{ term: 'absent', meaning: 'not here' }, { term: 'DNA', meaning: '' }, { term: 'polymerase', meaning: 'an enzyme that copies DNA' }] },
      { index: 9, line: 'ignored', terms: [] },
    ] }));
    expect(await writeSimple(s)).toBe(true);
    const saved = await simpleFor(s);
    expect(saved?.points[0]).toEqual({ forText: s.points[0].text, line: '', terms: [{ term: 'polymerase', meaning: 'an enzyme that copies DNA' }] });
    expect((await (await db()).get('kv', 'simple:s') as any).at).toBeUndefined();
    setBackend(null);
  });
  it('masks label words and reveals built items cumulatively, preserving compare separators', () => {
    expect(maskLabel('DNA polymerase binds the template strand', 'polymerase strand')).toBe('DNA ____ binds the template ____');
    const points = [{ text: '', quote: '', chunkId: '', visualItem: 2 }, { text: '', quote: '', chunkId: '', visualItem: 0 }];
    const s = section(points, visual);
    expect(builtTo(s, -1).items.map((x) => x.label)).toEqual(['?', '(+)', '?']);
    expect(builtTo(s, 0).items.map((x) => x.label)).toEqual(['?', '(+)', 'Tail']);
    expect(builtTo(s, 1)).toBe(visual);
    expect(rebuildStart(visual).items[0].detail).toContain(' | ');
  });
  it('builds up parts diagrams too, and only offers a rebuild when every slot has a clue', () => {
    const parts: Visual = { ...visual, kind: 'parts', columns: [] };
    const pts = [0, 1, 2].map((visualItem) => ({ text: '', quote: '', chunkId: '', visualItem }));
    expect(builtTo(section(pts, parts), 0).items.map((x) => x.label)).toEqual(["5' cap", '?', '?']);
    const bare = visual.items.map((x) => ({ ...x, detail: '' }));
    expect(canRebuild(parts)).toBe(true);
    expect(canRebuild({ ...parts, items: bare })).toBe(false);
    expect(canRebuild({ ...parts, kind: 'process', items: bare })).toBe(true);
  });
});
