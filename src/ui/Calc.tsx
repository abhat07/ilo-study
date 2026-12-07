/** A calculator beside data and calculation questions, like the one you'd have in the exam. Keyboard first. */
import { useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';

const FN: Record<string, (x: number) => number> = { sqrt: Math.sqrt, ln: Math.log, log: Math.log10, exp: Math.exp };

/** Evaluate + - × ÷ ^, brackets, sqrt ln log exp, pi, e and ans (the last result). Throws on anything else. */
export function calc(src: string, ans = 0): number {
  if (/[\d.]\s+[\d.]/.test(src)) throw new Error('missing sign between numbers'); // "2 3" is a typo, not 23
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/√/g, 'sqrt').replace(/\s+/g, '').toLowerCase();
  let i = 0;
  const eat = (c: string) => (s[i] === c ? (i++, true) : false);
  const expr = (): number => {
    let v = term();
    for (;;) { if (eat('+')) v += term(); else if (eat('-')) v -= term(); else return v; }
  };
  const term = (): number => {
    let v = unary();
    for (;;) { if (eat('*')) v *= unary(); else if (eat('/')) v /= unary(); else return v; }
  };
  const unary = (): number => (eat('-') ? -unary() : eat('+') ? unary() : power());
  const power = (): number => { const b = atom(); return eat('^') ? b ** unary() : b; };
  const atom = (): number => {
    if (eat('(')) { const v = expr(); if (!eat(')')) throw new Error('missing )'); return v; }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(s.slice(i));
    if (num) { i += num[0].length; return Number(num[0]); }
    const name = /^[a-z]+/.exec(s.slice(i))?.[0];
    if (!name) throw new Error('unexpected ' + (s[i] ?? 'end'));
    i += name.length;
    if (name === 'pi') return Math.PI;
    if (name === 'e') return Math.E;
    if (name === 'ans') return ans;
    if (!FN[name] || !eat('(')) throw new Error('unknown ' + name);
    const v = expr();
    if (!eat(')')) throw new Error('missing )');
    return FN[name](v);
  };
  const v = expr();
  if (i < s.length) throw new Error('unexpected ' + s[i]);
  return v;
}

const POS_KEY = 'calcPos';
const savedPos = (): { x: number; y: number } | null => { try { return JSON.parse(localStorage.getItem(POS_KEY) ?? 'null'); } catch { return null; } };
/** Keep it on screen when the window is smaller than when it was placed. */
const clampPos = (p: { x: number; y: number }, w = 240, h = 120) => ({ x: Math.max(0, Math.min(innerWidth - w, p.x)), y: Math.max(0, Math.min(innerHeight - h, p.y)) });

const show = (v: number) => (Number.isFinite(v) ? String(Number(v.toPrecision(10))) : 'error');

export function Calc() {
  const [line, setLine] = useState('');
  const [hist, setHist] = useState<{ q: string; a: number }[]>([]);
  const [err, setErr] = useState('');
  const box = useRef<HTMLInputElement>(null);
  const ans = hist[0]?.a ?? 0;
  // where you dragged it (remembered); null = its usual place
  const [pos, setPos] = useState(savedPos);
  const panel = useRef<HTMLElement>(null);
  const drag = (e: PointerEvent) => {
    const r = panel.current!.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    const move = (m: PointerEvent) => setPos(clampPos({ x: m.clientX - dx, y: m.clientY - dy }, r.width, r.height));
    const up = (m: PointerEvent) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      localStorage.setItem(POS_KEY, JSON.stringify(clampPos({ x: m.clientX - dx, y: m.clientY - dy }, r.width, r.height)));
    };
    e.preventDefault();
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };
  const reset = () => { localStorage.removeItem(POS_KEY); setPos(null); };
  const run = () => {
    if (!line.trim()) return;
    try { setHist([{ q: line, a: calc(line, ans) }, ...hist].slice(0, 6)); setLine(''); setErr(''); } catch (e) { setErr((e as Error).message); }
  };
  const put = (t: string) => { setLine(line + t); box.current?.focus(); };
  // floating, it's drawn on the page itself: inside the card (which slides in with a transform) fixed positions are off
  const floating = !!pos || matchMedia('(min-width: 1180px)').matches;
  const ui = (
    <aside ref={panel} class={'calc card' + (pos ? ' moved' : '')} aria-label="Calculator" style={pos ? { left: clampPos(pos).x + 'px', top: clampPos(pos).y + 'px' } : undefined}>
      <div class="calc-grip" title="Drag to move · double-click to put it back" onPointerDown={drag} onDblClick={reset}>⠿ Calculator</div>
      <div class="calc-hist">
        {[...hist].reverse().map((h, k) => (
          <button key={k} class="calc-row" title="Use this result" onClick={() => put(show(h.a))}><span>{h.q}</span><b>= {show(h.a)}</b></button>
        ))}
      </div>
      <input ref={box} class="calc-in" value={line} placeholder="e.g. 2*sqrt(0.16)" aria-label="Calculation"
        onInput={(e) => { setLine((e.target as HTMLInputElement).value); setErr(''); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } if (e.key === 'Escape') setLine(''); }} />
      <div class="small calc-err" aria-live="polite">{err}</div>
      <div class="calc-keys">
        {['√(', 'ln(', 'log(', 'exp(', '^', '(', ')', 'ans', '×', '÷'].map((k) => <button key={k} class="btn ghost sm" onClick={() => put(k)}>{k.length > 1 ? k.replace('(', '') : k}</button>)}
        <button class="btn ghost sm" onClick={() => { setLine(''); setErr(''); }}>C</button>
        <button class="btn primary sm" onClick={run}>=</button>
      </div>
    </aside>
  );
  return floating ? createPortal(ui, document.body) : ui;
}
