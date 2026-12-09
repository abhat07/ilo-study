/** "Let my computer write lessons": the setting, and what the write-ahead computer did last. */
import { useState } from 'preact/hooks';
import { notifyChange } from '../db';
import { settings } from '../settings';
import { describeRun, writerReport } from '../learn/writer';
import { useLive } from './common';
import { Icon } from './Icon';

/** One line: what the computer wrote last time, and when (nothing until it has run once). */
export function ComputerLine() {
  const r = useLive(writerReport, []);
  if (!r) return null;
  const when = new Date(r.upd).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <p class="small muted">
      <Icon name="computer" /> Last run ({r.device.replace(/ \(Claude Code\)$/, '')}, {when}): wrote {describeRun(r)}.
      {r.error && <> <Icon name="warning" /> Stopped early: <b>{r.error.replace(/\.?$/, '.')}</b> It carries on next run.</>}
    </p>
  );
}

export function ComputerCard() {
  const [on, setOn] = useState(settings.waitForComputer());
  if (settings.mock()) return null;
  return (
    <div class="card">
      <h2><Icon name="computer" /> Let my computer write lessons</h2>
      <label class="row" style={{ gap: '8px', alignItems: 'center' }}>
        <input type="checkbox" checked={on} onChange={(e) => { settings.setWaitForComputer(e.currentTarget.checked); setOn(e.currentTarget.checked); notifyChange(); }} />
        <span>Leave new lessons and review questions for my computer</span>
      </label>
      <p class="small muted">
        Your Mac (or PC) writes them with Claude Code, paid by your Claude subscription instead of the API: it runs when you
        log in and every 2 hours while it's on, or whenever you run <code>npm run write-ahead</code> in the project folder.
        A lecture it hasn't reached yet shows a "Write it now" button that uses the API. Marking and the helper always use the API.
        This switch is per device.
      </p>
      <ComputerLine />
    </div>
  );
}
