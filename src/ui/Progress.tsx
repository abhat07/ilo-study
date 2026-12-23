/** Progress: all-time totals and the last week, for all modules and one module at a time. */
import { useState } from 'preact/hooks';
import { db, ensureModules } from '../db';
import { lastDays, lecturesDone, totals, type Totals } from '../learn/tracker';
import { fastSections } from '../learn/progress';
import { fastPass } from '../plan/store';
import { useLive } from './common';
import { ModTag } from './fun';
import { load as loadHome } from './HomeParts';
import { DAILY_XP_GOAL } from '../plan/target';
import { QUEST_XP } from '../engine/game';
import { loadWeek, weekStart } from '../valley/report';
import { WeekSoFar } from './WeekReport';
import { StreakCard } from './StreakCard';
import { PageTitle } from './EmptyState';

async function load(selected = '') {
  const d = await db();
  const [mods, attempts, items, stored, lectures, fast] = await Promise.all([
    ensureModules(),
    d.getAll('attempts'),
    d.getAll('items'),
    d.getAll('sections'),
    d.getAll('lectures'),
    fastPass(),
  ]);
  const sections = fast ? fastSections(stored, new Map(items.map((i) => [i.id, i]))) : stored;
  const done = lecturesDone(lectures, sections, items, attempts);
  const chosen = mods.find((m) => m.id === selected);
  const subset = chosen ? attempts.filter((a) => a.moduleId === chosen.id) : attempts;
  const rows = [{ name: chosen?.short ?? 'All modules', short: chosen?.short, ...totals(subset, chosen ? done.get(chosen.id) ?? 0 : [...done.values()].reduce((s, n) => s + n, 0)) }];
  if (!chosen) for (const module of mods.sort((a, b) => a.createdAt - b.createdAt)) rows.push({ name: module.short, short: module.short, ...totals(attempts.filter((a) => a.moduleId === module.id), done.get(module.id) ?? 0) });
  return { rows, week: lastDays(subset) };
}

const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)}%`);
const conf = (x: number | null) => (x === null ? '–' : `${x.toFixed(1)} / 4`);

function Row({ name, short, t }: { name: string; short?: string; t: Totals }) {
  return (
    <tr>
      <td>{short ? <ModTag short={short} /> : name}</td>
      <td>{t.minutes} min</td>
      <td>{t.answers}</td>
      <td>{t.reviews}</td>
      <td>{t.newItems}</td>
      <td>{t.lectures}</td>
      <td>{pct(t.accuracy)}</td>
      <td>{conf(t.confidence)}</td>
    </tr>
  );
}

function DailyQuests({ quests }: { quests: NonNullable<Awaited<ReturnType<typeof loadHome>>>['stats']['quests'] }) {
  const completed = quests.filter((quest) => quest.done).length;
  return <article class="card progress-quests-card">
    <header class="row spread"><h3>Daily quests</h3><small>{completed}/3 · +{QUEST_XP} XP each</small></header>
    <div class="mock-quests">{quests.map((quest) => <div class={`mock-quest${quest.done ? ' done' : ''}`} key={quest.id}>
      <span class="quest-title">{quest.label}</span><span class="quest-count">{quest.progress}/{quest.target}</span>
      <span class="quest-track"><i style={{ width: `${quest.target ? Math.min(100, quest.progress / quest.target * 100) : 0}%` }} /></span>
    </div>)}</div>
  </article>;
}

export function ProgressPage() {
  const [selected, setSelected] = useState('');
  const data = useLive(() => load(selected), [selected]);
  const home = useLive(loadHome);
  const week = useLive(() => loadWeek(weekStart(Date.now())));
  const days = home?.stats.streakInfo.days ?? [];
  const byDay = new Map(days.map((day) => [new Date(day.date).toDateString(), day.answers]));
  const activity = Array.from({ length: 84 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 83 + i); return { d, count: byDay.get(d.toDateString()) ?? 0 }; });
  const earned = home?.stats.badges.filter((badge) => badge.earned) ?? [];
  const unearned = home?.stats.badges.filter((badge) => !badge.earned) ?? [];
  return (
    <>
      <div class="wrap progress-page">
        <PageTitle title="Progress" />
        <section class="progress-summary">
          <div><h2>Streak</h2><strong>{home?.stats.streak ?? 0} {home?.stats.streak === 1 ? 'day' : 'days'}</strong><p>{home?.stats.todayXp ?? 0} of {DAILY_XP_GOAL.toLocaleString('en-GB')} XP</p><div class="bar thin" role="progressbar" aria-valuenow={Math.min(100, Math.round((home?.stats.todayXp ?? 0) / DAILY_XP_GOAL * 100))} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.min(100, (home?.stats.todayXp ?? 0) / DAILY_XP_GOAL * 100)}%` }} /></div></div>
          {home && <div class="progress-quests"><DailyQuests quests={home.stats.quests} /></div>}
          <div><h2>This week</h2><strong>{week?.days.filter((d) => d.answers > 0).length ?? 0} of 7 days</strong></div>
          <div><h2>Study days · last 12 weeks</h2><div class="mock-heatmap" role="img" aria-label="Study activity for the last 12 weeks">{activity.map(({ d, count }) => <i key={d.toISOString()} class={`level-${count ? Math.min(3, Math.ceil(count / 8)) : 0}`} title={`${d.toLocaleDateString('en-GB')}: ${count} answers`} />)}</div></div>
        </section>
        <WeekSoFar />
        {home && <StreakCard game={home.stats} />}
        <div class="card">
          <header class="row spread"><h3>All time</h3><div class="progress-switch" role="group" aria-label="Progress module"><button class={!selected ? 'on' : ''} onClick={() => setSelected('')}>All</button>{home?.cards.map((card) => <button class={selected === card.m.id ? 'on' : ''} onClick={() => setSelected(card.m.id)} key={card.m.id}>{card.m.short === 'GEN' ? 'Genetics' : card.m.short}</button>)}</div></header>
          {!data ? <p class="muted">Loading…</p> : (
            <table class="spend">
              <thead>
                <tr><th>Module</th><th>Study time</th><th>Answers</th><th>Reviews</th><th>New</th><th>Lectures done</th><th>Accuracy</th><th>Confidence</th></tr>
              </thead>
              <tbody>{data.rows.map((r) => <Row key={r.name} name={r.name} short={r.short} t={r} />)}</tbody>
            </table>
          )}
          <details class="small muted"><summary>How these totals are counted</summary><p>Study time counts from each answer (up to five minutes). Accuracy is answers scored 70% or more. Confidence is your 1–4 pick.</p></details>
        </div>
        {data && (
          <div class="card">
            <h3>Last 7 days</h3>
            <table class="spend">
              <thead><tr><th>Day</th><th>Study time</th><th>Answers</th><th>Reviews</th></tr></thead>
              <tbody>
                {data.week.map((r) => (
                  <tr key={r.key}>
                    <td>{new Date(`${r.key}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')}</td>
                    <td>{r.minutes} min</td>
                    <td>{r.answers}</td>
                    <td>{r.reviews}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <section class="card progress-badges"><h3>Badges</h3><div class="mock-badges">{[...earned, ...unearned].map((badge) => <span class={`mock-badge${badge.earned ? ' earned' : ''}`} title={badge.desc} key={badge.id}>{badge.name}</span>)}</div></section>
      </div>
    </>
  );
}
