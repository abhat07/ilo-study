/**
 * Opening sequence when the app opens (not when you go back to the dashboard inside the app). Steps 1–2 play on
 * the first open of the day only; later opens that day start at the welcome:
 *   1. your reef, full window and animated, for a random 3–8 s
 *   2. it fades to a blank screen and the background diagrams draw themselves in (~2.5 s)
 *   3. "Welcome back, <name>" spells itself out, then today's target, briefing, exams and streak appear together
 *   4. Start now (or Enter) opens the lead module's due reviews, else its next lecture; Continue opens the dashboard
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
import { go, useLive } from './common';

type Phase = 'reef' | 'fade' | 'draw' | 'welcome' | 'leave';
const DRAW_MS = 2600;
const FADE_MS = 700;
const LEAVE_MS = 750;


export function Intro({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>(() => {
    if (settings.introPlayedToday()) return 'welcome';
    settings.markIntroPlayed();
    return 'reef';
  });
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
  // Skip: from the reef or the drawings to the welcome; from the welcome straight to the dashboard
  const skip = () => setPhase(phase === 'welcome' ? 'leave' : 'welcome');
  return (
    <div class={`intro intro-${phase}`}>
      {(phase === 'reef' || phase === 'fade') && (
        <div class="intro-reef">
          {reef && <ReefTank reef={reef} H={tankH()} />}
          <h1 class="intro-brand">ILO Study</h1>
          <div class="intro-load" aria-hidden="true"><span style={{ animationDuration: `${reefMs.current}ms` }} /></div>
        </div>
      )}
      {(phase === 'draw' || phase === 'welcome' || phase === 'leave') && (
        <div class="intro-stage">
          <Doodles set="intro" />
          {(phase === 'welcome' || phase === 'leave') && <Welcome onContinue={(path) => { if (path) go(path); setPhase('leave'); }} />}
        </div>
      )}
      {phase !== 'leave' && <button class="intro-skip" onClick={skip}>Skip <span aria-hidden="true">›</span></button>}
    </div>
  );
}

const LETTER_MS = 55;
/** below the greeting, text types out a little faster than a person could type */
const CHAR_MS = 14;

type OnContinue = (path?: string) => void;

function Welcome({ onContinue }: { onContinue: OnContinue }) {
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
  // Start now: the lead module's due reviews, else its next lecture, else mixed review
  const lead = data?.target?.modules[0];
  const start = lead && (lead.dueNow ? `/m/${lead.id}/study` : lead.next?.path ?? `/m/${lead.id}/study`);
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Enter') onContinue(start); };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [start]);
  // nothing until the data is in, so the screen is laid out in its final place from the first frame
  return data ? <WelcomeBody data={data} start={start} onContinue={onContinue} /> : null;
}

type Seg = { s: string[]; o: number };

/** A piece of typed text: the typed part shows, the rest keeps its space (invisible), so nothing moves. */
function Ty({ g, shown }: { g: Seg; shown: number }) {
  const n = Math.max(0, Math.min(g.s.length, shown - g.o));
  return (
    <span>
      {g.s.slice(0, n).join('')}
      {n > 0 && n < g.s.length && <span class="ty-caret" />}
      {n < g.s.length && <span class="ty-ghost">{g.s.slice(n).join('')}</span>}
    </span>
  );
}

function WelcomeBody({ data, start, onContinue }: { data: { target: Awaited<ReturnType<typeof loadTarget>>; brief: Awaited<ReturnType<typeof todaysBriefing>>; game: Awaited<ReturnType<typeof loadGame>>; exams: { short: string; days: number }[] }; start?: string; onContinue: OnContinue }) {
  const name = settings.getName();
  const text = `Welcome back${name ? `, ${name}` : ''}`;
  const restAt = text.length * LETTER_MS + 300; // typing starts once the greeting has spelled out
  const t = data.target;
  // every piece of text below the greeting, in reading order (offsets in characters)
  let cursor = 0;
  const seg = (str: string): Seg => { const s = Array.from(str); const g = { s, o: cursor }; cursor += s.length + 2; return g; };
  const meta = [`🔥 ${data.game.streak}-day streak`, `Level ${data.game.level.level} · ${data.game.level.title}`, ...data.exams.map((e) => `📅 ${e.days} day${e.days === 1 ? '' : 's'} to ${e.short}`)].map(seg);
  const tg = t && {
    k: seg("🎯 Today's target"),
    big: seg(t.hit ? 'Done for today ✓' : [t.reviewGoal > 0 ? `${t.reviewGoal} reviews` : '', t.goal > 0 ? `${fmtLectures(t.goal)} lecture${t.goal === 1 ? '' : 's'}` : ''].filter(Boolean).join(' + ')),
    mods: t.modules.map((m) => ({ short: seg(m.short), label: seg(m.next ? m.next.label : 'review') })),
  };
  const br = {
    k: seg("☀️ Today's briefing"),
    head: seg(data.brief.headline),
    weak: data.brief.weak.map((w) => ({ id: seg(w.iloId), rem: seg(w.reminder) })),
  };
  const total = cursor;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const start = performance.now() + restAt;
    const tick = setInterval(() => {
      const n = Math.floor((performance.now() - start) / CHAR_MS);
      if (n > 0) setShown(Math.min(n, total));
      if (n >= total) clearInterval(tick);
    }, 16);
    return () => clearInterval(tick);
  }, []);
  const on = (g: Seg) => (shown >= g.o ? ' on' : '');
  return (
    <div class="welcome">
      <h1 class="welcome-title" aria-label={text}>
        {[...text].map((ch, i) => <span aria-hidden="true" style={{ animationDelay: `${i * LETTER_MS}ms` }}>{ch}</span>)}
      </h1>
      <div class="welcome-rest">
        <div class="welcome-meta">
          {meta.map((g) => <span class={'w-chip' + on(g)}><Ty g={g} shown={shown} /></span>)}
        </div>
        {tg && (
          <div class={'welcome-card' + on(tg.k)}>
            <div class="welcome-k"><Ty g={tg.k} shown={shown} /></div>
            <div class="welcome-big"><Ty g={tg.big} shown={shown} /></div>
            <div class="welcome-mods">
              {tg.mods.map((m) => <span><b><Ty g={m.short} shown={shown} /></b> <Ty g={m.label} shown={shown} /></span>)}
            </div>
          </div>
        )}
        <div class={'welcome-card' + on(br.k)}>
          <div class="welcome-k"><Ty g={br.k} shown={shown} /></div>
          <p class="welcome-head"><Ty g={br.head} shown={shown} /></p>
          {br.weak.length > 0 && (
            <ul class="welcome-weak">
              {br.weak.map((w) => <li><b><Ty g={w.id} shown={shown} /></b> <Ty g={w.rem} shown={shown} /></li>)}
            </ul>
          )}
        </div>
        <div class={'welcome-go' + (shown >= total ? ' on' : '')}>
          {start && <button class="btn primary" onClick={() => onContinue(start)}>Start now <span class="kbd">↵</span></button>}
          <button class={'btn' + (start ? '' : ' primary')} onClick={() => onContinue()}>Continue{!start && <span class="kbd">↵</span>}</button>
        </div>
      </div>
    </div>
  );
}
