import { loadWeek, weekStart, type WeekReport } from '../valley/report';
import { useLive } from './common';
import { Icon } from './Icon';
import { stillOf } from './ValleyPick';

const fmt = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function WeekSoFar() {
  const report = useLive(() => loadWeek(weekStart(Date.now())));
  return report ? <WeekReportCard report={report} /> : null;
}

function WeekReportCard({ report: r }: { report: WeekReport }) {
  const goalDays = r.days.filter((d) => d.goal).length;
  const studied = r.days.filter((d) => d.answers > 0).length;
  return <div class="card week-report">
    <div class="row spread"><h2>Your week</h2><span class="small muted">{fmt(r.start)} – {fmt(r.end - 1)}</span></div>
    {r.bestWeekEver && <div class="okbox small">Your best week yet!</div>}
    <div class="wk-stats"><div><b>+{r.xp}</b><span>XP{r.xpLastWeek ? ` · ${r.xpLastWeek} last week` : ''}</span></div><div><b>{r.answered}</b><span>answered · {r.answered ? Math.round(r.correct / r.answered * 100) : 0}% right</span></div><div><b>{r.lectures}</b><span>lectures finished</span></div><div><b>{r.arrivals.length}</b><span>new in your valley</span></div></div>
    <div class="wk-days" aria-label={`Studied on ${studied} of 7 days, daily goal on ${goalDays}`}>{r.days.map((d, i) => <span key={i} class={(d.goal ? 'goal' : d.answers ? 'some' : '') + (d.date > Date.now() ? ' future' : '')} title={`${fmt(d.date)}: ${d.answers} answers`}><i>{DOW[i]}</i></span>)}</div>
    <p class="small muted" style={{ margin: '6px 0 0' }}>Studied on {studied} day{studied === 1 ? '' : 's'}, daily goal on {goalDays}.{r.bestDay && r.bestDay.answers > 0 && ` Best day: ${new Date(r.bestDay.date).toLocaleDateString('en-GB', { weekday: 'long' })} (${r.bestDay.answers} answers).`}</p>
    {!!r.arrivals.length && <div class="wk-arrivals"><div class="small muted">Who arrived:</div><div class="row">{r.arrivals.map((a, i) => <span key={i} class="wk-arrival" title={a.fact}>{stillOf(a.id) ? <img src={stillOf(a.id)} alt="" /> : <Icon name="flag" size={32} />}<small>{a.name}</small></span>)}</div></div>}
  </div>;
}
