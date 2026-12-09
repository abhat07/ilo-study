/**
 * The data a question asks you to read: a small table, or a line / bar / scatter chart drawn from it
 * (first column = x, every other column = one series). Charts can show the numbers underneath on request.
 */
import { useState } from 'preact/hooks';
import type { QData } from '../types';
import { EmptyState } from './EmptyState';

const num = (s: string) => {
  const n = Number(String(s).replace(/[,\s%]/g, '').replace(/[−–]/g, '-'));
  return Number.isFinite(n) ? n : null;
};

/** Round-number axis ticks covering lo..hi. */
function ticks(lo: number, hi: number, n = 5): number[] {
  if (lo === hi) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v < Math.ceil(hi / step) * step + step / 2; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}
const fmt = (v: number) => (Math.abs(v) >= 1e4 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(1) : String(Number(v.toPrecision(4))));

export function DataTable({ d }: { d: QData }) {
  return (
    <div class="data-table-wrap">
      <table class="data-table">
        <thead><tr>{d.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{d.rows.map((r, i) => <tr key={i}>{d.columns.map((_, j) => <td key={j}>{r[j] ?? ''}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function DataChart({ d }: { d: QData }) {
  const W = 340, H = 220, L = 46, R = 10, T = 10, B = 40;
  const series = d.columns.slice(1).map((name, k) => ({ name, k, ys: d.rows.map((r) => num(r[k + 1])) }));
  const xs = d.rows.map((r) => r[0]);
  const xNums = xs.map(num);
  const numericX = d.kind !== 'bar' && xNums.every((v) => v !== null);
  const cats = [...new Set(xs)];
  const allY = series.flatMap((s) => s.ys).filter((v): v is number => v !== null);
  if (!allY.length) return <DataTable d={d} />;
  const yt = ticks(Math.min(0, ...allY), Math.max(...allY));
  const [y0, y1] = [yt[0], yt[yt.length - 1]];
  const xt = numericX ? ticks(Math.min(...(xNums as number[])), Math.max(...(xNums as number[]))) : [];
  const px = (i: number, jitter = 0) => {
    if (numericX) return L + ((xNums[i]! - xt[0]) / (xt[xt.length - 1] - xt[0] || 1)) * (W - L - R);
    const band = (W - L - R) / cats.length;
    return L + band * (cats.indexOf(xs[i]) + 0.5) + jitter * band * 0.6;
  };
  const py = (v: number) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
  // scatter on categories (e.g. genotype groups): spread points sideways so they don't sit on top of each other
  const jitterOf = (i: number) => {
    if (numericX || d.kind !== 'scatter') return 0;
    const same = xs.slice(0, i).filter((x) => x === xs[i]).length;
    const total = xs.filter((x) => x === xs[i]).length;
    return total > 1 ? same / (total - 1) - 0.5 : 0;
  };
  const band = (W - L - R) / Math.max(1, cats.length);
  return (
    <svg class="data-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${d.title || 'Chart'}: ${d.yLabel} against ${d.xLabel}`}>
      {yt.map((v) => (
        <g key={v}>
          <line class="grid" x1={L} x2={W - R} y1={py(v)} y2={py(v)} />
          <text class="tick" x={L - 4} y={py(v) + 3} text-anchor="end">{fmt(v)}</text>
        </g>
      ))}
      {numericX
        ? xt.map((v) => <text key={v} class="tick" x={L + ((v - xt[0]) / (xt[xt.length - 1] - xt[0] || 1)) * (W - L - R)} y={H - B + 13} text-anchor="middle">{fmt(v)}</text>)
        : cats.map((c, i) => <text key={c} class="tick" x={L + band * (i + 0.5)} y={H - B + 13} text-anchor="middle">{c.length > 10 ? c.slice(0, 9) + '…' : c}</text>)}
      <line class="axis" x1={L} x2={W - R} y1={H - B} y2={H - B} />
      <line class="axis" x1={L} x2={L} y1={T} y2={H - B} />
      <text class="label" x={(L + W - R) / 2} y={H - 6} text-anchor="middle">{d.xLabel}</text>
      <text class="label" transform={`translate(11 ${(T + H - B) / 2}) rotate(-90)`} text-anchor="middle">{d.yLabel}</text>
      {series.map((s) => {
        if (d.kind === 'bar') {
          const w = (band * 0.7) / series.length;
          return s.ys.map((v, i) => v === null ? null : (
            <rect key={`${s.k}-${i}`} class={`s${s.k % 4}`} x={L + band * (cats.indexOf(xs[i]) + 0.15) + w * s.k} width={w}
              y={Math.min(py(v), py(0))} height={Math.abs(py(0) - py(v))} />
          ));
        }
        const pts = s.ys.map((v, i) => (v === null ? null : [px(i, jitterOf(i)), py(v)] as const)).filter((p): p is readonly [number, number] => !!p);
        return (
          <g key={s.k} class={`s${s.k % 4}`}>
            {d.kind === 'line' && <polyline points={pts.map((p) => p.join(',')).join(' ')} />}
            {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={d.kind === 'scatter' ? 3.2 : 2.6} />)}
          </g>
        );
      })}
    </svg>
  );
}

export function DataView({ d }: { d: QData }) {
  const [showNums, setShowNums] = useState(false);
  if (!d.rows.length) return <EmptyState icon="chart" text="No data to show." />;
  const chart = d.kind !== 'table';
  return (
    <figure class="data-view">
      <figcaption>
        {d.title && <b>{d.title}</b>}
        {d.hypothetical && <span class="tag">hypothetical data</span>}
      </figcaption>
      {chart ? <DataChart d={d} /> : <DataTable d={d} />}
      {chart && d.columns.length > 2 && (
        <div class="data-legend small">{d.columns.slice(1).map((c, k) => <span key={c}><i class={`s${k % 4}`} />{c}</span>)}</div>
      )}
      {chart && (
        <button class="btn ghost sm" onClick={() => setShowNums(!showNums)}>{showNums ? 'Hide the numbers' : 'Show the numbers'}</button>
      )}
      {chart && showNums && <DataTable d={d} />}
    </figure>
  );
}
