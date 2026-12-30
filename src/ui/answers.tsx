/** Answer inputs for each item type. Each reports its current response string (or null if empty). */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Item } from '../types';
import { Icon } from './Icon';

/** Deterministic shuffle so an item always shows the same order (and the correct MCQ option isn't always first). */
export function seededOrder(n: number, seed: string): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const idx = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

/**
 * The order options are shown in this time: reshuffled each time you've answered the question again, and for
 * multiple choice the right answer never sits where it did last time, so you can't answer by position.
 */
export function optionOrder(item: Pick<Item, 'id' | 'options' | 'correctIndex' | 'type'>, round: number): number[] {
  const n = item.options.length;
  let order = seededOrder(n, `${round}:${item.id}`); // round first: last, it barely changes the hash and D came up too often
  if (round > 0 && item.type === 'mcq' && n > 1) {
    const before = optionOrder(item, round - 1).indexOf(item.correctIndex); // where it was actually shown last time
    while (order.indexOf(item.correctIndex) === before) order = [...order.slice(1), order[0]];
  }
  return order;
}

export function McqInput({ item, value, onChange, order }: { item: Item; value: number | null; onChange: (i: number) => void; order: number[] }) {
  return (
    <div role="radiogroup">
      {order.map((oi, k) => (
        <button
          key={oi}
          role="radio"
          aria-checked={value === oi}
          class={'opt' + (value === oi ? ' sel' : '')}
          onClick={() => onChange(oi)}
        >
          <span class="letter">{String.fromCharCode(65 + k)}</span>{item.options[oi]}
        </button>
      ))}
    </div>
  );
}

/** Select all that apply: options toggle on and off. */
export function MultiInput({ item, value, onChange, order }: { item: Item; value: number[]; onChange: (v: number[]) => void; order: number[] }) {
  return (
    <div role="group">
      {order.map((oi, k) => {
        const on = value.includes(oi);
        return (
          <button key={oi} role="checkbox" aria-checked={on} class={'opt multi' + (on ? ' sel' : '')}
            onClick={() => onChange(on ? value.filter((v) => v !== oi) : [...value, oi])}>
            <span class="letter">{on ? '✓' : String.fromCharCode(65 + k)}</span>{item.options[oi]}
          </button>
        );
      })}
    </div>
  );
}

/** A calculation's answer: one number (working goes on paper; the full method is shown afterwards). */
export function NumberInput({ value, onChange }: { value: string; onChange: (s: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <input ref={ref} type="text" inputMode="decimal" autocomplete="off" spellcheck={false} class="num-input"
      placeholder="Your answer (a number)" value={value} onInput={(e) => onChange(e.currentTarget.value)} />
  );
}

export function ClozeInput({ value, onChange, onEnter }: { value: string; onChange: (s: string) => void; onEnter: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <input
      ref={ref}
      type="text"
      autocomplete="off"
      autocapitalize="off"
      spellcheck={false}
      placeholder="Type the missing term"
      value={value}
      onInput={(e) => onChange(e.currentTarget.value)}
      onKeyDown={(e) => e.key === 'Enter' && onEnter()}
    />
  );
}

// Browser speech recognition (Safari and Chrome on Mac): free, nothing goes through our AI client.
const Speech: any = (globalThis as any).SpeechRecognition ?? (globalThis as any).webkitSpeechRecognition;

export function ShortInput({ value, onChange, placeholder = 'Answer in your own words (1–4 sentences)' }: { value: string; onChange: (s: string) => void; placeholder?: string }) {
  const [listening, setListening] = useState(false);
  const rec = useRef<any>(null);
  const latest = useRef(value);
  latest.current = value;
  useEffect(() => () => rec.current?.abort(), []);
  const toggle = () => {
    if (rec.current) return rec.current.stop();
    const r = new Speech();
    r.lang = 'en-GB';
    r.continuous = true;
    r.onresult = (e: any) => {
      let said = '';
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) said += e.results[i][0].transcript;
      said = said.trim();
      if (said) onChange(latest.current ? latest.current.replace(/\s*$/, ' ') + said : said[0].toUpperCase() + said.slice(1));
    };
    r.onend = () => { rec.current = null; setListening(false); };
    rec.current = r;
    r.start();
    setListening(true);
  };
  return (
    <div class="dictate">
      <textarea
        placeholder={placeholder}
        value={value}
        onInput={(e) => onChange(e.currentTarget.value)}
      />
      {Speech && (
        <button type="button" class={'btn ghost sm dictate-btn' + (listening ? ' on' : '')} onClick={toggle}
          aria-pressed={listening} title={listening ? 'Stop dictation' : 'Dictate your answer'}>
          <Icon name="mic" size={14} />{listening ? ' Listening… click to stop' : ''}
        </button>
      )}
    </div>
  );
}

export function initialOrder(item: Item, round = 0): string[] {
  let idx = seededOrder(item.steps.length, `${item.id}:${round}`);
  if (idx.every((v, i) => v === i)) idx = [...idx.slice(1), idx[0]];
  return idx.map((i) => item.steps[i]);
}

/** Drag-to-order list (pointer drag on the handle, or the arrow buttons). */
export function OrderInput({ order, onChange, result }: { order: string[]; onChange: (o: string[]) => void; result?: string[] }) {
  const [drag, setDrag] = useState<{ idx: number; startY: number; dy: number } | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const move = (i: number, j: number) => {
    if (j < 0 || j >= order.length) return;
    const a = [...order];
    const [x] = a.splice(i, 1);
    a.splice(j, 0, x);
    onChange(a);
  };
  const onDown = (e: PointerEvent, idx: number) => {
    if (result) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ idx, startY: e.clientY, dy: 0 });
  };
  const onMove = (e: PointerEvent) => {
    if (!drag || !listRef.current) return;
    const dy = e.clientY - drag.startY;
    const els = [...listRef.current.children] as HTMLElement[];
    const h = els[drag.idx]?.offsetHeight ?? 48;
    const step = Math.round(dy / (h + 6));
    if (step !== 0) {
      const j = Math.max(0, Math.min(order.length - 1, drag.idx + step));
      if (j !== drag.idx) {
        move(drag.idx, j);
        setDrag({ idx: j, startY: e.clientY, dy: 0 });
        return;
      }
    }
    setDrag({ ...drag, dy });
  };
  return (
    <ol class="order-list" ref={listRef} onPointerMove={onMove} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
      {order.map((s, i) => {
        const state = result ? (result[i] === s ? ' right' : ' wrong') : '';
        return (
          <li
            key={s}
            class={'order-item' + (drag?.idx === i ? ' dragging' : '') + state}
            style={drag?.idx === i ? { transform: `translateY(${drag.dy}px)` } : undefined}
          >
            <span class="grip" onPointerDown={(e) => onDown(e as unknown as PointerEvent, i)} aria-hidden="true">⠿</span>
            <span class="txt">{i + 1}. {s}</span>
            {result && <span class="res"><Icon name={result[i] === s ? 'check' : 'close'} size={18} /></span>}
            {!result && (
              <>
                <button class="mv" aria-label={`Move "${s}" up`} onClick={() => move(i, i - 1)}>↑</button>
                <button class="mv" aria-label={`Move "${s}" down`} onClick={() => move(i, i + 1)}>↓</button>
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}
