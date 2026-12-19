/** Today hub: today's briefing (learn/briefing.ts). The plan is live; the reminders are the computer's once it has written them. */
import { useState } from 'preact/hooks';
import { todaysBriefing } from '../learn/briefing';
import { useLive } from './common';
import { Icon } from './Icon';

export function BriefingCard() {
  const b = useLive(() => todaysBriefing(), []);
  const [hidden, setHidden] = useState(() => { try { return sessionStorage.getItem('ilo.briefHidden') === new Date().toDateString(); } catch { return false; } });
  if (!b || hidden || (!b.today.length && !b.weak.length)) return null;
  const hide = () => { try { sessionStorage.setItem('ilo.briefHidden', new Date().toDateString()); } catch { /* private mode */ } setHidden(true); };
  return (
    <div class="card neural-card hub-card brief-card">
      <div class="row spread">
        <h2><Icon name="bell" /> Today’s briefing</h2>
        <button class="btn sm ghost" onClick={hide} aria-label="Hide the briefing">✕</button>
      </div>
      <p>{b.headline}</p>
      {b.today.length > 0 && <ul class="small">{b.today.map((t) => <li key={t}>{t}</li>)}</ul>}
      {b.weak.length > 0 && (
        <>
          <h3 class="small">Your 3 shakiest outcomes, in a line each</h3>
          <ul class="small brief-weak">
            {b.weak.map((w) => <li key={w.iloId}><b>{w.iloId}</b> <span class="muted">({w.label.toLowerCase()})</span> {w.reminder}</li>)}
          </ul>
        </>
      )}
      <p class="small muted">{b.byComputer ? <><Icon name="computer" /> Reminders written by your computer this morning.</> : 'Your computer adds friendlier reminders on its first run of the day.'}</p>
    </div>
  );
}
