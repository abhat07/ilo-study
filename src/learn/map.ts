/**
 * Concept map of a module: its ILOs in lecture columns, the module-wide ILOs above them, and lines where
 * ILOs belong together. Two kinds of line, both from data already on the device:
 *   - an ILO feeds a module-wide ILO (its lesson says so)
 *   - two ILOs are taught by the same slides or transcript passages (at least 2 shared)
 */
import type { Chunk, Ilo, LearnSection, Lecture } from '../types';
import type { Aim } from '../plan/store';

export interface MapNode { id: string; kind: 'ilo' | 'aim'; text: string; col: number; row: number; lectureId?: string }
export interface MapEdge { a: string; b: string; kind: 'aim' | 'shared'; weight: number }

export function conceptGraph(ilos: Ilo[], lectures: Lecture[], chunks: Chunk[], sections: LearnSection[], aims: Aim[]): { nodes: MapNode[]; edges: MapEdge[]; cols: string[] } {
  const known = new Set(ilos.map((i) => i.id));
  const lecs = lectures.filter((l) => l.iloIds.some((id) => known.has(id))).sort((a, b) => a.number - b.number);
  const placed = new Set<string>();
  const nodes: MapNode[] = [];
  const cols: string[] = [];
  for (const L of lecs) {
    const ids = L.iloIds.filter((id) => known.has(id) && !placed.has(id));
    if (!ids.length) continue;
    ids.forEach((id, row) => {
      placed.add(id);
      nodes.push({ id, kind: 'ilo', text: ilos.find((i) => i.id === id)!.text, col: cols.length, row, lectureId: L.id });
    });
    cols.push(L.number ? `L${L.number}` : 'Other');
  }
  const rest = ilos.filter((i) => !placed.has(i.id));
  if (rest.length) {
    rest.forEach((i, row) => nodes.push({ id: i.id, kind: 'ilo', text: i.text, col: cols.length, row }));
    cols.push('Unplaced');
  }
  aims.forEach((a, k) => nodes.push({ id: a.id, kind: 'aim', text: a.text, col: aims.length > 1 ? (k * Math.max(cols.length - 1, 0)) / (aims.length - 1) : (cols.length - 1) / 2, row: -1 }));

  const edges: MapEdge[] = [];
  const aimIds = new Set(aims.map((a) => a.id));
  const aimPairs = new Set<string>();
  for (const s of sections) for (const a of s.aims ?? []) if (aimIds.has(a) && known.has(s.iloId) && !aimPairs.has(s.iloId + a)) {
    aimPairs.add(s.iloId + a);
    edges.push({ a: s.iloId, b: a, kind: 'aim', weight: 1 });
  }
  const shared = new Map<string, number>();
  for (const c of chunks) {
    if (c.status !== 'active') continue;
    const ids = [...new Set(c.iloIds)].filter((id) => known.has(id)).sort();
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) shared.set(ids[i] + '|' + ids[j], (shared.get(ids[i] + '|' + ids[j]) ?? 0) + 1);
  }
  for (const [k, n] of shared) if (n >= 2) { const [a, b] = k.split('|'); edges.push({ a, b, kind: 'shared', weight: n }); }
  return { nodes, edges, cols };
}
