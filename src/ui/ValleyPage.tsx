/** #/valley: the 3D valley with the animals you have earned. The 3D code is loaded only when this page opens. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { applyUpdate, updatePending } from '../update';
import { SECTIONS_PER_NOTE } from '../valley/extras';
import { noticesFor } from '../valley/notices';
import { ANIMALS, loadValley, XP_STEP, type ValleyState } from '../valley/state';
import { isNightAt } from '../valley/sun';
import type { Valley } from '../valley/scene';
import { useLive } from './common';
import { EmptyState, PageTitle } from './EmptyState';
import { Icon } from './Icon';
import { MotionSwitch, valleyMotion } from './motion';
import { stillOf, ValleyPick } from './ValleyPick';

const PLACES = ['Forest', 'River bend', 'Plain', 'Coast'], EMPTY = 'No animals yet. Finish a lecture and its animal moves in.';
type Panel = { kind: 'list' } | { kind: 'animal' | 'place'; id: string } | undefined;
const countIn = (v: ValleyState) => (id: string) => v.owned.find((o) => o.animal.id === id)?.count ?? 0;
const seasonOf = (v: ValleyState) => { const on = v.season.active.map((e) => e.effect); return [on.includes('glow'), on.includes('spawn') || on.includes('bursts')] as const; };
const keyOf = (v: ValleyState) => v.owned.map((o) => `${o.animal.id}:${o.count}`).join();

let can3d: boolean | undefined;
/** Asked once: every try takes one of the few graphics contexts a browser allows. */
function has3d(): boolean {
  if (can3d === undefined) {
    const gl = document.createElement('canvas').getContext('webgl2');
    can3d = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return can3d;
}

export function ValleyPage() {
  const state = useLive(() => loadValley());
  if (!has3d()) return state ? <Pictures state={state} /> : null;
  return <World state={state} />;
}

function World({ state }: { state?: ValleyState }) {
  const host = useRef<HTMLDivElement>(null), shown = useRef(''), next = useRef<string | undefined>(undefined);
  const [scene, setScene] = useState<Valley & { homesFor: typeof import('../valley/scene').homesFor }>();
  const [error, setError] = useState<'' | 'import' | 'open'>(''), [attempt, setAttempt] = useState(0);
  const [panel, setPanel] = useState<Panel>(), [night, setNight] = useState(() => isNightAt(Date.now())), chosen = useRef(false);
  const ready = !!state;

  useEffect(() => {
    if (!state || !host.current) return;
    const box = host.current, closer = new AbortController(), { signal } = closer;
    const fail = (why: 'import' | 'open') => { if (signal.aborted) return; closer.abort(); setScene(undefined); setPanel(undefined); setError(why); };
    setError('');
    void (async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // let "Opening" show first
      if (signal.aborted) return;
      let code: typeof import('../valley/scene');
      try { code = await import('../valley/scene'); } catch (e) { console.warn(e); return fail('import'); }
      if (signal.aborted) return;
      shown.current = keyOf(state);
      const [aurora, meteors] = seasonOf(state);
      try {
        const v = await code.openValley(box, code.homesFor(countIn(state)), {
          signal, night, weather: state.weather.level, aurora, meteors, still: !valleyMotion(), onLost: () => fail('open'),
          onTarget: (t) => setPanel((p) => (t ? { kind: 'animal', id: t.kind } : p?.kind === 'animal' ? undefined : p)),
        });
        setScene(Object.assign(v, { homesFor: code.homesFor }));
      } catch (e) { if (!signal.aborted) console.warn(e); fail('open'); }
    })();
    return () => { closer.abort(); setScene(undefined); };
  }, [ready, attempt]);

  // day and moonlight follow the clock in London until you choose one yourself
  useEffect(() => {
    if (!scene) return;
    const follow = () => { const n = isNightAt(Date.now()); if (!chosen.current) { scene.sky.go(n ? 1 : 0); setNight(n); } };
    follow();
    const t = setInterval(follow, 60_000);
    return () => clearInterval(t);
  }, [scene]);
  useEffect(() => { if (scene && state) { scene.sky.forecast(state.weather.level); scene.sky.season(...seasonOf(state)); } }, [scene, state]);

  // new arrivals while it is open; one just chosen is visited
  useEffect(() => {
    if (!scene || !state || keyOf(state) === shown.current) return;
    shown.current = keyOf(state);
    const go = next.current;
    next.current = undefined;
    scene.show(scene.homesFor(countIn(state))).then(() => { if (go) scene.visit(go); }, console.warn);
  }, [scene, state]);

  const place = (id: string) => { scene?.place(id); setPanel({ kind: 'place', id }); };
  const picked = (id: string) => { if (id.startsWith('landmark:')) place(id.slice('landmark:'.length)); else next.current = id; };
  const close = () => { scene?.gaze.look(); setPanel(undefined); };
  const light = (n: boolean) => { chosen.current = true; scene?.sky.go(n ? 1 : 0); setNight(n); };
  const notice = state && noticesFor(state)[0];
  return (
    <div class="valley-page">
      <div class="valley-host" ref={host} />
      {scene && state && <>
        <section class="valley-card valley-top">
          <h1>Your valley</h1>
          <p>{state.creatures ? `${state.creatures} ${state.creatures === 1 ? 'animal' : 'animals'}` : EMPTY}</p>
          {state.toNext && <p class="small">{state.toNext} XP to the next one</p>}
          {notice && <p class="small">{notice.short}</p>}
          {scene.missing.length > 0 && <p class="small">Some animals couldn't load. They come back when you're online.</p>}
          <button class="btn sm" aria-expanded={panel?.kind === 'list'} onClick={() => { scene.gaze.look(); setPanel(panel?.kind === 'list' ? undefined : { kind: 'list' }); }}>Who lives here</button>
          <ValleyPick state={state} onPicked={picked} />
        </section>
        <div class="valley-card valley-controls" role="group" aria-label="Where to look">
          {PLACES.map((p, i) => <button key={p} class="btn sm" onClick={() => { scene.gaze.go(i); setPanel(undefined); }}>{p}</button>)}
          <span class="valley-sep" />
          <button class="btn sm" aria-pressed={!night} onClick={() => light(false)}>Day</button>
          <button class="btn sm" aria-pressed={night} onClick={() => light(true)}>Moonlight</button>
          <MotionSwitch onChange={(on) => scene.rest(!on)} />
        </div>
        {panel && <aside class="valley-card valley-panel" aria-live={panel.kind === 'list' ? undefined : 'polite'}>
          <button class="valley-close" aria-label={panel.kind === 'list' ? 'Close the list' : 'Back to the valley'} onClick={close}><Icon name="close" /></button>
          {panel.kind === 'list' ? <Who state={state} visit={(id) => { setPanel(undefined); scene.visit(id); }} place={place} /> : <Facts state={state} panel={panel} />}
        </aside>}
      </>}
      <div class={'valley-cover' + (scene ? ' gone' : '')} aria-hidden={!!scene} role="status">
        {error ? (
          <div>
            <h1>The valley couldn't open</h1>
            <p>{!navigator.onLine ? 'You\'re offline. Once it has opened online, the valley opens offline too.' : error === 'import' ? 'The app has probably been updated. Reload it to get the new version.' : 'Your animals are safe.'}</p>
            {error === 'import' && navigator.onLine
              ? <button class="btn primary" onClick={() => (updatePending() ? applyUpdate() : location.reload())}>Reload</button>
              : <button class="btn primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button>}
          </div>
        ) : <div><h1>Opening your valley</h1><p>This takes a few seconds.</p><i /></div>}
      </div>
    </div>
  );
}

function Facts({ state, panel }: { state: ValleyState; panel: { kind: string; id: string } }) {
  if (panel.kind === 'place') {
    const l = state.places.find((p) => p.place.id === panel.id);
    return l ? <><h2>{l.place.name}</h2><p>{l.place.fact}</p><p class="muted small">How it came: {l.how}</p></> : null;
  }
  const o = state.owned.find((x) => x.animal.id === panel.id);
  return o ? <><h2>{o.animal.name}</h2><AnimalFacts o={o} drawn /></> : null;
}

function AnimalFacts({ o, drawn }: { o: ValleyState['owned'][number]; drawn?: boolean }) {
  const a = o.animal;
  return <>
    <p class="muted">{a.group}</p>
    <p>{a.fact}</p>
    {a.herd && <p>{a.herd}</p>}
    <dl><dt>Lived</dt><dd>{a.era}</dd><dt>Found</dt><dd>{a.found}</dd><dt>In your valley</dt><dd>{o.count}{drawn && o.count > a.room ? ` (${a.room} shown)` : ''}</dd></dl>
    <p class="muted small">How it came: {o.how.join(', ')}</p>
  </>;
}

function Who({ state, visit, place }: { state: ValleyState; visit: (id: string) => void; place: (id: string) => void }) {
  return (
    <>
      <h2>Who lives here</h2>
      {state.owned.map((o) => (
        <button key={o.animal.id} class="valley-row" onClick={() => visit(o.animal.id)}>
          <img src={stillOf(o.animal.id)} alt="" /><span>{o.animal.name}</span>{o.count > 1 && <small>{o.count}</small>}
        </button>
      ))}
      <p class="muted small">{state.owned.length} of {ANIMALS.length} kinds of animal found</p>
      {state.places.length > 0 && <h2>Landmarks</h2>}
      {state.places.map((p) => <button key={p.place.id} class="valley-row" onClick={() => place(p.place.id)}><span>{p.place.name}</span></button>)}
      <More state={state} />
    </>
  );
}

/** What is going on today, your field notes, and how animals come. */
function More({ state }: { state: ValleyState }) {
  const today = noticesFor(state);
  return <>
    {today.length > 0 && <><h2>Today</h2>{today.map((n) => <p key={n.text}>{n.text}</p>)}</>}
    <h2>Field notes</h2>
    {!state.notes.length && <p class="muted small">Every {SECTIONS_PER_NOTE} lesson sections you finish leave a note here.</p>}
    {state.notes.length > 0 && <ol class="valley-notes" reversed>{[...state.notes].reverse().map((n) => <li key={n.n}>{n.memory}</li>)}</ol>}
    <details class="small"><summary>How animals arrive</summary><ul>
      <li>Every lecture you finish brings one. Every third one is rarer.</li>
      <li>Every level-up lets you choose one of three.</li>
      <li>Every {XP_STEP} XP brings one: a new kind, then another for one of your herds, until the valley is full.</li>
      <li>Beating a lecture boss brings a rarer one.</li>
      <li>Streaks of 3, 7, 14, 21, 30, 60 and 100 days, and 3, 7, 14 and 21 days in a row on target, bring one each.</li>
      <li>So do answers at night (20, 60, 120, 200 and 300 of them) and seasonal events.</li>
      <li>Landmarks come from a 10-day streak, a week on target, your first boss, a finished module and some level-ups.</li>
      <li>Everything except finished lectures counts from the day the valley opened. Animals never leave.</li>
    </ul></details>
  </>;
}

/** The same animals without 3D. */
function Pictures({ state }: { state: ValleyState }) {
  return (
    <div class="wrap valley-plain">
      <PageTitle title="Your valley" sub="This browser can't show 3D, so here are your animals as pictures." />
      <ValleyPick state={state} />
      {!state.creatures && !state.places.length && <EmptyState icon="valley" text={EMPTY} />}
      {state.owned.map((o) => <article key={o.animal.id}><img src={stillOf(o.animal.id)} alt="" /><div><h2>{o.animal.name}</h2><AnimalFacts o={o} /></div></article>)}
      {state.places.map((p) => <article key={p.place.id}><div><h2>{p.place.name}</h2><p>{p.place.fact}</p><p class="muted small">How it came: {p.how}</p></div></article>)}
      <section class="valley-more"><More state={state} /></section>
    </div>
  );
}
