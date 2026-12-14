/** Home, top: today's target in lecture progress, both modules, the lead alternating day by day. */
import { useState } from 'preact/hooks';
import { fmtLectures, loadTarget, TARGET_XP, type Target } from '../plan/target';
import { TARGET_VISITORS } from '../reef/catalogue';
import { go, useLive } from './common';
import { accentStrong, themeFor } from './fun';
import { Icon } from './Icon';
import { Ring } from './Visual';

const fmtDate = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const lec = (x: number) => `${fmtLectures(x)} lecture${Math.abs(x - 1) < 1e-9 ? '' : 's'}`;

export function TargetCard() {
  const t = useLive(() => loadTarget());
  if (!t) return null;
  return <TargetView t={t} />;
}

const wday = (n: number) => (() => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate() + n); })().toLocaleDateString('en-GB', { weekday: 'short' });

function Forecast({ mods }: { mods: Target['modules'] }) {
  const f = mods.map((m) => m.forecast ?? []);
  const days = Math.max(0, ...f.map((x) => x.length));
  if (!days) return null;
  const tot = Array.from({ length: days }, (_, d) => f.reduce((s, x) => s + (x[d] ?? 0), 0));
  const max = Math.max(1, ...tot);
  const week = tot.reduce((a, b) => a + b, 0);
  const label = (d: number) => (d === 0 ? 'Tmrw' : wday(d + 1));
  return (
    <details class="tc-forecast" onToggle={(e) => { const d = e.currentTarget as HTMLDetailsElement; if (d.open) d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }}>
      <summary class="small">Forecast: {tot[0]} due tomorrow · {week} this week</summary>
      <div class="tcf-chart" role="img" aria-label={`Reviews due: ${tot.map((n, d) => `${label(d)} ${n}`).join(', ')}`}>
        {tot.map((n, d) => (
          <div key={d} class={'tcf-col' + (d === 0 ? ' tmrw' : '')} aria-hidden="true">
            <span class="small">{n}</span>
            <div class="tcf-bar" style={{ height: n ? `max(2px, ${(n / max) * 100}%)` : '0' }}>
              {mods.map((m, i) => (f[i][d] ?? 0) > 0 && <i key={m.id} style={{ flex: f[i][d], background: accentStrong(themeFor(m)) }} />)}
            </div>
            <span class="small muted">{label(d)}</span>
          </div>
        ))}
      </div>
      {mods.length > 1 && <div class="tcf-legend small">{mods.map((m, i) => <span key={m.id}><i style={{ background: accentStrong(themeFor(m)) }} /> {m.short}</span>)}</div>}
      <div class="small muted">Next 7 days: {week} reviews</div>
      <div class="small muted">Reviews that newly fall due each day if you do nothing more (questions you have already, not new lectures).</div>
    </details>
  );
}

