/** Home, top: today's target in lecture progress, both modules, the lead alternating day by day. */
import { useState } from 'preact/hooks';
import { fmtLectures, loadTarget, TARGET_XP, type Target } from '../plan/target';
import { TARGET_VISITORS } from '../reef/catalogue';
import { go, useLive } from './common';
import { Ring } from './Visual';

const fmtDate = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const lec = (x: number) => `${fmtLectures(x)} lecture${Math.abs(x - 1) < 1e-9 ? '' : 's'}`;

export function TargetCard() {
  const t = useLive(() => loadTarget());
  if (!t) return null;
  return <TargetView t={t} />;
}

function TargetView({ t }: { t: Target }) {
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'denied');
  const total = t.modules.reduce((s, m) => s + m.lectures, 0);
  const left = t.modules.reduce((s, m) => s + m.left, 0);
  const assumed = t.modules.filter((m) => !m.complete);
  const nextVisitor = TARGET_VISITORS.find((v) => (v.streakAt ?? 0) > t.best);
  const frac = t.goal > 0 ? Math.min(1, t.doneToday / t.goal) : 1;
  return (
    <div class={'card target-card' + (t.hit ? ' hit' : '')}>
      <div class="tc-head">
        <div>
          <div class="tc-k">🎯 Today's target</div>
          <div class="tc-big">{t.goal > 0 ? lec(t.goal) : 'All caught up'}</div>
          <div class="tc-sub">
            {t.hit ? <>✅ Hit! <b>+{TARGET_XP} XP</b>. Anything more today counts towards tomorrow.</> : `${fmtLectures(t.doneToday)} of ${fmtLectures(t.goal)} done · ${Math.round(frac * 100)}%`}
          </div>
        </div>
        <div class="tc-streak" title={`Best: ${t.best} days`}>
          <b>🎯 {t.streak}</b>
          <small>day{t.streak === 1 ? '' : 's'} on target</small>
        </div>
      </div>
      <div class="tc-bar"><span style={{ width: `${frac * 100}%` }} /></div>
      <div class="tc-mods">
        {t.modules.map((m, i) => (
          <div key={m.id} class={'tc-mod' + (m.hit ? ' hit' : '')}>
            <Ring value={m.goal > 0 ? Math.min(1, m.doneToday / m.goal) : 1} size={64} stroke={7} />
            <div class="tc-mod-main">
              <div class="small muted">{i === 0 ? '① Start with' : '② Then'}</div>
              <b>{m.short}</b> <span class="small">{fmtLectures(m.doneToday)} / {lec(m.goal)}{m.hit ? ' ✓' : ''}</span>
              <div class="small muted">{fmtLectures(m.left)} of {m.lectures} lectures left{!m.complete ? ` (${m.uploaded} uploaded, ${m.lectures} assumed)` : ''}</div>
              {m.next && (
                <button class={'btn sm' + (i === 0 && !m.hit ? ' primary' : '')} onClick={() => go(m.next!.path)}>{m.next.label} →</button>
              )}
            </div>
          </div>
        ))}
      </div>
      <p class="small muted tc-foot">
        Both modules every day, starting with a different one each day: short gaps help you remember, and one module at a time
        keeps new material clear. All {total} lectures by {fmtDate(t.learnBy)} ({t.daysLeft} day{t.daysLeft === 1 ? '' : 's'} left, {fmtLectures(left)} to go),
        leaving January for review and past papers. Miss a day and the rest is spread over the days left automatically.
        {nextVisitor && <> Hit it {nextVisitor.streakAt} days in a row for a <b>{nextVisitor.name.toLowerCase()}</b> in your reef.</>}
        {assumed.length > 0 && <> {assumed.map((m) => m.short).join(' and ')}: {assumed.length === 1 ? 'assumes' : 'assume'} 20 lectures until you tick "all lectures uploaded" on the upload page.</>}
      </p>
      {perm === 'default' && (
        <button class="btn ghost sm" onClick={() => void Notification.requestPermission().then(setPerm)}>🔔 Notify me when I hit it</button>
      )}
    </div>
  );
}
