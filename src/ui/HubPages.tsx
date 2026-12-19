import { useEffect, useState } from 'preact/hooks';
import { dayKey, QUEST_XP } from '../engine/game';
import { examDate } from '../plan/store';
import { TARGET_XP, type Target, type TargetModule } from '../plan/target';
import { loadWeek, weekStart } from '../reef/report';
import { ReefNotice, SeasonNote } from './Reef';
import { useLive } from './common';
import { AddModule, type HomeData } from './HomeParts';
import { BriefingCard } from './Briefing';
import { accentStrong, themeFor, themeStyle } from './fun';

export interface TodayTask {
  key: string;
  short: string;
  label: string;
  minutes: number;
  done: boolean;
  path: string;
}

/** "Genetics", or the short name when the full one is long ("AMB"). */
const callIt = (m: TargetModule) => (m.name && !m.name.includes(' ') ? m.name : m.short);
const reviewLabel = (m: TargetModule) => (m.dueNow ? `Start ${callIt(m)} review` : `${callIt(m)} reviews done`);

export function targetTasks(target?: Target | null): TodayTask[] {
  if (!target) return [];
  return target.modules.flatMap((module) => {
    const tasks: TodayTask[] = [];
    if (module.reviewGoal > 0 || module.dueNow) {
      tasks.push({
        key: `${module.id}-reviews`,
        short: module.short,
        label: reviewLabel(module),
        minutes: module.dueNow ?? 0,
        done: !module.dueNow,
        path: `/m/${module.id}/review`,
      });
    }
    if (module.goal > 0 && module.next) {
      const lectureLabel = module.next.label.startsWith(module.short)
        ? module.next.label
        : `${module.short} ${module.next.label}`;
      tasks.push({
        key: `${module.id}-learn`,
        short: module.short,
        label: `Learn: ${lectureLabel}`,
        minutes: Math.max(5, Math.round(module.goal * 20)),
        done: module.doneToday >= module.goal,
        path: module.next.path,
      });
    }
    return tasks;
  });
}

export function targetStart(target?: Target | null) {
  const tasks = targetTasks(target);
  const first = tasks.find((t) => !t.done) ?? tasks[0];
  return first ? { path: first.path, label: first.label } : undefined;
}

export function quickFivePath(target?: Target | null) {
  const module = [...(target?.modules ?? [])]
    .sort((a, b) => (b.reviewGoal - b.reviewsDone) - (a.reviewGoal - a.reviewsDone))[0];
  return module ? `/m/${module.id}/study/5` : '/plan';
}

export function TodayHub({ data, target }: { data: HomeData; target?: Target | null }) {
  const tasks = targetTasks(target).filter((t) => !t.key.endsWith('-reviews'));
  const reviews = [...(target?.modules ?? [])].sort((a, b) => a.short.localeCompare(b.short)); // same places every day
  const quickPath = quickFivePath(target);
  const bars = [data.cards.reduce((sum, card) => sum + card.due, 0), ...data.forecast.slice(0, 6)];
  const max = Math.max(1, ...bars);

  return <div class="hub-grid today-grid">
    <article class="card neural-card hub-card today-plan-card">
      <h3>Today’s plan</h3>
      {reviews.length > 0 && <div class="review-starts">
        {reviews.map((m) => <a class={`review-start mod-edge${m.dueNow ? '' : ' done'}`} style={themeStyle(themeFor({ short: m.short }))} href={`#/m/${m.id}/review`} key={m.id}>
          <span class="mock-tick" aria-hidden="true">{m.dueNow ? '' : '✓'}</span>
          <span><b>{reviewLabel(m)}</b><small>{m.dueNow ? `${m.dueNow} to do` : 'Nothing left today'}</small></span>
        </a>)}
      </div>}
      {tasks.length > 0 ? tasks.map((task) => <a class={`mock-task mod-edge${task.done ? ' done' : ''}`} style={themeStyle(themeFor({ short: task.short }))} href={`#${task.path}`} key={task.key}>
        <span class="mock-tick" aria-hidden="true">{task.done ? '✓' : ''}</span>
        <span class="mock-task-title">{task.label}</span>
        <small>{task.minutes} min</small>
      </a>) : !reviews.length && <p class="mock-muted">Nothing left on today’s target.</p>}
      <p class="mock-low-energy">Not feeling it? <a href={`#${quickPath}`}>Just 5 questions</a> still counts for your streak.</p>
    </article>

    <article class="card neural-card hub-card forecast-card">
      <h3>Reviews · next 7 days</h3>
      <div class="mock-bars" role="img" aria-label={`Reviews due: ${bars.join(', ')}`}>
        {bars.map((value, index) => {
          const date = new Date();
          date.setDate(date.getDate() + index);
          const label = date.toLocaleDateString('en-GB', { weekday: 'short' });
          const height = Math.max(3, value / max * 110);
          return <div class={index === 0 ? 'today' : ''} key={index}>
            <span>{value}</span><i style={{ height: `${height}px` }} /><small>{label}</small>
          </div>;
        })}
      </div>
    </article>

    <WeakTopics modules={data.cards} />
    <BriefingCard />
  </div>;
}

