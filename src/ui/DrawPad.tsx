/**
 * A plain white drawing box for questions that ask for a diagram; the drawing goes to the marker as a PNG.
 * Pen (press and move), straight Line (press, drag, let go: for leader lines to labels), Text (click where the label
 * goes, type; Enter finishes it, Cmd+Enter starts a new line; double-click a label to edit it), Move (drag a label or drawing to move it; hold Option
 * to drag a copy instead), Undo, Clear, and Make bigger (a pop-out box), where the same finger movement moves the pen less.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { draft } from './common';
import { Icon } from './Icon';

type Pt = [number, number];
type Mark = { line: Pt[] } | { text: string; at: Pt };
type Tool = 'pen' | 'line' | 'text' | 'move';
const W = 560, H = 400, LINE = 19, FONT = '15px Helvetica, Arial, sans-serif';

const shift = (m: Mark, dx: number, dy: number): Mark =>
  'text' in m ? { ...m, at: [m.at[0] + dx, m.at[1] + dy] } : { line: m.line.map(([x, y]) => [x + dx, y + dy]) };
// distance from p to the segment a-b
const segDist = (p: Pt, [ax, ay]: Pt, [bx, by]: Pt) => {
  const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / len)) : 0;
  return Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy);
};

export function DrawPad({ onChange, ask, draftKey }: { onChange: (png: string | null) => void; ask: string; draftKey?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [marks, setMarks] = useState<Mark[]>(() => {
    try { return draftKey ? (JSON.parse(draft.get(draftKey) ?? '[]') as Mark[]) : []; } catch { return []; }
  });
  const [tool, setTool] = useState<Tool>('pen');
  const [full, setFull] = useState(false);
  // from: the label being edited, which is hidden from the picture until it is finished
  const [typing, setTyping] = useState<{ at: Pt; text: string; from?: Mark } | null>(null);
  const drawing = useRef<Pt[] | null>(null);
  // the mark being moved (the copy, when Option was held), and the pointer's last position
  const dragging = useRef<{ m: Mark; last: Pt } | null>(null);
  const label = useRef<HTMLTextAreaElement>(null);
  // focus the label box once it's on the page (a click on the canvas would otherwise leave focus on a button); the caret goes to the end
  useEffect(() => {
    if (!typing) return;
    const t = setTimeout(() => { const el = label.current; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); });
    return () => clearTimeout(t);
  }, [!!typing, typing?.at]);

  const paint = (list: Mark[]) => {
    const g = canvas.current?.getContext('2d');
    if (!g) return;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = g.fillStyle = '#111';
    g.lineWidth = 2.6;
    g.lineCap = g.lineJoin = 'round';
    g.font = FONT;
    g.textBaseline = 'middle';
    for (const m of list) {
      if ('text' in m) {
        // the block of lines is centred on the point the label was placed at
        const lines = m.text.split('\n');
        lines.forEach((s, k) => g.fillText(s, m.at[0], m.at[1] - ((lines.length - 1) * LINE) / 2 + k * LINE));
        continue;
      }
      const s = m.line;
      g.beginPath();
      s.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (s.length === 1) g.lineTo(s[0][0] + 0.1, s[0][1]);
      g.stroke();
    }
  };
  const shown = marks.filter((m) => m !== typing?.from);
  useEffect(() => {
    paint(shown);
    onChange(marks.length ? canvas.current!.toDataURL('image/png') : null);
    if (draftKey) marks.length ? draft.set(draftKey, JSON.stringify(marks)) : draft.del(draftKey);
  }, [marks, typing?.from]);
  // popping out makes a new canvas element: draw on it again
  useEffect(() => paint(shown), [full]);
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
    if (typing) {
      const t = typing.text.trim(), from = typing.from;
      // an emptied label that was being edited is deleted
      if (from) setMarks((l) => (t ? l.map((m) => (m === from ? { text: t, at: typing.at } : m)) : l.filter((m) => m !== from)));
      else if (t) setMarks((l) => [...l, { text: t, at: typing.at }]);
    }
    setTyping(null);
  };
  // the topmost label or drawing under the point, or undefined
  const hitMark = (p: Pt): Mark | undefined => {
    const g = canvas.current!.getContext('2d')!;
    g.font = FONT;
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i];
      if ('text' in m) {
        const lines = m.text.split('\n');
        const w = Math.max(...lines.map((s) => g.measureText(s).width));
        const h = lines.length * LINE;
        const [x, y] = m.at;
        if (p[0] >= x - 4 && p[0] <= x + w + 4 && p[1] >= y - h / 2 - 4 && p[1] <= y + h / 2 + 4) return m;
      } else if (m.line.some((a, k) => segDist(p, a, m.line[k + 1] ?? a) < 8)) return m;
    }
  };
  const down = (e: PointerEvent) => {
    const p = at(e);
    const m = hitMark(p);
    // double-click a label to edit its text
    if (m && 'text' in m && e.detail === 2) { e.preventDefault(); commit(); setTyping({ at: m.at, text: m.text, from: m }); return; }
    if (tool === 'move') {
      if (!m) return;
      e.preventDefault(); commit(); canvas.current!.setPointerCapture(e.pointerId);
      // Option-drag leaves the original where it is and moves a copy
      const target = e.altKey ? { ...m } : m;
      if (e.altKey) setMarks((l) => [...l, target]);
      dragging.current = { m: target, last: p };
      return;
    }
    if (tool === 'text') { e.preventDefault(); commit(); setTyping({ at: p, text: '' }); return; }
    canvas.current!.setPointerCapture(e.pointerId);
    drawing.current = [p];
  };
  const move = (e: PointerEvent) => {
    if (dragging.current) {
      const d = dragging.current, old = d.m, p = at(e);
      const next = shift(old, p[0] - d.last[0], p[1] - d.last[1]);
      setMarks((l) => l.map((m) => (m === old ? next : m)));
      dragging.current = { m: next, last: p };
      return;
    }
    if (!drawing.current) return;
    if (tool === 'line') drawing.current = [drawing.current[0], at(e)];
    else drawing.current.push(at(e));
    paint([...marks, { line: drawing.current }]);
  };
  const up = () => {
    dragging.current = null;
    if (!drawing.current) return;
    const s = drawing.current;
    drawing.current = null;
    setMarks((list) => [...list, { line: s }]);
  };

  const pick = (t: Tool) => { commit(); setTool(t); };
  const ui = (
    <div class={'drawpad' + (full ? ' full' : '')} {...(full ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Drawing box, bigger' } : {})}>
      <div class="drawpad-head">
        <span class="small"><Icon name="pencil" size={13} /> {ask}</span>
        <span class="drawpad-tools">
          {(['pen', 'line', 'text', 'move'] as Tool[]).map((t) => (
            <button key={t} class={'btn sm ' + (tool === t ? 'primary' : 'ghost')} aria-pressed={tool === t} onClick={() => pick(t)}
              title={t === 'move' ? 'Drag a label or drawing to move it. Hold Option to copy it.' : undefined}>
              {t === 'pen' ? 'Pen' : t === 'line' ? '╱ Line' : t === 'text' ? 'T Text' : '✥ Move'}
            </button>
          ))}
          <button class="btn ghost sm" disabled={!marks.length} onClick={() => setMarks((l) => l.slice(0, -1))}>↶ Undo</button>
          <button class="btn ghost sm" disabled={!marks.length} onClick={() => setMarks([])}>Clear</button>
          <button class="btn ghost sm" onClick={() => { commit(); setFull(!full); }}>{full ? <><Icon name="close" size={13} /> Done</> : <><Icon name="expand" size={13} /> Make bigger</>}</button>
        </span>
      </div>
      <div class="drawpad-box"><div class="drawpad-sheet">
        <canvas ref={canvas} width={W} height={H} aria-label={`Drawing box: ${ask}`} class={'tool-' + tool}
          onPointerDown={down} onMouseDown={(e) => (tool === 'text' || tool === 'move') && e.preventDefault()} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        {typing && (
          <textarea ref={label} class="drawpad-label" rows={typing.text.split('\n').length} cols={Math.max(9, ...typing.text.split('\n').map((l) => l.length)) + 1} wrap="off" value={typing.text} placeholder="Label" aria-label="Label text"
            style={{ left: `${(typing.at[0] / W) * 100}%`, top: `${(typing.at[1] / H) * 100}%`, fontSize: `${((canvas.current?.clientWidth ?? W) / W) * 15}px`, lineHeight: LINE / 15 }}
            onInput={(e) => setTyping({ ...typing, text: (e.target as HTMLTextAreaElement).value })}
            onKeyDown={(e) => {
              e.stopPropagation();
              // shortcut: a new line is added at the end of the label, not at the cursor
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setTyping({ ...typing, text: typing.text + '\n' }); return; }
              if (e.key === 'Enter') { e.preventDefault(); commit(); }
              if (e.key === 'Escape') setTyping(null);
            }}
            onBlur={commit} />
        )}
      </div></div>
    </div>
  );
  // popped out on the page itself: inside the card (which slides in with a transform) fixed positions are off.
  // Close on pointerdown on the backdrop itself, so a stroke that ends over it doesn't close the box.
  return full ? createPortal(<div class="modal-back popout" onPointerDown={(e) => { if (e.target === e.currentTarget) { commit(); setFull(false); } }}>{ui}</div>, document.body) : ui;
}
