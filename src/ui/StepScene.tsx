import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Player } from '../scenes/stage';
import { CATALOGUE } from '../scenes/catalogue';
import { isFlat, play as playFlat } from '../scenes/flat';
import { moves, type Scene, stageLengths } from '../scenes/spec';

/** A step's diagram: a still picture, or one animation that waits for Play, runs once, and can be dragged back and forth. */
export function StepScene({ scene, onFail }: { scene: Scene; onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null), player = useRef<Player | null>(null), raf = useRef(0);
  const { ends, total, live } = useMemo(() => { let at = 0; const e = stageLengths(scene).map((x) => (at += x)); return { ends: e, total: at, live: moves(scene) }; }, [scene]);
  const [t, setT] = useState(0), [playing, setPlaying] = useState(false), [turned, setTurned] = useState(false);
  const n = Math.max(0, ends.findIndex((e) => t < e) < 0 ? ends.length - 1 : ends.findIndex((e) => t < e)), show = useRef(() => {});
  show.current = () => { try { player.current?.draw(n, t - (ends[n - 1] ?? 0)); } catch (e) { console.error('Scene stopped', e); onFail(); } };
  useEffect(() => {
    let gone = false, turning = 0;
    setT(0); setPlaying(false); setTurned(false);
    const dark = document.documentElement.dataset.scheme === 'dark';
    const ready = isFlat(scene) ? Promise.resolve(playFlat(box.current!, scene)) : import('../scenes/stage').then((m) => m.play(box.current!, scene, dark, setTurned));
    ready.then((p) => {
      if (gone) return p.close();
      player.current = p; show.current();
      // a 3D view is drawn again while it is being turned or resized
      if (!isFlat(scene)) { const loop = () => { show.current(); turning = requestAnimationFrame(loop); }; turning = requestAnimationFrame(loop); }
    }).catch((e) => { console.error('Scene not shown', e); if (!gone) onFail(); });
    return () => { gone = true; cancelAnimationFrame(turning); player.current?.close(); player.current = null; };
  }, [scene]);
  useEffect(() => { show.current(); }, [t, n]);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const frame = (ms: number) => { const d = Math.max(0, Math.min(0.1, (ms - last) / 1000)); last = ms; setT((x) => Math.min(total, x + d)); raf.current = requestAnimationFrame(frame); };
    raf.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, total]);
  useEffect(() => { if (playing && t >= total) setPlaying(false); }, [t, playing]);
  const say = scene.stages[n].say ?? '';
  return (
    <div class="step-scene">
      <div class={`scene-box${CATALOGUE[scene.f].turn ? ' turns' : ''}`} ref={box} role="img" aria-label={`Diagram${say ? `: ${say}` : ''}`} />
      {(say || live) && <div class="scene-say" aria-live="polite">{say}</div>}
      <div class="scene-bar">
        {live && <button type="button" class="btn scene-play" onClick={() => { if (t >= total) setT(0); setPlaying(!playing); }}>{playing ? 'Pause' : t >= total ? 'Replay' : 'Play'}</button>}
        {live && <div class="scene-track">
          <input type="range" min={0} max={1000} value={Math.round(t / total * 1000)} aria-label="Move through the animation" aria-valuetext={say || undefined} onInput={(e) => { setPlaying(false); setT(Number(e.currentTarget.value) / 1000 * total); }} />
          {ends.slice(0, -1).map((e, i) => <i key={i} style={{ left: `calc(8px + (100% - 16px) * ${e / total})` }} />)}
        </div>}
        {turned ? <button type="button" class="study-tool-button" onClick={() => player.current?.home()}>Reset view</button> : CATALOGUE[scene.f].turn && <span class="small muted">Drag to turn</span>}
      </div>
    </div>
  );
}