function WeakTopics({ modules }: { modules: HomeData['cards'] }) {
  const weakest = modules.flatMap((module) => module.lectures
    .filter((row) => row.lecture.iloIds.length)
    .map((row) => ({ module, row })))
    .sort((a, b) => a.row.st.frac - b.row.st.frac)
    .slice(0, 3);

  return <article class="card neural-card hub-card weak-topics-card">
    <h3>Weakest topics</h3>
    {weakest.map(({ module, row }) => {
      const mastery = Math.max(0, Math.min(1, row.st.frac));
      return <div class="mock-topic-row mod-edge" style={themeStyle(themeFor(module.m))} key={`${module.m.id}-${row.lecture.id}`}>
        <a href={`#/m/${module.m.id}/l/${row.lecture.id}`}>{module.m.short} · {row.lecture.title}</a>
        <span class="mock-meter"><i style={{ width: `${mastery * 100}%` }} /></span>
        <small>{Math.round(mastery * 100)}%</small>
        <a class="btn ghost sm" href={`#/m/${module.m.id}/l/${row.lecture.id}`}>Drill</a>
      </div>;
    })}
    {!weakest.length && <p class="mock-muted">Add lecture outcomes to see what needs practice.</p>}
  </article>;
}

export function KnowledgeHub({ data, addingModule, onAddModule, onDoneAdding }: {
  data: HomeData;
  addingModule: boolean;
  onAddModule: () => void;
  onDoneAdding: () => void;
}) {
  const [examDays, setExamDays] = useState<Record<string, number | null>>({});
  useEffect(() => {
    let alive = true;
    const today = new Date();
    const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    void Promise.all(data.cards.map(async (module) => {
      const date = await examDate(module.m.id);
      if (!date) return [module.m.id, null] as const;
      const [year, month, day] = date.split('-').map(Number);
      return [module.m.id, Math.ceil((new Date(year, month - 1, day).getTime() - midnight) / 86_400_000)] as const;
    })).then((entries) => {
      if (alive) setExamDays(Object.fromEntries(entries));
    });
    return () => { alive = false; };
  }, [data.cards]);

  return <div class="hub-grid knowledge-grid">
    <article class="card neural-card hub-card knowledge-map-card">
      <h3>Knowledge map · brighter = stronger</h3>
      <KnowledgeMap modules={data.cards} />
    </article>
    <article class="card neural-card hub-card modules-card">
      <header class="mock-card-heading">
        <h3>Modules</h3>
        {!addingModule && <button class="mock-link-button" onClick={onAddModule}>+ Add a module</button>}
      </header>
      <div class="mock-modules-grid">
        {data.cards.map((module) => {
          const days = examDays[module.m.id];
          const examLabel = days === null || days === undefined
            ? 'exam date not set'
            : days < 0 ? 'exam passed' : `exam in ${days} days`;
          return <section class="mock-module mod-edge" style={themeStyle(themeFor(module.m))} key={module.m.id}>
            <h4><a href={`#/m/${module.m.id}`}>{module.m.short}</a><span>{Math.round(module.mastery * 100)}% · {examLabel}</span></h4>
            {module.lectures.map(({ lecture, st }) => <a class="mock-lecture-row" href={`#/m/${module.m.id}/l/${lecture.id}`} key={lecture.id}>
              <span>L{lecture.number} · {lecture.title}</span><small>{Math.round(st.frac * 100)}%</small>
            </a>)}
            {!module.lectures.length && <p class="mock-muted">No lectures yet.</p>}
          </section>;
        })}
        {addingModule && <AddModule onDone={onDoneAdding} />}
      </div>
    </article>
  </div>;
}

function KnowledgeMap({ modules }: { modules: HomeData['cards'] }) {
  const columnWidth = 470;
  const width = Math.max(1000, 120 + modules.length * columnWidth);
  const lectureCount = Math.max(1, ...modules.map((module) => module.lectures.filter((row) => row.lecture.iloIds.length).length));
  const rowGap = Math.min(90, 130 / Math.max(1, Math.ceil(lectureCount / 3)));
  const height = 220;

  return <svg class="mock-knowledge-map" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Lecture mastery map grouped by module">
    {modules.map((module, moduleIndex) => {
      const lectures = module.lectures.filter((row) => row.lecture.iloIds.length);
      const originX = 120 + moduleIndex * columnWidth;
      const points = lectures.map((row, index) => ({
        row,
        x: originX + (index % 3) * 150,
        y: 70 + Math.floor(index / 3) * rowGap + (index % 2) * Math.min(18, rowGap * .2),
      }));
      return <g key={module.m.id}>
        <text class="mock-map-module" style={{ fill: accentStrong(themeFor(module.m)) }} x={originX + 150} y="24">{module.m.short}</text>
        {points.slice(1).map((point, index) => <line class="mock-map-edge" key={`${module.m.id}-edge-${index}`} x1={points[index].x} y1={points[index].y} x2={point.x} y2={point.y} />)}
        {points.map(({ row, x, y }) => {
          const mastery = Math.max(0, Math.min(1, row.st.frac));
          const radius = 8 + mastery * 8;
          return <a href={`#/m/${module.m.id}/l/${row.lecture.id}`} key={row.lecture.id} aria-label={`${row.lecture.title}, ${Math.round(mastery * 100)}% mastery`}>
            <circle cx={x} cy={y} r={radius} fill="var(--brand-3)" fill-opacity={.12 + mastery * .88} stroke="var(--brand-3)" />
            <title>{row.lecture.title} · {Math.round(mastery * 100)}%</title>
          </a>;
        })}
      </g>;
    })}
  </svg>;
}