function TargetView({ t }: { t: Target }) {
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'denied');
  const total = t.modules.reduce((s, m) => s + m.lectures, 0);
  const left = t.modules.reduce((s, m) => s + m.left, 0);
  const assumed = t.modules.filter((m) => !m.complete);
  const nextVisitor = TARGET_VISITORS.find((v) => (v.streakAt ?? 0) > t.best);
  // reviews and lectures weigh the same in the bar: half each when both are set
  const parts = [t.reviewGoal > 0 ? Math.min(1, t.reviewsDone / t.reviewGoal) : null, t.goal > 0 ? Math.min(1, t.doneToday / t.goal) : null].filter((x): x is number => x !== null);
  const frac = parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 1;
  // low-energy days: 5 reviews from the module with the most still due
  const quickMod = [...t.modules].sort((a, b) => (b.reviewGoal - b.reviewsDone) - (a.reviewGoal - a.reviewsDone))[0];
  return (
    <div class={'card target-card' + (t.hit ? ' hit' : '')}>
      <div class="tc-head">
        <div>
          <div class="tc-k"><Icon name="target" /> Today's target</div>
          <div class="tc-big">{t.reviewGoal > 0 && <>{t.reviewGoal} review{t.reviewGoal === 1 ? '' : 's'}{t.goal > 0 ? ' + ' : ''}</>}{t.goal > 0 ? lec(t.goal) : t.reviewGoal > 0 ? '' : 'All caught up'}</div>
          <div class="tc-sub">
            {t.hit ? <><Icon name="check" /> Hit! <b>+{TARGET_XP} XP</b>. Anything more today counts towards tomorrow.</> : <>{t.reviewGoal > 0 && `Reviews ${t.reviewsDone}/${t.reviewGoal} · `}{`${fmtLectures(t.doneToday)} of ${fmtLectures(t.goal)} lectures · ${Math.round(frac * 100)}%`}</>}
          </div>
        </div>
        <div class="tc-streak" title={`Best: ${t.best} days`}>
          <b>🎯 {t.streak}</b>
          <small>day{t.streak === 1 ? '' : 's'} on target</small>
        </div>
      </div>
      <div class="tc-bar"><span style={{ width: `${frac * 100}%` }} /></div>
      {quickMod && (
        <div class="tc-quick small">
          {!t.hit && <span class="muted">Not feeling it today?</span>}
          <button class="btn sm" onClick={() => go(`/m/${quickMod.id}/study/5`)}><Icon name="bolt" /> {t.hit ? 'Keep going: 5 more' : 'Just 5 questions'}</button>
          {!t.hit && <span class="muted tc-detail">About 2 minutes. It still counts as a study day for your streak.</span>}
        </div>
      )}
      <div class="tc-mods">
        {t.modules.map((m, i) => (
          <div key={m.id} class={'tc-mod' + (m.hit ? ' hit' : '')}>
            <Ring value={m.goal > 0 ? Math.min(1, m.doneToday / m.goal) : 1} size={64} stroke={7} />
            <div class="tc-mod-main">
              <div class="small muted">{i === 0 ? '① Start with' : '② Then'}</div>
              <b>{m.short}</b> <span class="small">{fmtLectures(m.doneToday)} / {lec(m.goal)}{m.hit ? ' ✓' : ''}</span>
              <div class="small muted tc-detail">{fmtLectures(m.left)} of {m.lectures} lectures left{!m.complete ? ` (${m.uploaded} uploaded, ${m.lectures} assumed)` : ''}</div>
              {(m.reviewGoal > 0 || (m.dueNow ?? 0) > 0) && (
                <div class="small tc-reviews">
                  <Icon name="repeat" /> Reviews first: {m.reviewsDone}/{m.reviewGoal}{m.reviewsHit ? ' ✓' : ''}
                  {/* stays until nothing is due, even once today's goal is met */}
                  {(m.dueNow ?? 0) > 0 && <button class={'btn sm' + (i === 0 && !m.reviewsHit ? ' primary' : '')} onClick={() => go(`/m/${m.id}/study`)}>{m.reviewsHit ? `Review ${m.dueNow} more due` : `Review ${Math.max(m.reviewGoal - m.reviewsDone, 1)} due`} →</button>}
                </div>
              )}
              {m.next && (
                <button class={'btn sm' + (i === 0 && !m.hit && m.reviewsHit ? ' primary' : '')} onClick={() => go(m.next!.path)}>{m.next.label} →</button>
              )}
            </div>
          </div>
        ))}
      </div>
      {t.modules.some((m) => m.forecast?.length) && <Forecast mods={t.modules} />}
      <details class="small muted tc-foot">
        <summary>How today's target works</summary>
        Due reviews come first: the whole backlog (anything due before today), then up to 30 of today's, then new lectures. The Review button stays until nothing is due.
        Both modules every day, starting with a different one each day: short gaps help you remember, and one module at a time
        keeps new material clear. All {total} lectures by {fmtDate(t.learnBy)} ({t.daysLeft} day{t.daysLeft === 1 ? '' : 's'} left, {fmtLectures(left)} to go),
        leaving January for review and past papers. Miss a day and the rest is spread over the days left automatically.
        {nextVisitor && <> Hit it {nextVisitor.streakAt} days in a row for a <b>{nextVisitor.name.toLowerCase()}</b> in your reef.</>}
        {assumed.length > 0 && <> {assumed.map((m) => m.short).join(' and ')}: {assumed.length === 1 ? 'assumes' : 'assume'} 20 lectures until you tick "all lectures uploaded" on the upload page.</>}
      </details>
      {perm === 'default' && (
        <button class="btn ghost sm" onClick={() => void Notification.requestPermission().then(setPerm)}><Icon name="bell" /> Notify me when I hit it</button>
      )}
    </div>
  );
}
