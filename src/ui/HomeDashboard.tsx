import { useEffect, useState } from 'preact/hooks';
import { examDate } from '../plan/store';
import { examDaysText } from '../welcome';
import { TARGET_XP } from '../plan/target';
import { dayKey } from '../engine/game';
import { onDataChange } from '../db';
import { go, TopBar, useAi, useLive } from './common';
import { Icon } from './Icon';
import { BriefingCard } from './Briefing';
import { EssayNudge, essayReady } from './EssayNudge';
import { WeekReportHome } from './WeekReport';
import { ExamCard } from './PlanPage';
import { ReefNotice, ReefTank, SeasonNote } from './Reef';
import { TargetCard } from './TargetCard';
import { AddModule, BadgeShelf, load, Quests, type CardInfo } from './HomeParts';
import { EmptyState } from './EmptyState';

function openPalette() {
  window.dispatchEvent(new Event('open-command-palette'));
}

export function HomeDashboard() {
  const [data, setData] = useState<Awaited<ReturnType<typeof load>>>();
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [addingModule, setAddingModule] = useState(false);
  const ai = useAi();

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    const refresh = () => {
      setLoadError(false);
      load().then((result) => {
        if (alive) setData(result);
      }).catch((error) => {
        console.error('Could not load the home screen', error);
        if (alive) setLoadError(true);
      });
    };
    refresh();
    const unsubscribe = onDataChange(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 150);
    });
    return () => {
      alive = false;
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [retry]);

  const examLine = useLive(async () => {
    const modules = data?.cards ?? [];
    const exams = await Promise.all(modules.map(async (card) => ({ label: card.m.short, date: await examDate(card.m.id) })));
    return examDaysText(new Date(), exams);
  }, [data?.cards.length]);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const onPointerMove = (event: PointerEvent) => {
      const card = (event.target as Element | null)?.closest<HTMLElement>('.home-page .tilt-card');
      if (!card) return;
      const bounds = card.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      card.style.setProperty('--glow-x', `${x}px`);
      card.style.setProperty('--glow-y', `${y}px`);
      card.style.setProperty('--tilt-x', `${((y / bounds.height) - .5) * -4}deg`);
      card.style.setProperty('--tilt-y', `${((x / bounds.width) - .5) * 4}deg`);
    };
    document.addEventListener('pointermove', onPointerMove);
    return () => document.removeEventListener('pointermove', onPointerMove);
  }, []);

  return (
    <div class="home-page cortex-home">
      <TopBar title="Home">
        {examLine && <span class="home-exam-chip">{examLine}</span>}
        <button class="chip home-search" onClick={openPalette} aria-label="Search, Command K">Search <kbd>⌘K</kbd></button>
      </TopBar>

      {!data ? (
        <div class="wrap home-loading">
          {loadError
            ? <EmptyState icon="cloud-alert" text="Home data could not be loaded." action={<button class="btn sm" onClick={() => setRetry((value) => value + 1)}>Try again</button>} />
            : <EmptyState icon="sync" text="Loading your home screen…" />}
        </div>
      ) : (
        <main class="home-layout">
          <section class="home-columns" aria-label="Study and progress">
            <div class="home-column home-study">
              <h2 class="home-column-title">Study</h2>
              <article class="card tilt-card overview-plan">
                <h2>Today's plan</h2>
                <TargetCard />
              </article>
              <BriefingCard />
              <ExamCard />
              <EssayNudge ready={essayReady(data.cards)} />
              <BossChallenges modules={data.cards} />
              <ForecastCard forecast={data.forecast} today={data.cards.reduce((sum, card) => sum + card.due, 0)} />
              <WeakestCard modules={data.cards} />
              <article class="card tilt-card overview-map">
                <h2>Knowledge map</h2>
                <KnowledgeMap modules={data.cards} />
              </article>
            </div>

            <div class="home-column home-progress">
              <h2 class="home-column-title">Progress &amp; reef</h2>
              <StreakCard data={data} />
              <HeatmapCard days={data.stats.streakInfo.days} />
              <article class="card tilt-card overview-reef">
                <div class="overview-card-head"><h2>Reef</h2><a href="#/reef" aria-label="Open reef">Open <Icon name="chevron-right" size={13} /></a></div>
                <a class="reef-overview-link" href="#/reef" aria-label="Open the reef">
                  <div class="reef-wrap compact-reef"><ReefTank reef={data.reef} H={145} onClick={() => go('/reef')} /></div>
                  <p>{data.reef.creatures} creatures · {data.reef.polyps} coral polyps</p>
                </a>
              </article>
              <div class="reef-updates">
                <WeekReportHome />
                {(data.reef.pending.length > 0 || data.reef.weather.level > 0 || data.stats.streakInfo.bleach > 0) && (
                  <article class="card more-reef-status">
                    <h2>Reef updates</h2>
                    {data.reef.pending.length > 0 && (
                      <div class="reef-level-up">
                        <b>Level up!</b> Choose a new reef creature ({data.reef.pending.length} waiting).
                        <button class="btn sm" onClick={() => go('/reef')}>Choose creature</button>
                      </div>
                    )}
                    <ReefNotice reef={data.reef} />
                    <SeasonNote reef={data.reef} />
                  </article>
                )}
                <Quests g={data.stats} />
                <BadgeShelf g={data.stats} />
              </div>
            </div>
          </section>

          <section class="home-modules" aria-label="Modules">
            <div class="home-modules-heading">
              <h2>Modules</h2>
              {ai && !ai.ready && ai.reason !== 'offline' && <span class="notice small">{ai.message} {ai.reason !== 'cap-reached' && <a href="#/settings">Open settings</a>}</span>}
            </div>
            <div class="home-modules-grid">
              {data.cards.map((module) => (
                <article class="card more-module" key={module.m.id}>
                  <h2>{module.m.short} · {module.m.name}</h2>
                  <p class="small muted">
                    {module.files ? `${module.files} files · ${module.ilos} ILOs · ${module.due} reviews due` : 'Add this module’s slides, transcripts and ILOs.'}
                  </p>
                  <div class="row">
                    <button class="btn sm" onClick={() => go(`/m/${module.m.id}/upload`)}>Upload</button>
                    <button class="btn sm" onClick={() => go(`/m/${module.m.id}`)}>Lectures & progress</button>
                    {module.ilos > 0 && <button class="btn sm" onClick={() => go(`/m/${module.m.id}/study`)}>Mixed review</button>}
                  </div>
                </article>
              ))}
              {addingModule
                ? <AddModule onDone={() => setAddingModule(false)} />
                : <button class="btn ghost add-module" onClick={() => setAddingModule(true)}><Icon name="plus" /> Add a module</button>}
            </div>
          </section>
        </main>
      )}
    </div>
  );
}

