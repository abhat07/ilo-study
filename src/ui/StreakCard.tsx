import { chooseRestDay, type GameState } from '../engine/game';
import { DAILY_GOAL, MAX_FREEZES, REPAIR_GOAL, TIERS, type DayInfo } from '../engine/streak';
import { notifyChange } from '../db';
import { VALLEY_SHOWN } from '../valley/shown';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function StreakCard({ game }: { game: GameState }) {
  const si = game.streakInfo;
  const setRest = async (day: number) => { await chooseRestDay(day); notifyChange(); };
  return <div class="card"><h2>Streak</h2>
    <div class="tiers">{TIERS.map((t) => <div key={t.at} class={'tier' + (game.streak >= t.at ? ' on' : '') + (si.tier.at === t.at ? ' now' : '')}><b>{t.at === 0 ? 'Start' : `${t.at} days`}</b><span>{t.name}</span><small>{t.desc}</small></div>)}</div>
    <h3>Your last 5 weeks</h3><Gel days={si.days.slice(-35)} />
    <p class="small muted">Each lane is a day; brighter and thicker bands mean more answers. The marks show freezes, repairs and rest days.</p>
    <p class="small">Longest streak: {si.longest} {si.longest === 1 ? 'day' : 'days'} · Freezes held: {si.freezes}/{MAX_FREEZES}</p>
    {si.repair && <p class="small">Repair window: {si.repair.done}/{si.repair.need} answers · {Math.max(0, Math.ceil((si.repair.lastDay - Date.now()) / 86_400_000))} days left</p>}
    <details class="small streak-rules"><summary>Streak rules</summary><ul>
      <li><b>Any answer counts.</b> One question keeps the streak alive on a bad day.</li>
      <li><b>Streak freezes</b> ({si.freezes}/{MAX_FREEZES}): every 7 days of streak earns one. A missed day uses one automatically.</li>
      <li><b>Repair window:</b> miss a day with no freeze and you have 2 days to save the streak with a big day of {REPAIR_GOAL} answers.</li>
      <li><b>Streak boost:</b> +10% XP for each full week of streak (up to +50%), on days you reach your goal of {DAILY_GOAL}.{si.boostToday > 0 ? ` Today: +${Math.round(si.boostToday * 100)}%.` : ''}</li>
      {VALLEY_SHOWN && <li><b>Weather:</b> each missed day in a row brings cloud, then rain, then ash over the valley. One study day clears it.</li>}
    </ul></details>
    <label class="field">Rest day (never breaks the streak; starts tomorrow)</label>
    <select value={String(si.restDay)} onChange={(e) => void setRest(Number(e.currentTarget.value))}><option value="-1">No rest day</option>{WEEKDAYS.map((d, i) => <option value={String(i)}>{d}</option>)}</select>
  </div>;
}

function Gel({ days }: { days: DayInfo[] }) {
  const cells: (DayInfo | null)[] = [...Array(Math.max(0, 35 - days.length)).fill(null), ...days];
  const lane = 30, gap = 6, w = 7 * lane + 8 * gap, rowH = 46;
  return <svg viewBox={`0 0 ${w} ${rowH * 5 + 8}`} class="gel" role="img" aria-label="Study days over the last five weeks">
    {cells.map((d, i) => { const row = Math.floor(i / 7), col = i % 7, x = gap + col * (lane + gap), y = 6 + row * rowH, amt = d ? Math.min(1, Math.log10(1 + d.answers) / Math.log10(1 + DAILY_GOAL * 2)) : 0;
      return <g key={i}><title>{d ? `${new Date(d.date).toLocaleDateString('en-GB')}: ${d.answers} answers · ${d.status}` : ''}</title><rect x={x} y={y} width={lane} height={rowH - 8} rx="3" class="gel-cell" /><rect x={x + 3} y={y + 2} width={lane - 6} height="4" rx="1" class="gel-line" />{d && d.answers > 0 && <rect x={x + 3} y={y + 22 - amt * 6} width={lane - 6} height={2 + amt * 10} rx="2" class="gel-answers" opacity={0.35 + amt * 0.65} />}{d && d.status === 'frozen' && <text x={x + lane / 2} y={y + 27} text-anchor="middle" font-size="12">F</text>}{d && d.status === 'repaired' && <text x={x + lane / 2} y={y + 27} text-anchor="middle" font-size="12">R</text>}{d && d.status === 'rest' && <text x={x + lane / 2} y={y + 27} text-anchor="middle" font-size="12">·</text>}{d && d.status === 'today' && <rect x={x} y={y} width={lane} height={rowH - 8} rx="3" fill="none" class="gel-today" />}{d && <text x={x + lane / 2} y={y + rowH - 11} text-anchor="middle" font-size="7" class="gel-date">{new Date(d.date).getDate()}</text>}</g>;
    })}
  </svg>;
}
