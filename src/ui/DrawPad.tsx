/**
 * A plain white drawing box with a black pen (mouse or trackpad: press and move), Undo and Clear. For questions that
 * ask for a diagram; the drawing goes to the marker as a PNG.
 */
import { useEffect, useRef, useState } from 'preact/hooks';

type Pt = [number, number];
const W = 560, H = 400;

export function DrawPad({ onChange, ask }: { onChange: (png: string | null) => void; ask: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<Pt[][]>([]);
  const drawing = useRef<Pt[] | null>(null);

  const paint = (list: Pt[][]) => {
    const g = canvas.current?.getContext('2d');
    if (!g) return;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#111';
    g.lineWidth = 2.6;
    g.lineCap = g.lineJoin = 'round';
    for (const s of list) {
      g.beginPath();
      s.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (s.length === 1) g.lineTo(s[0][0] + 0.1, s[0][1]);
      g.stroke();
    }
  };
  useEffect(() => {
    paint(strokes);
    onChange(strokes.length ? canvas.current!.toDataURL('image/png') : null);
  }, [strokes]);

  const at = (e: PointerEvent): Pt => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height];
  };
  const down = (e: PointerEvent) => {
    canvas.current!.setPointerCapture(e.pointerId);
    drawing.current = [at(e)];
  };
  const move = (e: PointerEvent) => {
    if (!drawing.current) return;
    drawing.current.push(at(e));
    paint([...strokes, drawing.current]);
  };
  const up = () => {
    if (!drawing.current) return;
    const s = drawing.current;
    drawing.current = null;
    setStrokes((list) => [...list, s]);
  };

  return (
    <div class="drawpad">
      <div class="drawpad-head">
        <span class="small">✏️ {ask}</span>
        <span class="drawpad-tools">
          <button class="btn ghost sm" disabled={!strokes.length} onClick={() => setStrokes((l) => l.slice(0, -1))}>↶ Undo</button>
          <button class="btn ghost sm" disabled={!strokes.length} onClick={() => setStrokes([])}>Clear</button>
        </span>
      </div>
      <canvas ref={canvas} width={W} height={H} aria-label={`Drawing box: ${ask}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
    </div>
  );
}