function StreakCard({ data }: { data: Awaited<ReturnType<typeof load>> }) {
  const dayMap = new Map(data.stats.streakInfo.days.map((day) => [dayKey(day.date), day]));
  const dates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    return date;
  });
  return (
    <article class="card tilt-card overview-streak">
      <h2>Streak</h2>
      <strong class="streak-number">{data.stats.streak}</strong>
      <div class="streak-caption">days in a row</div>
      <div class="streak-week" aria-label="Last seven days">
        {dates.map((date) => {
          const day = dayMap.get(dayKey(date.getTime()));
          const label = date.toLocaleDateString('en-GB', { weekday: 'short' }).slice(0, 1);
          return <span class={day?.answers ? 'active' : ''} title={day ? `${day.answers} answers` : 'No activity'}>{label}</span>;
        })}
      </div>
      <div class="xp-track"><span style={{ width: `${Math.min(100, data.stats.todayXp / TARGET_XP * 100)}%` }} /></div>
      <div class="xp-caption"><span>XP today</span><span>{data.stats.todayXp} / {TARGET_XP}</span></div>
    </article>
  );
}

function BossChallenges({ modules }: { modules: CardInfo[] }) {
  const challenges = modules.flatMap((module) => {
    const lecture = module.lectures.find((row) => row.lecture.iloIds.length);
    return lecture ? [{ module, lecture }] : [];
  });
  if (!challenges.length) return null;
  return (
    <article class="card home-boss-challenges">
      <h2>Boss challenges</h2>
      {challenges.map(({ module, lecture }) => (
        <div class="more-module-boss" key={module.m.id}>
          <button class="btn sm" onClick={() => go(`/m/${module.m.id}/l/${lecture.lecture.id}/boss`)}>
            {module.m.short} challenge
          </button>
          <span class="small muted">{lecture.lecture.title}</span>
        </div>
      ))}
    </article>
  );
}

