/** A calculator beside data and calculation questions, like the one you'd have in the exam. Keyboard first. */
import { useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { Icon } from './Icon';
import type { Item } from '../types';

/** A number on its own or with a unit: "3 × 10^-8", "16-fold", "50ng". Not 5' or 3' ends, or names like T4 and 16S. */
const QUANTITY = /(?<![\w.])\d[\d.,]*(?!['′’\d])(?![A-Z])/;
/** Data, a number to type, or a choice between numbers. */
export const needsCalc = (i: Pick<Item, 'type' | 'data' | 'options'>) => !!i.data || i.type === 'number' || i.options.filter((o) => QUANTITY.test(o)).length >= 3;

const FN: Record<string, (x: number) => number> = { sqrt: Math.sqrt, ln: Math.log, log: Math.log10, exp: Math.exp };

const factorial = (n: number) => {
  if (n < 0 || !Number.isInteger(n)) throw new Error('! needs a whole number');
  if (n > 170) return Infinity; // too big for a number, and looping to it could hang the page
  let v = 1;
  for (let k = 2; k <= n; k++) v *= k;
  return v;
};

/** Evaluate + - × ÷ ^ ! %, brackets, sqrt ln log exp, pi, e and ans (the last result). Like Google's, "2π" multiplies
 *  and brackets left open at the end are closed. Throws on anything else. */
export function calc(src: string, ans = 0): number {
  if (/[\d.]\s+[\d.]/.test(src)) throw new Error('missing sign between numbers'); // "2 3" is a typo, not 23
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/√/g, 'sqrt').replace(/π/g, 'pi').replace(/\s+/g, '')
    .replace(/x(?!p\()/gi, '*'); // the letter x multiplies, except in "exp("
  let i = 0;
  const eat = (c: string) => (s[i] === c ? (i++, true) : false);
  let pct = false; // the term just read was a bare "10%"
  // as Google does it: 100+10% is 110 and 50+100-10% is 140 (10% of the term before), but 20%+30% is 0.5
  const expr = (): number => {
    let sum = 0, last = term(), lastPct = pct;
    for (;;) {
      const sign = eat('+') ? 1 : eat('-') ? -1 : 0;
      if (!sign) return sum + last;
      const t = sign * term();
      if (pct && !lastPct) last *= 1 + t;
      else { sum += last; last = t; lastPct = pct; }
    }
  };
  const close = () => { if (!eat(')') && i < s.length) throw new Error('missing )'); };
  // "2π", "2(3)", "(2)3" multiply; "1.2.3" is a typo
  const implied = () => /[a-z(]/i.test(s[i] ?? '') || (/[\d.]/.test(s[i] ?? '') && !/[\d.]/.test(s[i - 1]));
  const term = (): number => {
    let v = unary();
    for (;;) {
      if (eat('*')) v *= unary(); else if (eat('/')) v /= unary(); else if (implied()) v *= power(); else return v;
      pct = false;
    }
  };
  const unary = (): number => (eat('-') ? -unary() : eat('+') ? unary() : power());
  const power = (): number => {
    const b = postfix();
    if (!eat('^')) return b;
    const v = b ** unary();
    pct = false;
    return v;
  };
  const postfix = (): number => {
    let v = atom();
    pct = false;
    for (;;) { if (eat('!')) v = factorial(v); else if (eat('%')) { v /= 100; pct = true; } else return v; }
  };
  const atom = (): number => {
    if (eat('(')) { const v = expr(); close(); return v; }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) { i += num[0].length; return Number(num[0]); }
    const word = /^(sqrt|exp|log|ln|pi|ans|e)/i.exec(s.slice(i))?.[0];
    if (word === 'E') throw new Error('E needs a number each side'); // the EXP key, not Euler's e
    const name = word?.toLowerCase();
    if (!name) throw new Error(i < s.length ? 'unexpected ' + s[i] : 'unfinished');
    i += name.length;
    if (name === 'pi') return Math.PI;
    if (name === 'e') return Math.E;
    if (name === 'ans') return ans;
    if (!eat('(')) throw new Error(name + ' needs a bracket');
    const v = expr();
    close();
    return FN[name](v);
  };
  const v = expr();
  if (i < s.length) throw new Error('unexpected ' + s[i]);
  return v;
}

const POS_KEY = 'calcPos';
const savedPos = (): { x: number; y: number } | null => { try { return JSON.parse(localStorage.getItem(POS_KEY) ?? 'null'); } catch { return null; } };
/** Keep it on screen when the window is smaller than when it was placed. */
const clampPos = (p: { x: number; y: number }, w: number, h: number) => ({ x: Math.max(0, Math.min(innerWidth - w, p.x)), y: Math.max(0, Math.min(innerHeight - h, p.y)) });

const show = (v: number) => String(Number(v.toPrecision(10)));
const closed = (q: string) => q + ')'.repeat(Math.max(0, q.split('(').length - q.split(')').length));

export type Edit = { text: string; caret: number };
/** Put `t` where the caret is (or over the selection), with the caret after it. */
export const insertAt = (text: string, start: number, end: number, t: string): Edit => ({ text: text.slice(0, start) + t + text.slice(end), caret: start + t.length });
/** Delete the selection, or the last key pressed before the caret ("ln(" goes in one). */
export function backAt(text: string, start: number, end: number): Edit {
  const from = start < end ? start : start - (/(ln\(|log\(|exp\(|√\(|e\^\(|Ans|[^])$/.exec(text.slice(0, start))?.[0].length ?? 0);
  return { text: text.slice(0, from) + text.slice(end), caret: from };
}

/** Keys as [label, what it types, spoken name]. */
const FN_KEYS = [
  ['√', '√(', 'Square root'], ['x²', '^2', 'Squared'], ['xʸ', '^', 'To the power'], ['x!', '!', 'Factorial'], ['eˣ', 'e^(', 'e to the power'],
  ['ln', 'ln(', 'Natural log'], ['log', 'log(', 'Log base 10'], ['π', 'π', 'Pi'], ['EXP', 'E', 'Times ten to the power'], ['Ans', 'Ans', 'Last answer'],
];
const PAD = ['(', ')', '%', 'AC', '7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '-', '0', '.', '=', '+'];
const NAMES: Record<string, string> = { '%': 'Percent', '÷': 'Divide', '×': 'Multiply', '-': 'Subtract', '=': 'Equals', '+': 'Add' };

export function Calc() {
  const [line, setLine] = useState('');
  const [hist, setHist] = useState<{ q: string; a: number }[]>([]);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false); // the line is showing a result: the next key starts a new sum
  const [open, setOpen] = useState(false);
  // on a phone it stays folded away behind a button, so it doesn't cover the question or answer box
  const phone = matchMedia('(max-width: 800px), (pointer: coarse)').matches;
  const [shown, setShown] = useState(false);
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
  const edit = ({ text, caret }: Edit) => {
    const el = box.current!;
    el.value = text; // set here, not by the re-render, which would send the caret to the end
    el.focus();
    el.setSelectionRange(caret, caret);
    if (caret === text.length) el.scrollLeft = el.scrollWidth;
    setLine(text); setErr(''); setDone(false);
  };
  const clear = () => edit({ text: '', caret: 0 });
  const put = (t: string) => {
    const el = box.current!;
    // after a result, a sign carries on from it ("Ans" keeps every digit) and anything else starts again
    if (done) { const text = (/^[-+−×÷^!%]/.test(t) ? 'Ans' : '') + t; edit({ text, caret: text.length }); }
    else edit(insertAt(el.value, el.selectionStart!, el.selectionEnd!, t));
  };
  const back = () => { const el = box.current!; if (done) clear(); else edit(backAt(el.value, el.selectionStart!, el.selectionEnd!)); };
  const run = () => {
    if (done || !line.trim()) return;
    try {
      const a = calc(line, ans);
      if (!Number.isFinite(a)) throw new Error('no answer');
      setHist([{ q: closed(line), a }, ...hist].slice(0, 6));
      edit({ text: show(a), caret: show(a).length });
      setDone(true);
    } catch (e) { setErr((e as Error).message); }
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const act = e.key === 'Enter' || e.key === '=' ? run
      : e.key === 'Escape' ? clear
      : e.key === 'Backspace' ? back
      : e.key === '*' ? () => put('×')
      : /^x$/i.test(e.key) && !/e$/i.test(box.current!.value.slice(0, box.current!.selectionStart!)) ? () => put('×') // after an e it may be "exp(": calc() decides
      : e.key === '/' ? () => put('÷')
      : e.key.length === 1 ? () => put(e.key) : null;
    if (act) { e.preventDefault(); act(); }
    else if (/^(Arrow|Home|End)/.test(e.key)) setDone(false); // moving into a result edits it
  };
  /** Pressing a button leaves the caret where it is. */
  const key = (cls: string, label: string, press: () => void, name?: string) => (
    <button key={label} type="button" class={'calc-key ' + cls} aria-label={name} onMouseDown={(e) => e.preventDefault()} onClick={press}>{label}</button>
  );
  const at = pos && clampPos(pos, 240, open ? 530 : 374); // room for the history list too
  // floating, it's drawn on the page itself: inside the card (which slides in with a transform) fixed positions are off
  const floating = !!pos || matchMedia('(min-width: 1180px)').matches;
  const ui = (
    <aside ref={panel} class={'calc card' + (pos ? ' moved' : '')} aria-label="Calculator" style={at ? { left: at.x + 'px', top: at.y + 'px' } : undefined}>
      <div class="calc-head">
        <div class="calc-grip" title="Drag to move · double-click to put it back" onPointerDown={drag} onDblClick={reset}>⠿ Calculator</div>
        {hist.length > 0 && <button type="button" class="calc-clock" aria-label="History" title="History" aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}><Icon name="clock" size={16} /></button>}
      </div>
      {open && (
        <div class="calc-hist">
          {[...hist].reverse().map((h, k) => (
            <button key={k} type="button" class="calc-row" title="Use this result" onMouseDown={(e) => e.preventDefault()} onClick={() => put(h.a < 0 ? `(${show(h.a)})` : show(h.a))}><span>{h.q}</span><b>= {show(h.a)}</b></button>
          ))}
        </div>
      )}
      <div class="calc-screen">
        <div class={'calc-note' + (err ? ' err' : '')} aria-live="polite">{err || (done ? hist[0].q + ' =' : hist.length ? 'Ans = ' + show(ans) : '')}</div>
        <input ref={box} class="calc-in" value={line} placeholder="0" aria-label="Calculation" autocomplete="off" spellcheck={false}
          onInput={(e) => { setLine((e.target as HTMLInputElement).value); setErr(''); setDone(false); }}
          onKeyDown={onKey}
          onMouseDown={() => { if (document.activeElement === box.current) setDone(false); }} // clicking back in from your answer isn't an edit
          onPaste={(e) => { if (done) { e.preventDefault(); put(e.clipboardData?.getData('text').trim() ?? ''); } }} />
      </div>
      <div class="calc-keys fn">{FN_KEYS.map(([label, t, name]) => key('', label, () => put(t), name))}</div>
      <div class="calc-keys">
        {PAD.map((k) => k === 'AC' ? (done || !line ? key('', 'AC', clear, 'Clear all') : key('', 'CE', back, 'Delete'))
          : k === '=' ? key('eq', k, run, NAMES[k])
          : key(/[\d.]/.test(k) ? 'digit' : '', k === '-' ? '−' : k, () => put(k), NAMES[k]))}
      </div>
    </aside>
  );
  const placed = floating ? createPortal(ui, document.body) : ui;
  if (!phone) return placed;
  return (
    <>
      <button type="button" class="btn calc-toggle" aria-expanded={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide calculator' : 'Calculator'}</button>
      {shown && placed}
    </>
  );
}
