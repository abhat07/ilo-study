import { useLive } from './common';
import { TopBar } from './common';
import { useAi } from './common';
import { load, reviewLabel, targetTasks, targetStart } from './HomeParts';
import { loadTarget, fmtLectures, DAILY_XP_GOAL } from '../plan/target';
import { targetMetrics, reviewsLeft } from './neural/summary';
import { examDaysText } from '../welcome';
import { greeting } from './fun';
import { settings } from '../settings';

export function Home() {
  const data = useLive(load);
  const target = useLive(loadTarget);
  const ai = useAi();
  const tasks = targetTasks(target).filter((task) => !task.key.endsWith('-reviews'));
  const start = targetStart(target);
  const reviews = target?.modules ?? [];
  const exams = data?.cards.filter((card) => card.exam).map((card) => ({ label: card.m.short, date: card.exam })) ?? [];
  const metrics = targetMetrics(target);
  const lectureCount = fmtLectures(target?.goal ?? 0);
  const reefNeedsAttention = !!data && (data.reef.pending.length > 0 || data.reef.weather.level >= 2 || data.stats.streakInfo.bleach > 0);
  const aiNeedsAttention = !!ai && ((ai.cap !== null && ai.spent >= ai.cap * .9) || (!ai.ready && ai.reason !== 'offline'));
  return <><TopBar title="Home"><a href="#/plan">Plan</a></TopBar>
    <main class="home-page">
      <h1>{greeting()}{settings.getName() ? `, ${settings.getName()}` : ''}</h1>
      <p class="home-summary">{target && !start ? 'Today’s target is complete.' : `${target ? reviewsLeft(target) : 0} reviews and ${lectureCount} lecture${lectureCount === '1' ? '' : 's'}, about ${metrics.minutes} min`}</p>
      {start && <a class="btn primary home-start" href={`#${start.path}`}>Start</a>}
      <div class="home-columns">
        <section><h2>Today</h2>
          {tasks.map((task) => <a class="home-row" href={`#${task.path}`} key={task.key}><span>{task.label}</span><span>{task.done ? '✓' : ''}</span></a>)}
          {reviews.map((module) => <a class="home-row" href={`#/m/${module.id}/review`} key={module.id}><span>{reviewLabel(module)} · {module.toDo ? `${module.toDo} to do${module.toDo < (module.dueNow ?? 0) ? ` · ${module.dueNow! - module.toDo} can wait` : ''}` : 'Nothing left today'}</span><span>{module.toDo ? '' : '✓'}</span></a>)}
          {!tasks.length && !reviews.length && <p class="muted">Today’s target is complete.</p>}
        </section>
        <section><h2>Modules</h2>{data?.cards.map((card) => <a class="home-row" href={`#/m/${card.m.id}`} key={card.m.id}><span>{card.m.name}</span><span>{Math.round(card.mastery * 100)}%</span></a>)}</section>
      </div>
      <p class="muted home-foot">{examDaysText(new Date(), exams)}</p>
      <p class="muted home-foot">{data?.stats.streak ?? 0} day streak · {data?.stats.todayXp ?? 0} of {DAILY_XP_GOAL.toLocaleString('en-GB')} XP</p>
      {(reefNeedsAttention || aiNeedsAttention) && <a class="muted home-foot" href={reefNeedsAttention ? '#/reef' : '#/settings'}>{reefNeedsAttention ? data?.reef.pending.length ? 'Choose a reef creature' : 'Reef needs attention' : ai?.reason === 'cap-reached' ? 'AI spending limit reached' : ai?.cap !== null && ai && ai.spent >= ai.cap * .9 ? 'AI spending limit nearly reached' : 'Check AI settings'}</a>}
    </main>
  </>;
}
