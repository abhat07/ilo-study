/** #/valley: the 3D valley with the animals you have earned. The 3D code is loaded only when this page opens. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { isNightAt } from '../reef/sun';
import { ANIMALS, loadValley, type ValleyState } from '../valley/state';
import type { Valley } from '../valley/scene';
import { useLive } from './common';
import { EmptyState, PageTitle } from './EmptyState';
import { Icon } from './Icon';
import { reefMotion } from './motion';
import { stillOf, ValleyPick } from './ValleyPick';

const PLACES = ['Forest', 'River bend', 'Plain', 'Coast'], EMPTY = 'No animals yet. Finish a lecture and its animal moves in.';
type Panel = { kind: 'list' } | { kind: 'animal' | 'place'; id: string } | undefined;
const countIn = (v: ValleyState) => (id: string) => v.owned.find((o) => o.animal.id === id)?.count ?? 0;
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
  const [panel, setPanel] = useState<Panel>(), [night, setNight] = useState(() => isNightAt(Date.now()));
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
      try {
        const v = await code.openValley(box, code.homesFor(countIn(state)), {
          signal, night, still: !reefMotion(), onLost: () => fail('open'),
          onTarget: (t) => setPanel((p) => (t ? { kind: 'animal', id: t.kind } : p?.kind === 'animal' ? undefined : p)),
        });
        setScene(Object.assign(v, { homesFor: code.homesFor }));
      } catch (e) { if (!signal.aborted) console.warn(e); fail('open'); }
    })();
    return () => { closer.abort(); setScene(undefined); };
  }, [ready, attempt]);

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
  const light = (n: boolean) => { scene?.sky.go(n ? 1 : 0); setNight(n); };
  return (
    <div class="valley-page">
      <div class="valley-host" ref={host} />
      {scene && state && <>
        <section class="valley-card valley-top">
          <h1>Your valley</h1>
          <p>{state.creatures ? `${state.creatures} ${state.creatures === 1 ? 'animal' : 'animals'}` : EMPTY}</p>
          {(state.creatures > 0 || state.places.length > 0) && <button class="btn sm" aria-expanded={panel?.kind === 'list'} onClick={() => { scene.gaze.look(); setPanel(panel?.kind === 'list' ? undefined : { kind: 'list' }); }}>Who lives here</button>}
          <ValleyPick state={state} onPicked={picked} />
        </section>
        <div class="valley-card valley-controls" role="group" aria-label="Where to look">
          {PLACES.map((p, i) => <button key={p} class="btn sm" onClick={() => { scene.gaze.go(i); setPanel(undefined); }}>{p}</button>)}
          <span class="valley-sep" />
          <button class="btn sm" aria-pressed={!night} onClick={() => light(false)}>Day</button>
          <button class="btn sm" aria-pressed={night} onClick={() => light(true)}>Moonlight</button>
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
            <p>{error === 'import' ? 'The app may have been updated. If trying again doesn\'t help, reload the page.' : 'Your animals are safe.'}</p>
            <button class="btn primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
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
    </>
  );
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
    </div>
  );
}
