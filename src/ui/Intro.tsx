/**
 * Opening sequence, every time the app opens (not when you go back to the dashboard inside the app):
 *   1. your reef, full window and animated, for a random 3–8 s
 *   2. it fades to a blank screen and the background diagrams draw themselves in (~2.5 s)
 *   3. "Welcome back, <name>" spells itself out, then today's target, briefing, exams and streak appear together
 *   4. Continue (or Enter) opens the dashboard
 * A small Skip in the bottom right jumps to the welcome.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { loadReef, sortedModules } from '../reef/state';
import { loadTarget, fmtLectures } from '../plan/target';
import { todaysBriefing } from '../learn/briefing';
import { loadGame } from '../engine/game';
import { examDate } from '../plan/store';
import { settings } from '../settings';
import { ReefTank, tankH } from './Reef';
import { Doodles } from './Doodles';
import { useLive } from './common';

type Phase = 'reef' | 'fade' | 'draw' | 'welcome' | 'leave';
const DRAW_MS = 2600;
const FADE_MS = 700;
const LEAVE_MS = 750;


export function Intro({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>('reef');
  const reef = useLive(() => loadReef());
  const reefMs = useRef(3000 + Math.random() * 5000);
  useEffect(() => {
    if (phase === 'leave') {
      // the welcome lifts away while the dashboard's tiles rise in underneath, one after another
      document.body.classList.add('dash-enter');
      setTimeout(() => document.body.classList.remove('dash-enter'), 2200);
      const t = setTimeout(onDone, LEAVE_MS);
      return () => clearTimeout(t);
    }
    const next: Partial<Record<Phase, [Phase, number]>> = { reef: ['fade', reefMs.current], fade: ['draw', FADE_MS], draw: ['welcome', DRAW_MS] };
    const step = next[phase];
    if (!step) return;
    const t = setTimeout(() => setPhase(step[0]), step[1]);
    return () => clearTimeout(t);
  }, [phase]);
  const skip = () => setPhase('welcome');
  return (
    <div class={`intro intro-${phase}`}>
      {(phase === 'reef' || phase === 'fade') && (
        <div class="intro-reef">
          {reef && <ReefTank reef={reef} H={tankH()} />}
          <div class="intro-load" aria-hidden="true"><span style={{ animationDuration: `${reefMs.current}ms` }} /></div>
        </div>
      )}
      {(phase === 'draw' || phase === 'welcome' || phase === 'leave') && (
        <div class="intro-stage">
          <Doodles set="home" />
          {(phase === 'welcome' || phase === 'leave') && <Welcome onContinue={() => setPhase('leave')} />}
        </div>
      )}
      {phase !== 'welcome' && phase !== 'leave' && <button class="intro-skip" onClick={skip}>Skip <span aria-hidden="true">›</span></button>}
    </div>
  );
}

const LETTER_MS = 55;

function Welcome({ onContinue }: { onContinue: () => void }) {
  const data = useLive(async () => {
    const [target, brief, game, mods] = await Promise.all([loadTarget(), todaysBriefing(), loadGame(), sortedModules()]);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const exams = (await Promise.all(mods.map(async (m) => ({ short: m.short, date: await examDate(m.id) }))))
      .filter((e) => e.date)
      .map((e) => {
        const [y, mo, d] = e.date.split('-').map(Number);
        return { short: e.short, days: Math.round((new Date(y, mo - 1, d).getTime() - today.getTime()) / 86_400_000) };
      })
      .filter((e) => e.days >= 0);
    return { target, brief, game, exams };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Enter') onContinue(); };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
  const name = settings.getName();
  const text = `Welcome back${name ? `, ${name}` : ''}`;
  const restAt = text.length * LETTER_MS + 250; // the rest appears once the greeting has spelled out
  const t = data?.target;
  return (
    <div class="welcome">
      <h1 class="welcome-title" aria-label={text}>
        {[...text].map((ch, i) => <span aria-hidden="true" style={{ animationDelay: `${i * LETTER_MS}ms` }}>{ch === ' ' ? ' ' : ch}</span>)}
      </h1>
      <div class="welcome-rest" style={{ '--at': `${restAt}ms` }}>
        {data && (
          <>
            <div class="welcome-meta">
              {[`🔥 ${data.game.streak}-day streak`, `Level ${data.game.level.level} · ${data.game.level.title}`, ...data.exams.map((e) => `📅 ${e.days} day${e.days === 1 ? '' : 's'} to ${e.short}`)]
                .map((txt, i) => <span class="w-in w-pop" style={{ '--i': i }}>{txt}</span>)}
            </div>
            {t && (
              <div class="welcome-card w-in" style={{ '--i': 4 }}>
                <div class="welcome-k">🎯 Today's target</div>
                <div class="welcome-big">
                  {t.hit ? 'Done for today ✓' : <>{t.reviewGoal > 0 && `${t.reviewGoal} reviews${t.goal > 0 ? ' + ' : ''}`}{t.goal > 0 && `${fmtLectures(t.goal)} lecture${t.goal === 1 ? '' : 's'}`}</>}
                </div>
                <div class="welcome-mods">
                  {t.modules.map((m) => <span><b>{m.short}</b> {m.next ? m.next.label : 'review'}</span>)}
                </div>
              </div>
            )}
            <div class="welcome-card w-in" style={{ '--i': 6 }}>
              <div class="welcome-k">☀️ Today's briefing</div>
              <p class="welcome-head">{data.brief.headline}</p>
              {data.brief.weak.length > 0 && (
                <ul class="welcome-weak">
                  {data.brief.weak.map((w, k) => <li class="w-in w-slide" style={{ '--i': 7 + k }}><b>{w.iloId}</b> {w.reminder}</li>)}
                </ul>
              )}
            </div>
          </>
        )}
        <button class="btn primary welcome-go w-in" style={{ '--i': 10 }} onClick={onContinue}>Continue <span class="kbd">↵</span></button>
      </div>
    </div>
  );
}