function KnowledgeMap({ modules }: { modules: CardInfo[] }) {
  const clusterWidth = 260;
  const nodes = modules.flatMap((module, moduleIndex) => {
    const lectures = module.lectures.filter((row) => row.lecture.iloIds.length);
    return lectures.map((row, index) => ({
      module,
      row,
      x: moduleIndex * clusterWidth + clusterWidth / 2 + (index % 4 - 1.5) * 42,
      y: 92 + Math.floor(index / 4) * 58,
    }));
  });
  const padding = 18;
  const minX = Math.min(0, ...nodes.map((node) => node.x - 22));
  const maxX = Math.max(modules.length * clusterWidth, ...nodes.map((node) => node.x + 22));
  const maxY = Math.max(92, ...nodes.map((node) => node.y + 22));
  const width = maxX - minX + padding * 2;
  const height = maxY + padding;
  return (
    <svg class="knowledge-network" viewBox={`${minX - padding} 0 ${width} ${height}`} role="img" aria-label="Lecture knowledge map grouped by module">
      {modules.map((module, moduleIndex) => {
        const points = nodes.filter((node) => node.module.m.id === module.m.id);
        return (
          <g key={module.m.id}>
            <text class="map-module-label" x={moduleIndex * 260 + 130} y="30" text-anchor="middle">{module.m.short}</text>
            {points.slice(1).map((point, index) => {
              const previous = points[index];
              return <line class="map-edge" x1={previous.x} y1={previous.y} x2={point.x} y2={point.y} />;
            })}
            {points.map(({ row, x, y }) => {
              const mastery = row.st.frac;
              const radius = 5 + mastery * 7;
              return (
                <g class={mastery < .35 ? 'map-node weak' : 'map-node'} role="link" tabIndex={0}
                  aria-label={`${row.lecture.title}, ${Math.round(mastery * 100)} per cent mastery`}
                  onClick={() => go(`/m/${module.m.id}/l/${row.lecture.id}`)}
                  onKeyDown={(event) => { if (event.key === 'Enter') go(`/m/${module.m.id}/l/${row.lecture.id}`); }}>
                  <title>{row.lecture.title} · {Math.round(mastery * 100)}%</title>
                  {mastery < .35 && <circle class="map-pulse" cx={x} cy={y} r={radius + 4} />}
                  <circle class="map-point" cx={x} cy={y} r={radius} opacity={.2 + mastery * .8} />
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

function ForecastCard({ forecast, today }: { forecast: number[]; today: number }) {
  const values = [today, ...forecast.slice(0, 6)];
  const peak = Math.max(1, ...values);
  const todayDate = new Date();
  const weekdays = values.map((_, index) => {
    const date = new Date(todayDate);
    date.setDate(todayDate.getDate() + index);
    return date.toLocaleDateString('en-GB', { weekday: 'short' });
  });
  return (
    <article class="card tilt-card overview-forecast">
      <h2>Reviews · next 7 days</h2>
      <svg class="forecast-chart" viewBox="0 0 360 150" role="img" aria-label={`Review forecast: ${values.join(', ')}`}>
        {values.map((value, index) => {
          const x = 15 + index * 49;
          const barHeight = Math.max(3, value / peak * 92);
          return (
            <g key={index}>
              <text class="forecast-value" x={x + 15} y={132 - barHeight - 7} text-anchor="middle">{value}</text>
              <rect class={index === 0 ? 'forecast-bar today' : 'forecast-bar'} x={x} y={132 - barHeight} width="30" height={barHeight} rx="7" />
              <text class="forecast-day" x={x + 15} y="148" text-anchor="middle">{weekdays[index]}</text>
            </g>
          );
        })}
      </svg>
    </article>
  );
}

function HeatmapCard({ days }: { days: Awaited<ReturnType<typeof load>>['stats']['streakInfo']['days'] }) {
  const byDate = new Map(days.map((day) => [dayKey(day.date), day]));
  const cells = Array.from({ length: 84 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (83 - index));
    return { date, activity: byDate.get(dayKey(date.getTime())) };
  });
  return (
    <article class="card tilt-card overview-heatmap">
      <h2>Study days · last 12 weeks</h2>
      <div class="heatmap-cells" role="img" aria-label="Study activity for the last 12 weeks">
        {cells.map(({ date, activity }) => (
          <i class={activity?.answers ? `heat-${Math.min(3, Math.ceil(activity.answers / 8))}` : ''} title={`${date.toLocaleDateString('en-GB')}: ${activity?.answers ?? 0} answers`} />
        ))}
      </div>
      <div class="heatmap-legend"><span>Less</span><i /><i class="level-1" /><i class="level-2" /><i class="level-3" /><span>More</span></div>
    </article>
  );
}

function WeakestCard({ modules }: { modules: CardInfo[] }) {
  const weakest = modules.flatMap((module) => module.lectures
    .filter((row) => row.lecture.iloIds.length)
    .map((row) => ({ module, row })))
    .sort((a, b) => a.row.st.frac - b.row.st.frac)
    .slice(0, 3);
  return (
    <article class="card tilt-card overview-weakest">
      <h2>Weakest topics</h2>
      {weakest.map(({ module, row }) => (
        <div class="weak-topic" key={row.lecture.id}>
          <div class="weak-topic-title">{row.lecture.title}<small>{module.m.short} · {Math.round(row.st.frac * 100)}%</small></div>
          <button class="btn sm" onClick={() => go(`/m/${module.m.id}/l/${row.lecture.id}`)}>Study</button>
        </div>
      ))}
    </article>
  );
}

