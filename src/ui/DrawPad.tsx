/**
 * A plain white drawing box for questions that ask for a diagram; the drawing goes to the marker as a PNG.
 * Pen (press and move), straight Line (press, drag, let go: for leader lines to labels), Text (click where the label
 * goes, type, Enter), Undo, Clear, and Full screen, where the same finger movement moves the pen less, for finer labels.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { draft } from './common';
import { Icon } from './Icon';

type Pt = [number, number];
type Mark = { line: Pt[] } | { text: string; at: Pt };
type Tool = 'pen' | 'line' | 'text';
const W = 560, H = 400;

export function DrawPad({ onChange, ask, draftKey }: { onChange: (png: string | null) => void; ask: string; draftKey?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [marks, setMarks] = useState<Mark[]>(() => {
    try { return draftKey ? (JSON.parse(draft.get(draftKey) ?? '[]') as Mark[]) : []; } catch { return []; }
  });
  const [tool, setTool] = useState<Tool>('pen');
  const [full, setFull] = useState(false);
  const [typing, setTyping] = useState<{ at: Pt; text: string } | null>(null);
  const drawing = useRef<Pt[] | null>(null);
  const label = useRef<HTMLInputElement>(null);
  const placing = !!typing && !typing.text;
  // focus the label box once it's on the page (a click on the canvas would otherwise leave focus on a button)
  useEffect(() => { if (!placing) return; const t = setTimeout(() => label.current?.focus()); return () => clearTimeout(t); }, [placing, typing?.at]);

  const paint = (list: Mark[]) => {
    const g = canvas.current?.getContext('2d');
    if (!g) return;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = g.fillStyle = '#111';
    g.lineWidth = 2.6;
    g.lineCap = g.lineJoin = 'round';
    g.font = '15px Helvetica, Arial, sans-serif';
    g.textBaseline = 'middle';
    for (const m of list) {
      if ('text' in m) { g.fillText(m.text, m.at[0], m.at[1]); continue; }
      const s = m.line;
      g.beginPath();
      s.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (s.length === 1) g.lineTo(s[0][0] + 0.1, s[0][1]);
      g.stroke();
    }
  };
  useEffect(() => {
    paint(marks);
    onChange(marks.length ? canvas.current!.toDataURL('image/png') : null);
    if (draftKey) marks.length ? draft.set(draftKey, JSON.stringify(marks)) : draft.del(draftKey);
  }, [marks]);
  // switching full screen makes a new canvas element: draw on it again
  useEffect(() => paint(marks), [full]);
  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !typing) { e.stopPropagation(); setFull(false); } };
    addEventListener('keydown', esc, true);
    return () => removeEventListener('keydown', esc, true);
  }, [full, typing]);

  const at = (e: PointerEvent): Pt => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height];
  };
  const commit = () => {
    if (typing?.text.trim()) setMarks((l) => [...l, { text: typing.text.trim(), at: typing.at }]);
    setTyping(null);
  };
  const down = (e: PointerEvent) => {
    if (tool === 'text') { e.preventDefault(); commit(); setTyping({ at: at(e), text: '' }); return; }
    canvas.current!.setPointerCapture(e.pointerId);
    drawing.current = [at(e)];
  };
  const move = (e: PointerEvent) => {
    if (!drawing.current) return;
    if (tool === 'line') drawing.current = [drawing.current[0], at(e)];
    else drawing.current.push(at(e));
    paint([...marks, { line: drawing.current }]);
  };
  const up = () => {
    if (!drawing.current) return;
    const s = drawing.current;
    drawing.current = null;
    setMarks((list) => [...list, { line: s }]);
  };

  const pick = (t: Tool) => { commit(); setTool(t); };
  const ui = (
    <div class={'drawpad' + (full ? ' full' : '')}>
      <div class="drawpad-head">
        <span class="small"><Icon name="pencil" size={13} /> {ask}</span>
        <span class="drawpad-tools">
          {(['pen', 'line', 'text'] as Tool[]).map((t) => (
            <button key={t} class={'btn sm ' + (tool === t ? 'primary' : 'ghost')} aria-pressed={tool === t} onClick={() => pick(t)}>
              {t === 'pen' ? 'Pen' : t === 'line' ? '╱ Line' : 'T Text'}
            </button>
          ))}
          <button class="btn ghost sm" disabled={!marks.length} onClick={() => setMarks((l) => l.slice(0, -1))}>↶ Undo</button>
          <button class="btn ghost sm" disabled={!marks.length} onClick={() => setMarks([])}>Clear</button>
          <button class="btn ghost sm" onClick={() => { commit(); setFull(!full); }}>{full ? <><Icon name="close" size={13} /> Done</> : <><Icon name="expand" size={13} /> Full screen</>}</button>
        </span>
      </div>
      <div class="drawpad-box"><div class="drawpad-sheet">
        <canvas ref={canvas} width={W} height={H} aria-label={`Drawing box: ${ask}`} class={'tool-' + tool}
          onPointerDown={down} onMouseDown={(e) => tool === 'text' && e.preventDefault()} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        {typing && (
          <input ref={label} class="drawpad-label" value={typing.text} placeholder="Label, then Enter" aria-label="Label text"
            style={{ left: `${(typing.at[0] / W) * 100}%`, top: `${(typing.at[1] / H) * 100}%`, fontSize: `${((canvas.current?.clientWidth ?? W) / W) * 15}px` }}
            onInput={(e) => setTyping({ ...typing, text: (e.target as HTMLInputElement).value })}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); commit(); } if (e.key === 'Escape') setTyping(null); }}
            onBlur={commit} />
        )}
      </div></div>
    </div>
  );
  // full screen is drawn on the page itself: inside the card (which slides in with a transform) fixed positions are off
  return full ? createPortal(ui, document.body) : ui;
}
