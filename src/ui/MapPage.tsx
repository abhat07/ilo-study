/** Concept map: every ILO of a module coloured by how well you know it, with what connects to what. */
import { useState } from 'preact/hooks';
import { byModule, db } from '../db';
import { estimateMastery, type MasteryEstimate } from '../engine/mastery';
import { conceptGraph, type MapNode } from '../learn/map';
import { moduleAims } from '../plan/store';
import { TopBar, go, useLive } from './common';
import { PageTitle } from './EmptyState';

const COLOUR: Record<MasteryEstimate['label'], string> = {
  Secure: 'var(--ok)', 'Getting there': 'var(--brand-3)', Shaky: 'var(--brand)', 'Not yet': 'var(--miss)', 'No evidence': 'var(--line)',
};
const COL_W = 170, ROW_H = 78, TOP = 120, PAD = 50;

async function load(moduleId: string) {
  const [mod, ilos, lectures, chunks, sections, aims, attempts, items] = await Promise.all([
    (await db()).get('modules', moduleId), byModule('ilos', moduleId), byModule('lectures', moduleId), byModule('chunks', moduleId),
    byModule('sections', moduleId), moduleAims(moduleId), byModule('attempts', moduleId), byModule('items', moduleId),
  ]);
  const im = new Map(items.map((i) => [i.id, i]));
  const mastery = new Map(ilos.map((i) => [i.id, estimateMastery(attempts.filter((a) => a.iloIds.includes(i.id)), im)]));
  return { mod, mastery, ...conceptGraph(ilos.sort((a, b) => a.order - b.order), lectures, chunks, sections, aims) };
}

export function MapPage({ moduleId }: { moduleId: string }) {
  const data = useLive(() => load(moduleId), [moduleId]);
  const [sel, setSel] = useState<string | null>(null);
  if (!data) return <TopBar title="Concept map" back={`/m/${moduleId}`} />;
  const { nodes, edges, cols, mastery, mod } = data;
  const hasAims = nodes.some((n) => n.kind === 'aim');
  const top = hasAims ? TOP : 50;
  const pos = (n: MapNode) => ({ x: PAD + 15 + n.col * COL_W, y: n.kind === 'aim' ? 40 : top + n.row * ROW_H });
  const at = new Map(nodes.map((n) => [n.id, pos(n)]));
  const rows = Math.max(1, ...nodes.filter((n) => n.kind === 'ilo').map((n) => n.row + 1));
  const W = PAD * 2 + 30 + Math.max(0, cols.length - 1) * COL_W, H = top + (rows - 1) * ROW_H + 60;
  const linked = new Set(sel ? edges.filter((e) => e.a === sel || e.b === sel).flatMap((e) => [e.a, e.b]) : []);
  const chosen = nodes.find((n) => n.id === sel);
  const m = chosen?.kind === 'ilo' ? mastery.get(chosen.id) : undefined;
  return (
    <div>
      <TopBar title={`Concept map · ${mod?.short ?? ''}`} back={`/m/${moduleId}`} />
      <div class="wrap">
        <PageTitle title="Concept map" sub={mod?.name} />
        <p class="small muted">
          Each dot is an ILO, coloured by how well you know it, in its lecture's column{hasAims ? ', with the module-wide ILOs on top' : ''}.
          Lines join ILOs taught by the same slides or transcript{hasAims ? ', and dashed lines show which module-wide ILO each one feeds' : ''}. Tap a dot.
        </p>
        <div class="legend small">
          {(Object.keys(COLOUR) as MasteryEstimate['label'][]).map((l) => <span key={l}><i style={{ background: COLOUR[l] }} />{l}</span>)}
        </div>
        <div class="map-scroll">
          <svg class="cmap" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="Concept map of the module's ILOs">
            {cols.map((c, i) => <text key={c + i} class="cmap-col" x={PAD + 15 + i * COL_W} y={top - 34} text-anchor="middle">{c}</text>)}
            {edges.map((e) => {
              const a = at.get(e.a)!, b = at.get(e.b)!;
              const on = sel && (e.a === sel || e.b === sel);
              const bend = e.kind === 'shared' && a.x === b.x ? 40 : 0; // same lecture: curve round the side
              return (
                <path key={e.a + e.b} class={`cmap-edge ${e.kind}` + (on ? ' on' : sel ? ' dim' : '')} stroke-width={e.kind === 'shared' ? Math.min(1 + e.weight / 2, 5) : 1.5}
                  d={`M${a.x},${a.y} Q${(a.x + b.x) / 2 + bend},${(a.y + b.y) / 2} ${b.x},${b.y}`} />
              );
            })}
            {nodes.map((n) => {
              const p = at.get(n.id)!;
              const fill = n.kind === 'aim' ? 'var(--reflect)' : COLOUR[mastery.get(n.id)?.label ?? 'No evidence'];
              return (
                <g key={n.id} class={'cmap-node' + (sel === n.id ? ' sel' : sel && !linked.has(n.id) ? ' dim' : '')} tabIndex={0} role="button"
                  aria-label={`${n.id}: ${n.text}`} onClick={() => setSel(sel === n.id ? null : n.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(sel === n.id ? null : n.id); } }}>
                  <title>{n.text}</title>
                  {n.kind === 'aim' ? <rect x={p.x - 13} y={p.y - 13} width={26} height={26} rx={6} fill={fill} /> : <circle cx={p.x} cy={p.y} r={13} fill={fill} />}
                  <text x={p.x} y={p.y + 29} text-anchor="middle" class="cmap-label">{n.id}</text>
                  <text x={p.x} y={p.y + 42} text-anchor="middle" class="cmap-sub">{n.text.length > 26 ? n.text.slice(0, 25).trimEnd() + '…' : n.text}</text>
                </g>
              );
            })}
          </svg>
        </div>
        {chosen && (
          <div class="card">
            <h3>{chosen.id}{chosen.kind === 'aim' ? ' · module-wide' : ''}</h3>
            <p class="small">{chosen.text}</p>
            {m && <p class="small"><b style={{ color: m.label === 'No evidence' ? 'var(--muted)' : COLOUR[m.label] }}>{m.label}</b> <span class="muted">· {m.explanation[0] ?? ''}</span></p>}
            <p class="small muted">Connected to: {[...linked].filter((x) => x !== chosen.id).join(', ') || 'nothing yet'}</p>
            {chosen.lectureId && <button class="btn primary" onClick={() => go(`/m/${moduleId}/l/${chosen.lectureId}`)}>Open the lesson</button>}
          </div>
        )}
      </div>
    </div>
  );
}
