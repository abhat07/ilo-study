import { useEffect, useRef, useState } from 'preact/hooks';
import type { Player } from '../scenes/stage';
import { clauses, type Scene, stageLength } from '../scenes/spec';

const HOLD = 1.5;

/** A step's 3D scene. The current stage plays, pauses on its last frame, and repeats until you move on. */
export function StepScene({ scene, text, stage, onStage, onFail }: { scene: Scene; text: string; stage: number; onStage: (n: number) => void; onFail: () => void }) {
  const box = useRef<HTMLDivElement>(null), player = useRef<Player | null>(null), clock = useRef(0), bar = useRef<HTMLElement>(null);
  const [calm] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [playing, setPlaying] = useState(!calm), [turned, setTurned] = useState(false);
  const now = useRef({ stage, playing }); now.current = { stage, playing };
  useEffect(() => { clock.current = calm ? stageLength(scene.stages[stage]) : 0; }, [stage, scene]);
  useEffect(() => {
    let gone = false, raf = 0, last = 0;
    const dark = document.documentElement.dataset.scheme === 'dark';
    import('../scenes/stage').then((m) => m.play(box.current!, scene, dark, setTurned)).then((p) => {
      if (gone) return p.close();
      player.current = p;
      const frame = (ms: number) => {
        const { stage: n, playing: on } = now.current, len = stageLength(scene.stages[n]);
        if (on && last) clock.current += Math.min(0.1, (ms - last) / 1000);
        if (clock.current > len + HOLD) clock.current = 0;
        last = ms;
        try { p.draw(n, Math.min(clock.current, len)); } catch (e) { console.error('Scene stopped', e); onFail(); return; }
        if (bar.current) bar.current.style.width = `${Math.min(1, clock.current / len) * 100}%`;
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }).catch((e) => { console.error('Scene not shown', e); if (!gone) onFail(); });
    return () => { gone = true; cancelAnimationFrame(raf); player.current?.close(); player.current = null; };
  }, [scene]);
  const parts = clauses(text), said = parts.slice(stage ? scene.stages[stage - 1].to + 1 : 0, scene.stages[stage].to + 1).join('').trim();
  return (
    <div class="step-scene">
      <div class="scene-box" ref={box} role="img" aria-label={`Animated diagram: ${said}`} />
      <div class="scene-bar">
        {scene.stages.length > 1 && scene.stages.map((_, i) => (
          <button type="button" key={i} class="scene-dot" aria-label={`Part ${i + 1} of ${scene.stages.length}`} aria-current={i === stage ? 'step' : undefined} onClick={() => { clock.current = 0; onStage(i); }}>
            <span>{i === stage ? <em ref={bar} /> : <em style={{ width: i < stage ? '100%' : '0%' }} />}</span>
          </button>
        ))}
        <span class="scene-gap" />
        {turned ? <button type="button" class="study-tool-button" onClick={() => player.current?.home()}>Reset view</button> : <span class="small muted">Drag to turn</span>}
        <button type="button" class="study-tool-button" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
      </div>
    </div>
  );
}
