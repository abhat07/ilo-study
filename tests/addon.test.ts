import { describe, expect, it } from 'vitest';
import { addOnBase, pastMisses } from '../src/engine/marking';
import type { Attempt, Item } from '../src/types';

const now = 10_000_000_000;
const item = { id: 'i', type: 'short' } as Item;
const att = (o: Partial<Attempt> & { cls?: string }): Attempt => ({
  id: String(o.at), itemId: 'i', at: now - 60_000, response: 'old answer',
  mark: { by: 'ai', score: 0.5, reasoning: '', exam: { cls: o.cls ?? '2:2', pct: 55 } },
  ...o,
}) as Attempt;

describe('addOnBase', () => {
  it('returns the last attempt when eligible', () => { const a = att({}); expect(addOnBase([a], item, now)).toBe(a); });
  it('is null after 2 hours', () => expect(addOnBase([att({ at: now - 2 * 3600_000 - 1 })], item, now)).toBeNull());
  it('is null when the last was a First', () => expect(addOnBase([att({ cls: 'first' })], item, now)).toBeNull());
  it('uses the latest attempt, not an older eligible one', () => {
    const old = att({ at: now - 120_000 });
    const latest = att({ at: now - 60_000, cls: 'first' });
    expect(addOnBase([latest, old], item, now)).toBeNull();
  });
});

describe('pastMisses', () => {
  const it2 = { id: 'i', iloIds: ['A', 'B'] } as Item;
  const pt = (n: string, awarded = false) => ({ point: n, awarded, reasoning: 'r' });
  const a = (at: number, ilo: string, points: ReturnType<typeof pt>[], by = 'ai'): Attempt => ({ id: String(at), at, itemId: "i", iloIds: [ilo], mark: { by, score: 0, points } }) as unknown as Attempt;
  it('filters by ILO and ai, newest first, dedupes, limits', () => {
    const list = [a(1, 'A', [pt('old')]), a(3, 'B', [pt('new'), pt('ok', true)]), a(2, 'Z', [pt('other')]), a(4, 'A', [pt('self')], 'self'), a(5, 'A', [pt('new'), pt('x')])];
    expect(pastMisses(list, it2)).toEqual(['new (r)', 'x (r)', 'old (r)']);
    expect(pastMisses(list, it2, 1)).toEqual(['new (r)']);
  });
  it('skips the latest attempt at the item when re-marking', () => {
    const list = [a(1, 'A', [pt('old')]), { ...a(5, 'A', [pt('self')]), itemId: 'i' } as Attempt];
    expect(pastMisses(list, it2, 5, true)).toEqual(['old (r)']);
  });
  it('ignores missed drawing marks from before diagrams were dropped', () => {
    expect(pastMisses([a(1, 'A', [pt('Diagram: a labelled operon'), pt('real')])], it2)).toEqual(['real (r)']);
  });
});
