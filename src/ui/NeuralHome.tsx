import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { byModule, onDataChange } from '../db';
import { examDate } from '../plan/store';
import { fmtLectures, loadTarget, TARGET_XP, type Target } from '../plan/target';
import { useAi } from './common';
import { load, type HomeData } from './HomeParts';
import { NeuralHero } from './NeuralHero';
import { KnowledgeHub, ProgressHub, targetStart, TodayHub } from './HubPages';
import { createNetwork, type NetworkHub, type NeuralNetwork } from './neural/network';
import { homeSummary, reviewsLeft, targetMetrics } from './neural/summary';

type HubId = NetworkHub['id'];
const HUB_IDS: HubId[] = ['today', 'knowledge', 'progress'];
const HUB_COLORS: Record<HubId, string> = { today: 'var(--brand)', knowledge: 'var(--brand-3)', progress: 'var(--bad)' };

function useHomeData() {
  const [data, setData] = useState<HomeData>();
  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    const refresh = () => void load()
      .then((value) => { if (alive) setData(value); })
      .catch((error) => console.error('Could not load home data', error));
    refresh();
    const unsubscribe = onDataChange(() => {
      clearTimeout(timer);
      timer = window.setTimeout(refresh, 150);
    });
    return () => { alive = false; unsubscribe(); clearTimeout(timer); };
  }, []);
  return data;
}

function makeHubs(data: HomeData, target?: Target | null): NetworkHub[] {
  const summary = homeSummary(data.cards);
  const metrics = targetMetrics(target);
  const mastery = data.cards.length
    ? data.cards.reduce((sum, card) => sum + card.mastery, 0) / data.cards.length
    : 0;
  return [
    {
      id: 'today', x: 500, y: 170, radius: 112, color: HUB_COLORS.today, title: 'TODAY',
      value: countReviews(target ? reviewsLeft(target) : summary.reviews),
      subline: `+ ${fmtLectures(target?.goal ?? summary.lectures)} lectures · about ${formatDuration(metrics.minutes)}`,
      action: 'Start →', ring: metrics.ring,
    },
    {
      id: 'knowledge', x: 240, y: 390, radius: 96, color: HUB_COLORS.knowledge, title: 'KNOWLEDGE',
      value: `${Math.round(mastery * 100)}%`,
      subline: data.cards.map((card) => `${card.m.short} ${Math.round(card.mastery * 100)}%`).join(' · '),
      action: 'Open map →', ring: mastery,
    },
    {
      id: 'progress', x: 760, y: 390, radius: 96, color: HUB_COLORS.progress, title: 'PROGRESS',
      value: `${data.stats.streak} days`, subline: `streak · ${data.stats.todayXp} / ${TARGET_XP} XP`,
      action: 'Open →', ring: Math.min(1, data.stats.todayXp / TARGET_XP),
    },
  ];
}

const countReviews = (n: number) => `${n} review${n === 1 ? '' : 's'}`;

function formatDuration(minutes: number) {
  if (!minutes) return 'no time';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return `${hours} h${remainder ? ` ${remainder} min` : ''}`;
}