export function ProgressHub({ data, yesterday }: { data: HomeData; yesterday?: number }) {
  const week = useLive(() => loadWeek(weekStart(Date.now())));
  const days = data.stats.streakInfo.days;
  const dayMap = new Map(days.map((day) => [dayKey(day.date), day]));
  const heat = Array.from({ length: 84 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (83 - index));
    const answers = dayMap.get(dayKey(date.getTime()))?.answers ?? 0;
    return { date, level: answers ? Math.min(3, Math.ceil(answers / 8)) : 0, answers };
  });
  const studiedDays = week?.days.filter((day) => day.answers > 0).length ?? 0;
  const bestDay = week?.bestDay;
  const xpProgress = Math.min(1, data.stats.todayXp / TARGET_XP);

  return <div class="hub-grid progress-grid">
    <article class="card neural-card hub-card streak-card">
      <h3>Streak</h3>
      <div class="mock-big">{data.stats.streak}</div>
      <p>{data.stats.streak === 1 ? 'day' : 'days'} in a row · {data.stats.todayXp} / {TARGET_XP} XP today</p>
      <div class="mock-meter xp-meter"><i style={{ width: `${xpProgress * 100}%` }} /></div>
    </article>
    <article class="card neural-card hub-card activity-card">
      <h3>Study days · last 12 weeks</h3>
      <div class="mock-heatmap" role="img" aria-label="Study activity for the last 12 weeks">
        {heat.map(({ date, level, answers }) => <i class={`level-${level}`} title={`${date.toLocaleDateString('en-GB')}: ${answers} answers`} key={date.getTime()} />)}
      </div>
    </article>
    <article class="card neural-card hub-card week-card">
      <h3>This week</h3>
      <p class="mock-week-summary">Studied {studiedDays} of 7 days.{bestDay?.answers ? ` Best day ${new Date(bestDay.date).toLocaleDateString('en-GB', { weekday: 'long' })} (${bestDay.answers} answers).` : ''}{yesterday !== undefined ? ` ${yesterday}% right yesterday.` : ''}</p>
    </article>
    <article class="card neural-card hub-card badges-card">
      <h3>Badges</h3>
      <div class="mock-badges">
        {data.stats.badges.map((badge) => <span class={`mock-badge${badge.earned ? ' earned' : ''}`} key={badge.id} title={badge.desc}>{badge.name}</span>)}
      </div>
    </article>
    <article class="card neural-card hub-card reef-card">
      <header class="mock-card-heading"><h3>Reef</h3><a href="#/reef">Open reef →</a></header>
      <p class="reef-count">{data.reef.creatures} creatures · {data.reef.polyps} coral polyps</p>
      <div class="reef-compact-lines">
        {data.reef.pending.length > 0 && <p>Level up · <a href="#/reef">Choose a creature ({data.reef.pending.length} waiting)</a></p>}
        {(data.reef.weather.level >= 2 || data.stats.streakInfo.bleach > 0) && <ReefNotice reef={data.reef} />}
        <SeasonNote reef={data.reef} />
      </div>
    </article>
    <DailyQuests quests={data.stats.quests} />
  </div>;
}

function DailyQuests({ quests }: { quests: HomeData['stats']['quests'] }) {
  const completed = quests.filter((quest) => quest.done).length;
  return <article class="card neural-card hub-card quests-card">
    <header class="mock-card-heading"><h3>Daily quests</h3><small>{completed}/3 · +{QUEST_XP} XP each</small></header>
    <div class="mock-quests">
      {quests.map((quest) => <div class={`mock-quest${quest.done ? ' done' : ''}`} key={quest.id}>
        <span class="quest-emoji">{quest.done ? '✓' : quest.emoji}</span>
        <span class="quest-title">{quest.label}</span>
        <span class="quest-count">{quest.progress}/{quest.target}</span>
        <span class="quest-track"><i style={{ width: `${quest.target ? Math.min(100, quest.progress / quest.target * 100) : 0}%` }} /></span>
      </div>)}
    </div>
    <p class="quest-footer">New quests every day.</p>
  </article>;
}
