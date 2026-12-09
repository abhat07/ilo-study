import { describe, expect, it } from 'vitest';
import { addOnBase } from '../src/engine/marking';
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
  it('is null for diagram items', () => expect(addOnBase([att({})], { ...item, diagram: {} } as Item, now)).toBeNull());
  it('uses the latest attempt, not an older eligible one', () => {
    const old = att({ at: now - 120_000 });
    const latest = att({ at: now - 60_000, cls: 'first' });
    expect(addOnBase([latest, old], item, now)).toBeNull();
  });
});