export function NeuralHome() {
  const data = useHomeData();
  const initialTarget = useMemo(() => loadTarget(), []);
  const liveTarget = useTarget(initialTarget);
  const ai = useAi();
  const [hash, setHash] = useState(location.hash);
  const [closingHub, setClosingHub] = useState<HubId | null>(null);
  const [addingModule, setAddingModule] = useState(false);
  const [now, setNow] = useState(new Date());
  const networkRef = useRef<NeuralNetwork | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const inHubTransition = useRef(false);
  const previousHub = useRef<HubId | null>(null);
  const engineOpened = useRef(false);
  const [exams, setExams] = useState<{ short: string; date: string }[]>([]);
  const [yesterday, setYesterday] = useState<number>();
  const [ready, setReady] = useState(false);

  const routeHub = hash.match(/^#\/hub\/(today|knowledge|progress)$/)?.[1] as HubId | undefined;
  const displayedHub = routeHub ?? closingHub;
  const currentHubs = useMemo(() => data ? makeHubs(data, liveTarget) : [], [data, liveTarget]);

  useEffect(() => {
    const update = () => setHash(location.hash);
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);

  useEffect(() => {
    let width = innerWidth; // the iPhone keyboard changes height only, so ignore that
    const closeForViewportChange = () => {
      if (innerWidth === width) return;
      width = innerWidth;
      if (!location.hash.match(/^#\/hub\/(today|knowledge|progress)$/)) return;
      void networkRef.current?.close();
      document.querySelector('.neural-synapses')?.replaceChildren();
      engineOpened.current = false;
      inHubTransition.current = true;
      setClosingHub(null);
      location.hash = '/';
    };
    addEventListener('resize', closeForViewportChange);
    addEventListener('orientationchange', closeForViewportChange);
    return () => {
      removeEventListener('resize', closeForViewportChange);
      removeEventListener('orientationchange', closeForViewportChange);
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!data) return;
    let alive = true;
    void Promise.all(data.cards.map(async (card) => ({ short: card.m.short, date: await examDate(card.m.id) })))
      .then((result) => { if (alive) setExams(result); });
    const start = new Date();
    start.setDate(start.getDate() - 1);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    void Promise.all(data.cards.map((card) => byModule('attempts', card.m.id))).then((groups) => {
      const attempts = groups.flat().filter((attempt) => attempt.at >= start.getTime() && attempt.at < end.getTime() && !attempt.elaboration);
      if (alive && attempts.length) setYesterday(Math.round(attempts.reduce((sum, attempt) => sum + attempt.score, 0) / attempts.length * 100));
      else if (alive) setYesterday(undefined);
    });
    return () => { alive = false; };
  }, [data]);

  useEffect(() => {
    const svg = svgRef.current;
    const hero = document.getElementById('neural-hero');
    const stage = stageRef.current;
    const hint = hintRef.current;
    if (!data || liveTarget === undefined || !svg || !hero || !stage || !hint) return;
    const hubs = currentHubs;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const network = createNetwork(svg, hubs, {
      reduced,
      activity: data.stats.streakInfo.days.at(-1)?.answers ?? 0,
      hero,
      stage,
      hint,
      getPage: (id) => document.querySelector<HTMLElement>(`[data-neural-page="${id}"]`),
      navigate: (id) => {
        if (id) {
          // with reduced motion there is no reveal, so the page must show at once
          engineOpened.current = !reduced;
          location.hash = `/hub/${id}`;
        } else {
          inHubTransition.current = true;
          engineOpened.current = false;
          if (location.hash !== '#/') location.hash = '/';
        }
      },
    });
    networkRef.current = network;
    setReady(true);
    if (!routeHub && !reduced) void network.loadIn();
    return () => {
      network.destroy();
      networkRef.current = null;
    };
    // Data is read once to build all SVG geometry and labels for the mounted Home.
    // Data refreshes replace the engine as a whole, keeping its lifecycle bounded.
  }, [!!data, liveTarget !== undefined]);

  useEffect(() => {
    if (currentHubs.length === 3) networkRef.current?.update(currentHubs, data?.stats.streakInfo.days.at(-1)?.answers ?? 0);
  }, [currentHubs, data?.stats.streakInfo.days]);

  useEffect(() => {
    if (routeHub) {
      previousHub.current = routeHub;
      return;
    }
    const previous = previousHub.current;
    previousHub.current = null;
    if (!previous || inHubTransition.current || !engineOpened.current) {
      inHubTransition.current = false;
      return;
    }
    setClosingHub(previous);
    requestAnimationFrame(() => {
      void networkRef.current?.close().finally(() => setClosingHub(null));
    });
  }, [routeHub]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && displayedHub) {
        event.preventDefault();
        closeHub();
      }
      if (!displayedHub && HUB_IDS[Number(event.key) - 1] && !event.metaKey && !event.ctrlKey && !event.altKey
        && !/INPUT|TEXTAREA/.test((event.target as HTMLElement)?.tagName ?? '')) {
        void networkRef.current?.open(HUB_IDS[Number(event.key) - 1]);
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [displayedHub]);

  function closeHub() {
    if (!engineOpened.current) {
      location.hash = '/';
      return;
    }
    void networkRef.current?.close();
  }

  const targetMetricsForSummary = targetMetrics(liveTarget);
  const summary = homeSummary(data?.cards ?? []);
  const targetDue = liveTarget ? reviewsLeft(liveTarget) : summary.reviews;
  const targetLectures = liveTarget?.goal ?? summary.lectures;
  const first = targetStart(liveTarget);
  const reef = data?.reef;
  const aiMessage = ai && !ai.ready && ai.reason !== 'offline' ? 'AI needs attention' : undefined;

  return <div class={`neural-home${displayedHub ? ' hub-open' : ''}${ready || displayedHub ? ' neural-ready' : ''}`}>
    <NeuralHero
      now={now}
      exams={exams}
      streak={data?.stats.streak ?? 0}
      todayXp={data?.stats.todayXp ?? 0}
      yesterday={yesterday}
      reef={reef}
      aiMessage={aiMessage}
      summary={<>Tonight: <b>{countReviews(targetDue)}</b> and <b>{fmtLectures(targetLectures)} lectures</b>, about <b>{formatDuration(targetMetricsForSummary.minutes)}</b>. {first ? <>Start with <a href={`#${first.path}`}>{first.label}</a>.</> : 'You’re all caught up.'}</>}
    />
    <div class="neural-hub-cards" aria-label="Study hubs">
      {currentHubs.map((hub) => <button key={hub.id} class="neural-hub-card" onClick={() => { location.hash = `/hub/${hub.id}`; }}>
        <span class="neural-hub-card-title" style={{ color: hub.color }}>{hub.title}</span>
        <strong>{hub.value}</strong>
        <span>{hub.subline}</span>
        <b>{hub.action}</b>
      </button>)}
    </div>
    <div class={`neural-stage${displayedHub ? ' dormant' : ''}`} ref={stageRef}>
      <svg class="neural-network" ref={svgRef} viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid meet" role="group" aria-label="Study hubs" />
    </div>
    <div class="neural-hint" ref={hintRef} hidden={!!displayedHub}>Click a neuron to open it · 1, 2, 3 on the keyboard</div>
    {displayedHub && <section class={`neural-page${engineOpened.current ? '' : ' open'}`} data-neural-page={displayedHub} style={{ '--hub-color': HUB_COLORS[displayedHub] } as any}><svg class="neural-synapses" aria-hidden="true" />
      <header class="neural-page-top">
        <button class="btn ghost" onClick={closeHub}>← Home</button>
        <i />
        <h2>{displayedHub === 'today' ? 'Today' : displayedHub === 'knowledge' ? 'Knowledge' : 'Progress'}</h2>
        {displayedHub === 'today' && <button class="btn primary" onClick={() => { const start = targetStart(liveTarget); if (start) location.hash = `#${start.path}`; }}>Start →</button>}
      </header>
      {data && displayedHub === 'today' && <TodayHub data={data} target={liveTarget} />}
      {data && displayedHub === 'knowledge' && <KnowledgeHub data={data} addingModule={addingModule} onAddModule={() => setAddingModule(true)} onDoneAdding={() => setAddingModule(false)} />}
      {data && displayedHub === 'progress' && <ProgressHub data={data} yesterday={yesterday} />}
    </section>}
  </div>;
}

function useTarget(initialTarget: Promise<Target | null>) {
  const [target, setTarget] = useState<Target | null>();
  useEffect(() => {
    let alive = true;
    void initialTarget.then((value) => { if (alive) setTarget(value); });
    return () => { alive = false; };
  }, [initialTarget]);
  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => void loadTarget().then(setTarget), 150);
    };
    const unsubscribe = onDataChange(refresh);
    return () => { unsubscribe(); clearTimeout(timer); };
  }, []);
  return target;
}
