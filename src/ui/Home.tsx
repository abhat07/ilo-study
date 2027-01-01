import { useEffect, useState } from 'preact/hooks';
import { useAi, useLive, useSync } from './common';
import { load, reviewLabel, targetTasks, targetStart } from './HomeParts';
import { loadTarget, reviewTime, todaysLectures, DAILY_XP_GOAL } from '../plan/target';
import { reviewsLeft } from './neural/summary';
import { examDaysText } from '../welcome';
import { greeting } from './fun';
import { settings } from '../settings';
import { onUpdatePending, updatePending } from '../update';
import { themeFor, themeStyle } from './fun';
import { fmtMin } from '../learn/progress';
import { noticesFor } from '../valley/notices';
import { nextRewards } from '../valley/next';
import { ComingNext, NewArrivals } from './ValleyRewards';
import { DinoFile } from './DinoFile';
import { todaysPapers } from '../engine/daily';
import { paperStatus } from './Practice';
import { AnkiStatus } from './AnkiStatus';
import { REVIEWS_IN_ANKI, openHelper } from '../anki';
import { VALLEY_SHOWN } from '../valley/shown';

/** Today's plan in one line, shared by Home and the welcome. */
export function todayLine(target: Parameters<typeof targetStart>[0]): string {
  if (!target) return '';
  if (!targetStart(target)) return 'Today’s target is complete.';
  const reviews = reviewsLeft(target);
  const share = target.modules.flatMap(todaysLectures).reduce((sum, l) => sum + l.share, 0);
  const lectures = share && Math.max(0.5, Math.round(share * 2) / 2);
  const minutes = targetTasks(target).reduce((sum, task) => sum + task.minutes, 0); // exactly the rows under Today
  return [reviews ? `${reviews} review${reviews === 1 ? '' : 's'}` : '', lectures ? `${lectures} lecture${lectures === 1 ? '' : 's'}` : '', minutes ? `about ${fmtMin(minutes)}` : ''].filter(Boolean).join(' · ');
}

export function Home() {
  const data = useLive(load);
  const target = useLive(loadTarget);
  const papers = useLive(() => todaysPapers());
  const ai = useAi();
  const sync = useSync();
  const [update, setUpdate] = useState(updatePending());
  const [online, setOnline] = useState(navigator.onLine);
  const [openDino, setOpenDino] = useState<string>();
  useEffect(() => {
    const off = onUpdatePending(setUpdate);
    const updateOnline = () => setOnline(navigator.onLine);
    addEventListener('online', updateOnline); addEventListener('offline', updateOnline);
    return () => { off(); removeEventListener('online', updateOnline); removeEventListener('offline', updateOnline); };
  }, []);
  const tasks = targetTasks(target).filter((task) => !task.key.endsWith('-reviews'));
  const start = targetStart(target);
  const reviews = target?.modules ?? [];
  const exams = data?.cards.filter((card) => card.exam).map((card) => ({ label: card.m.short, date: card.exam })) ?? [];
  const valley = data?.valley;
  const valleyNotice = VALLEY_SHOWN && valley ? noticesFor(valley).find((notice) => notice.urgent) : undefined;
  const waiting = valley ? valley.pending.length + valley.choices.length : 0;
  const coming = valley ? nextRewards(valley, data?.cards ?? []).slice(0, waiting ? 2 : 3) : [];
  const aiNeedsAttention = !!ai && ((ai.cap !== null && ai.spent >= ai.cap * .9) || (!ai.ready && ai.reason !== 'offline'));
  return <>
    <main class="home-page">
      <div class="home-heading"><h1>{greeting()}{settings.getName() ? `, ${settings.getName()}` : ''}</h1><a class="phone-plan" href="#/plan">Plan</a></div>
      <p class="home-summary">{todayLine(target)}</p>
      {start && (REVIEWS_IN_ANKI && start.path === '/anki' ? <button class="btn primary home-start" onClick={() => openHelper('open')}>Start Anki</button> : <a class="btn primary home-start" href={`#${start.path}`}>Start</a>)}
      <div class="home-columns">
        <section><h2>Today</h2>
          {REVIEWS_IN_ANKI ? <AnkiStatus /> : reviews.map((module) => <a class="home-row" href={`#/m/${module.id}/review`} key={module.id}><i class="module-dot" style={themeStyle(themeFor({ short: module.short }))} /><span>{module.toDo ? `${reviewLabel(module)} · ${module.toDo} to do` : `${module.short} reviews done${module.open ? ', carry on' : ''}`}</span><span>{module.toDo ? fmtMin(reviewTime(module)) : '✓'}</span></a>)}
          {papers?.map((x) => <a class="home-row" href={`#/mcq/${x.m.id}`} key={x.id}><i class="module-dot" style={themeStyle(themeFor(x.m))} /><span>{x.m.short} MCQ paper</span><span>{paperStatus(x)}</span></a>)}
          {tasks.map((task) => <a class="home-row" href={`#${task.path}`} key={task.key}><i class="module-dot" style={themeStyle(themeFor({ short: task.short }))} /><span>{task.label}</span><span>{task.done ? '✓' : fmtMin(task.minutes)}</span></a>)}
          {!tasks.length && !reviews.length && <p class="muted">Today’s target is complete.</p>}
        </section>
        <section><h2>Modules</h2>{data?.cards.map((card) => <a class="home-row" href={`#/m/${card.m.id}`} key={card.m.id}><i class="module-dot" style={themeStyle(themeFor({ short: card.m.short }))} /><span>{card.m.name}</span><span>{Math.round(card.mastery * 100)}%</span></a>)}<a class="phone-plan" href="#/add-module">Add a module</a></section>
      </div>
      {VALLEY_SHOWN && data && valley && <div class="home-columns home-rewards"><NewArrivals state={valley} onOpen={setOpenDino} /><ComingNext rewards={waiting ? [{ key: 'pending', what: 'A reward is ready to choose', need: 'Pick one of three', note: 'Ready', days: 0, minutes: 0, path: '#/valley' }, ...coming] : coming} onOpen={setOpenDino} /></div>}
      <p class="muted home-foot">{examDaysText(new Date(), exams)}</p>
      <p class="muted home-foot">{data?.stats.streak ?? 0} day streak · {data?.stats.todayXp ?? 0} of {DAILY_XP_GOAL.toLocaleString('en-GB')} XP</p>
      {valleyNotice ? <a class="muted home-foot" href="#/valley">{valleyNotice.short}</a> : aiNeedsAttention ? <a class="muted home-foot" href="#/settings">{ai?.reason === 'cap-reached' ? 'AI spending limit reached' : ai?.cap !== null && ai && ai.spent >= ai.cap * .9 ? 'AI spending limit nearly reached' : 'Check AI settings'}</a> : null}
      {(!online || update || sync.state === 'error') && <div class="home-status">{!online && <span>Offline</span>}{update && <button onClick={() => location.reload()}>New version: reload</button>}{sync.state === 'error' && <a href="#/settings" title={sync.error}>Sync needs attention</a>}</div>}
    </main>
    {VALLEY_SHOWN && openDino && data?.valley && <DinoFile id={openDino} count={data.valley.owned.find((o) => o.animal.id === openDino)?.count ?? 0} onClose={() => setOpenDino(undefined)} />}
  </>;
}
