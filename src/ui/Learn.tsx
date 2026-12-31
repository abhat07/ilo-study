/**
 * A lecture's lesson path, taught in small steps. For each ILO section:
 *   read one point (with the diagram highlighting it and its slide) → answer a question on it → answer a
 *   link-back question tying it to the step before → arrow on to the next point …
 * then end-of-section link questions and anything under 50% (once more). Spaced reviews from
 * earlier sections and the previous lecture are mixed in. The ring only reaches 100% when everything is
 * right, then the lecture moves to spaced recap.
 */
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { byModule, db } from '../db';
import type { Ilo, Item, LearnSection, Lecture } from '../types';
import { endSession, startSession, type SessionCtx } from '../engine/session';
import { buildLectures, sectionsOf } from '../learn/lectures';
import { ensureSections, handedOver, isGeneratingLecture, isTranscript } from '../learn/sections';
import { TranscriptButton } from './Transcript';
import { HelpChat } from './HelpChat';
import { fastPass, moduleAims } from '../plan/store';
import { CORRECT, fmtMin, latestScores, lessonSections, markRead, lectureMinutes, lectureState, liveItems, nextLessonStep, paceFrom, readToOf, shownSteps, sectionState } from '../learn/progress';
import { renderStoredPdfPage } from '../ingest/extract';
import { fmtTime, locatorLabel } from '../ingest/text';
import { ensureBlob, syncNow } from '../sync/sync';
import { achievements, loadGame, type GameState } from '../engine/game';
import { Bar, Spinner, TopBar, go, useLive } from './common';
import { QuestionCard } from './QuestionCard';
import { ANKI_STATUS_EVENT, REVIEWS_IN_ANKI, ankiPollState, ankiStatus, finishLectureToAnki, openHelper } from '../anki';
import { Ring, Visual } from './Visual';
import { useSlidePics } from './SlidePics';
import { confetti, ModContext, ModTag, toast } from './fun';
import { settings } from '../settings';
import { estimateLecture } from '../learn/writeAhead';
import { ComputerLine } from './Computer';
import { WrappedCards } from './Wrapped';
import { EssayButton } from './Essay';
import { Icon } from './Icon';
import { Nudge, startMilestones } from './Milestone';
import { nudgeFor, type Milestone } from '../valley/milestone';
import { loadValley } from '../valley/state';
import { VALLEY_SHOWN } from '../valley/shown';
import { guessFor, predictionFor, saveGuess, type Prediction } from '../learn/predict';
import { simpleFor, simpleStep, splitTerms } from '../learn/simple';
import { builtTo, stepDrawings } from '../learn/buildUp';
import { clauses } from '../scenes/spec';
import { sceneFor } from '../scenes/store';
import { StepScene } from './StepScene';
import { ModelDiagram } from './QuestionCard';

type Mode = 'loading' | 'step' | 'quiz' | 'sectionDone' | 'done' | 'reread' | 'waiting' | 'computer' | 'predict' | 'error';

async function loadAll(moduleId: string, lectureId: string) {
  const d = await db();
  let lecture = await d.get('lectures', lectureId);
  if (!lecture) {
    await buildLectures(moduleId);
    lecture = await d.get('lectures', lectureId);
  }
  const [stored, items, attempts, ilos, lectures, prediction, guess, fast] = await Promise.all([
    byModule('sections', moduleId), byModule('items', moduleId), byModule('attempts', moduleId), byModule('ilos', moduleId), byModule('lectures', moduleId),
    predictionFor(lectureId), guessFor(lectureId), fastPass(),
  ]);
  const itemMap = new Map(items.map((i) => [i.id, i]));
  const sections = lessonSections(stored, itemMap, fast);
  return {
    lecture,
    lectures: lectures.sort((a, b) => a.number - b.number),
    sections: lecture ? sectionsOf(lecture, sections) : [],
    allSections: sections,
    items: itemMap,
    latest: latestScores(attempts),
    ilos: new Map(ilos.map((i) => [i.id, i])),
    pace: paceFrom(attempts, itemMap),
    attempts,
    prediction,
    guess,
    fast,
    handedOver: lecture ? await handedOver(lecture) : false,
  };
}
type Data = Awaited<ReturnType<typeof loadAll>>;

const labelOf = (s: LearnSection, k: number) => s.points[k]?.label || `Step ${k + 1}`;

function stepFor(fresh: Data, sec: LearnSection, asked: string[]) {
  const prevLecture = fresh.lectures.filter((l) => l.number > 0 && l.number < (fresh.lecture?.number ?? 0)).pop();
  const reviewPool = [
    ...fresh.sections.filter((x) => x.order < sec.order),
    ...(prevLecture ? sectionsOf(prevLecture, fresh.allSections) : []),
  ].flatMap((x) => liveItems(x, fresh.items)).filter((i) => i.seenCount > 0);
  return nextLessonStep({ section: sec, items: fresh.items, latest: fresh.latest, askedThisSitting: asked, reviewPool });
}

export function Learn({ moduleId, lectureId }: { moduleId: string; lectureId: string }) {
  const [loadErr, setLoadErr] = useState('');
  const [nudge, setNudge] = useState<Milestone>();
  const nudgeAsked = useRef(false);
  const stopping = useRef(false);
  const data = useLive(() => loadAll(moduleId, lectureId).catch((e) => { console.error(e); setLoadErr(e instanceof Error ? e.message : String(e)); return undefined; }), [lectureId]);
  const [mode, setMode] = useState<Mode>('loading');
  const [error, setError] = useState('');
  const ensure = (l: Lecture) => void ensureSections(l).then((r) => r.error && setError(r.error));
  const [item, setItem] = useState<{ it: Item; review: boolean } | null>(null);
  const [step, setStep] = useState<{ secId: string; index: number } | null>(null);
  const [nextLabel, setNextLabel] = useState<string | undefined>(undefined);
  const [reread, setReread] = useState<LearnSection | null>(null);
  const [doneSection, setDoneSection] = useState<LearnSection | null>(null);
  /** going back over steps already read: position in the trail of read steps (null = not looking back) */
  const [peekAt, setPeekAt] = useState<number | null>(null);
  const [looked, setLooked] = useState(false);
  const asked = useRef<string[]>([]);
  const ctxRef = useRef<SessionCtx | null>(null);
  const gameRef = useRef<GameState | null>(null);
  const started = useRef(false);
  const busy = useRef(false);
  /** the section you were working on, so finishing it shows its completion screen */
  const activeSec = useRef<string | null>(null);

  // write the lesson (first section awaited, rest in background)
  useEffect(() => {
    if (!data?.lecture || started.current) return;
    started.current = true;
    // with "Let my computer write lessons" on, missing lessons wait for the computer instead of the API
    if (!settings.waitForComputer()) ensure(data.lecture);
    void loadGame().then((g) => { gameRef.current = g; if (VALLEY_SHOWN) void startMilestones(); });
  }, [data?.lecture?.id]);

  // end the study session when leaving
  useEffect(() => () => {
    const ctx = ctxRef.current;
    if (ctx && ctx.record.attemptIds.length) {
      void endSession(ctx).then(() => syncNow('lesson'));
    }
    document.body.dataset.stage = 'home';
  }, []);

  const st = data?.lecture ? lectureState(data.lecture, data.sections, data.items, data.latest) : null;
  const current = data?.sections.find((s) => s.id === st?.currentSectionId) ?? null;

  // decide what to show when nothing is in progress
  useEffect(() => {
    if (!data || !st || mode === 'step' || mode === 'quiz' || mode === 'sectionDone' || mode === 'reread') return;
    // a lecture you haven't started, with "predict before you learn" questions you haven't answered or skipped
    const lecIds = new Set(data.sections.flatMap((s) => s.itemIds));
    const started = data.sections.some((s) => s.seenAt || s.readTo) || data.attempts.some((a) => lecIds.has(a.itemId));
    if (!started && data.prediction?.questions.length && !data.guess) return setMode('predict');
    if (current) {
      void askNext();
      return;
    }
    if (st.done) return setMode('done');
    if (data.sections.length < (data.lecture?.iloIds.length ?? 0))
      return setMode(error ? 'error' : isGeneratingLecture(lectureId) ? 'waiting' : settings.waitForComputer() || data.handedOver ? 'computer' : data.sections.length === 0 ? 'waiting' : 'error');
    setMode('done');
  }, [data, current?.id, st?.done, error]);

  useEffect(() => {
    document.body.dataset.stage = mode === 'done' ? 'reward' : 'retrieve';
  }, [mode]);

  async function ensureCtx(): Promise<SessionCtx> {
    if (!ctxRef.current) ctxRef.current = await startSession(moduleId);
    return ctxRef.current;
  }

  async function askNext(finishClick = false) {
    if (busy.current) return;
    busy.current = true;
    try {
      const fresh = await loadAll(moduleId, lectureId);
      const s = fresh.lecture ? lectureState(fresh.lecture, fresh.sections, fresh.items, fresh.latest) : null;
      // the section you were working on is now complete: celebrate it before moving on
      if (activeSec.current && activeSec.current !== s?.currentSectionId) {
        const finished = fresh.sections.find((x) => x.id === activeSec.current) ?? null;
        activeSec.current = null;
        setItem(null);
        setStep(null);
        setDoneSection(finished);
        setMode(finished ? 'sectionDone' : 'loading');
        if (finished) confetti(window.innerWidth / 2, 160, 60);
        return;
      }
      const sec = fresh.sections.find((x) => x.id === s?.currentSectionId);
      if (!sec) {
        setItem(null);
        setStep(null);
        if (REVIEWS_IN_ANKI && s?.done && finishClick) finishLectureToAnki(lectureId);
        setMode(s?.done ? 'done' : 'waiting');
        return;
      }
      const next = stepFor(fresh, sec, asked.current);
      if (!next) {
        setItem(null);
        setStep(null);
        setDoneSection(sec);
        setMode('sectionDone');
        confetti(window.innerWidth / 2, 160, 60);
        return;
      }
      activeSec.current = sec.id;
      if (next.kind === 'read') {
        setItem(null);
        setStep({ secId: sec.id, index: next.index });
        setPeekAt(null);
        setMode('step');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      await ensureCtx();
      asked.current.push(next.item.id);
      setStep(null);
      setNextLabel(undefined);
      setLooked(false);
      setPeekAt(null);
      setItem({ it: next.item, review: next.review });
      setMode('quiz');
    } catch (e) {
      console.error(e);
      setError(`Couldn't load the next step: ${e instanceof Error ? e.message : String(e)}`);
      setMode('error');
    } finally {
      busy.current = false;
    }
  }

  /** "Got it": mark this step read and go to its question(s). */
  async function readStep(sec: LearnSection, k: number) {
    await markRead(sec.id, k);
    setStep(null);
    setMode('loading');
    await askNext();
  }

  async function onAnswered(_a: unknown, m: { score: number }) {
    // label the "next" button with where it goes: the next step's name, or a retry
    const fresh = await loadAll(moduleId, lectureId);
    const sec = fresh.sections.find((x) => x.id === activeSec.current);
    const nx = sec ? stepFor(fresh, sec, asked.current) : null;
    setNextLabel(
      !sec || !nx ? 'Finish this section →'
        : nx.kind === 'read' ? `Next: ${labelOf(sec, nx.index)} →`
        : nx.item.kind === 'link' && (nx.item.pointIndex ?? -1) >= 0 ? 'Link it back →'
        : undefined,
    );
    const before = gameRef.current;
    const after = await loadGame();
    gameRef.current = after;
    if (before) achievements(before, after).forEach((msg, i) => setTimeout(() => toast(msg), i * 700));
  }

  if (!data && loadErr) {
    return (
      <div class="has-doodles">
        <TopBar title="Lesson" back={`/m/${moduleId}`} study />
        <div class="wrap"><div class="card">
          <div class="err">Couldn't load this lesson: {loadErr}</div>
          <div class="row" style={{ marginTop: '10px' }}>
            <button class="btn" onClick={() => go(`/m/${moduleId}`)}>Back to the module</button>
            <button class="btn ghost" onClick={() => go('/')}>Home</button>
          </div>
        </div></div>
      </div>
    );
  }
  if (!data) return <TopBar title="Lesson" back={`/m/${moduleId}`} study />;
  if (!data.lecture) {
    return (
      <div class="has-doodles">
        <TopBar title="Lesson" back={`/m/${moduleId}`} study />
        <div class="wrap"><div class="card">This lecture no longer exists. <a href={`#/m/${moduleId}`}>Back to the module</a></div></div>
      </div>
    );
  }
  const lecture = data.lecture;
  const title = `${lecture.number ? `L${lecture.number} · ` : ''}${lecture.title}`;
  const stepSec = step ? data.sections.find((s) => s.id === step.secId) ?? null : null;
  // every step already read in this lecture, in order: what "◀ Back" walks through
  const trail = data.sections.flatMap((s) => shownSteps(s).filter(({ k }) => k < readToOf(s)).map(({ k }) => ({ sec: s, k })));
  const at = (secId: string, k: number) => trail.findIndex((t) => t.sec.id === secId && t.k === k);
  /** from a step: the read step just before it. From a question: the step it is about (or the last one read). */
  const back = (): void => {
    let i = trail.length - 1;
    if (mode === 'step' && step) {
      const order = data.sections.findIndex((s) => s.id === step.secId);
      i = trail.map((t, j) => ({ t, j })).filter(({ t }) => data.sections.indexOf(t.sec) < order || (t.sec.id === step.secId && t.k < step.index)).pop()?.j ?? -1;
    } else if (item?.it.sectionId && (item.it.pointIndex ?? -1) >= 0) {
      const j = at(item.it.sectionId, item.it.pointIndex!);
      if (j >= 0) i = j;
    }
    if (i < 0) return;
    if (mode === 'quiz') setLooked(true);
    setPeekAt(i);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const canBack = trail.length > 0 && (mode !== 'step' || !step || trail.some((t) => data.sections.indexOf(t.sec) < data.sections.findIndex((s) => s.id === step.secId) || (t.sec.id === step.secId && t.k < step.index)));
  const peek = peekAt !== null ? trail[peekAt] : undefined;

  const endLesson = async () => {
    if (stopping.current || nudge) return;
    stopping.current = true;
    if (VALLEY_SHOWN && !nudgeAsked.current && (mode === 'step' || mode === 'quiz')) {
      try {
        const fresh = await loadAll(moduleId, lectureId);
        const left = fresh.sections.flatMap((s) => liveItems(s, fresh.items)).filter((i) => !fresh.latest.has(i.id)).length; // retries aren't counted, so it never promises too many
        const m = nudgeFor(await loadValley(), { asked: false, answered: ctxRef.current?.record.attemptIds.length ?? 0, left });
        if (m) { nudgeAsked.current = true; stopping.current = false; setNudge(m); return; }
      } catch { /* ending the lesson still works if the valley cannot load */ }
    }
    go(`/m/${moduleId}`);
  };

  return (
    <div class="has-doodles learn-page">
      <TopBar title={title} back={`/m/${moduleId}`} study />
      <details class="lesson-map-disclosure"><summary>Lesson map</summary><LessonRail data={data} lecture={lecture} st={st!} currentId={current?.id} onOpen={(s) => { setReread(s); setMode('reread'); }} /></details>
      <div class="wrap">
        <LessonHeader lecture={lecture} st={st!} current={current} data={data} onEnd={() => void endLesson()} />
        {nudge && <Nudge m={nudge} onStay={() => { setNudge(undefined); }} onEnd={() => { setNudge(undefined); go(`/m/${moduleId}`); }} />}

        {mode === 'loading' && <div class="center muted"><Spinner /></div>}
        {mode === 'waiting' && (
          <div class="card center">
            <Spinner />
            <p>{data.sections.length ? 'Writing the next section from your slides…' : 'Writing your lesson from the slides…'}</p>
            <p class="muted small">Each section teaches one ILO in small steps, with a question on every step.</p>
          </div>
        )}
        {mode === 'predict' && data.prediction && <PredictCard lectureId={lectureId} questions={data.prediction.questions} />}
        {mode === 'computer' && <ComputerWait lecture={lecture} more={data.sections.length > 0} handedOver={data.handedOver} onWrite={() => { setError(''); setMode('waiting'); ensure(lecture); }} onBack={() => go(`/m/${moduleId}`)} />}
        {mode === 'error' && (
          <div class="card">
            <div class="err">{error || 'The lesson could not be written.'}</div>
            <div class="row" style={{ marginTop: '10px' }}>
              <button class="btn" onClick={() => { setError(''); started.current = false; ensure(lecture); setMode('waiting'); }}>Try again</button>
              <button class="btn ghost" onClick={() => go(`/m/${moduleId}`)}>Back</button>
            </div>
          </div>
        )}

        {peek && (mode === 'step' || mode === 'quiz') && (
          <div class="lesson-peek">
            <StepCard
              key={`peek-${peek.sec.id}-${peek.k}`}
              section={peek.sec}
              index={peek.k}
              items={data.items}
              ilo={data.ilos.get(peek.sec.iloId)}
              questions={0}
              review={{
                back: peekAt! > 0 ? () => setPeekAt(peekAt! - 1) : undefined,
                forward: peekAt! + 1 < trail.length ? () => setPeekAt(peekAt! + 1) : undefined,
                close: () => setPeekAt(null),
                to: mode === 'quiz' ? 'Return to the question' : 'Return to where you were',
              }}
              onNext={() => (peekAt! + 1 < trail.length ? setPeekAt(peekAt! + 1) : setPeekAt(null))}
            />
          </div>
        )}

        {mode === 'step' && stepSec && step && !peek && (
          <StepCard
            // a sync can reword an unread step while it is open: start it again, as its parts and scene have changed
            key={`${stepSec.id}-${step.index}-${stepSec.points[step.index]?.text}`}
            section={stepSec}
            index={step.index}
            items={data.items}
            ilo={data.ilos.get(stepSec.iloId)}
            questions={liveItems(stepSec, data.items).filter((i) => i.pointIndex === step.index).length}
            onNext={() => readStep(stepSec, step.index)}
            onBack={canBack ? back : undefined}
          />
        )}

        {mode === 'reread' && reread && (
          <ExplainCard section={reread} ilo={data.ilos.get(reread.iloId)} onDone={() => { setReread(null); setMode('loading'); void askNext(); }} />
        )}

        {mode === 'quiz' && item && ctxRef.current && canBack && !peek && (
          <button class="btn sm ghost back-steps" onClick={back} title="Look back at the steps you've read. Before you answer, this counts like a hint."><Icon name="chevron-left" size={14} /> Back to the steps</button>
        )}
        {mode === 'quiz' && item && ctxRef.current && (
          <div hidden={!!peek}>
          <QuestionCard
            key={`${item.it.id}-${asked.current.length}`}
            ctx={ctxRef.current}
            item={item.it}
            ilos={data.ilos}
            tags={[
              ...(item.review ? [{ icon: 'repeat' as const, text: 'spaced review', cls: 'warn' }] : []),
              ...(item.it.kind === 'link' ? [{ icon: 'link' as const, text: (item.it.pointIndex ?? -1) >= 0 ? 'links back' : 'links topics', cls: 'ok' }] : []),
              ...(!item.review && current && (item.it.pointIndex ?? -1) >= 0 && item.it.kind !== 'link' ? [{ icon: 'pin' as const, text: labelOf(current, item.it.pointIndex!), cls: '' }] : []),
              ...(!item.review && (data.latest.get(item.it.id)?.score ?? 1) < CORRECT ? [{ text: '↻ try again', cls: 'warn' }] : []),
            ]}
            onAnswered={onAnswered}
            onNext={() => void askNext()}
            onXp={() => {}}
            milestone
            nextLabel={nextLabel}
            looked={looked}
          />
          </div>
        )}
        {mode === 'quiz' && !item && <div class="center muted"><Spinner /></div>}

        {mode === 'sectionDone' && doneSection && (
          <div class="card center section-done">
            <h2>{doneSection.title}: complete</h2>
            <p class="muted small">{REVIEWS_IN_ANKI ? 'Every step read and every question answered.' : data.fast ? 'Every step read and every quick question answered. Its written questions come back in review.' : 'Every step read and every question answered. It comes back in review, with more written questions.'}</p>
            <button class="btn primary big" onClick={() => { setDoneSection(null); setMode('loading'); void askNext(true); }}>Continue →</button>
          </div>
        )}

        {mode === 'done' && <LectureDone lecture={lecture} data={data} moduleId={moduleId} />}
      </div>
    </div>
  );
}

function LessonHeader({ lecture, st, current, data, onEnd }: { lecture: Lecture; st: ReturnType<typeof lectureState>; current: LearnSection | null; data: Data; onEnd: () => void }) {
  const idx = current ? data.sections.findIndex((s) => s.id === current.id) + 1 : data.sections.length;
  const mins = lectureMinutes(lecture, data.sections, data.items, data.latest, data.pace, data.allSections);
  return (
    <div class="session-top small muted">
      <Bar value={st.frac} thin />
      <span>{st.done ? 'Complete' : `Section ${Math.max(1, idx)} of ${st.expected} · ≈ ${fmtMin(mins.left)} left`}</span>
      <button class="btn sm" onClick={onEnd}>End</button>
    </div>
  );
}

function LessonRail({ data, lecture, st, currentId, onOpen }: { data: Data; lecture: Lecture; st: ReturnType<typeof lectureState>; currentId?: string; onOpen: (s: LearnSection) => void }) {
  const pending = lecture.iloIds.filter((id) => !data.sections.some((s) => s.iloId === id));
  const mins = lectureMinutes(lecture, data.sections, data.items, data.latest, data.pace, data.allSections);
  return (
    <aside class="rail lesson-rail" aria-label="Lesson map">
      <div class="rail-card center">
        <Ring value={st.frac} size={96} stroke={9} />
        <div class="small muted" style={{ marginTop: '6px' }}>{st.done ? 'Complete' : `Lecture progress · ≈ ${fmtMin(mins.left)} left`}</div>
      </div>
      <div class="rail-card">
        <div class="rail-h">Lesson map</div>
        <a class="small" href={`#/m/${lecture.moduleId}/l/${lecture.id}/page`}>Lecture on one page</a>
        <ol class="flow-map">
          {data.sections.map((s) => {
            const ss = sectionState(s, data.items, data.latest);
            const read = ss.done || st.done; // a finished lecture's sections stay ticked
            const state = read ? 'done' : s.id === currentId ? 'now' : 'next';
            const readTo = readToOf(s);
            return (
              <li key={s.id} class={state}>
                <button class="fm-node" disabled={!read && !readTo} onClick={() => onOpen(s)} title="Re-read this section">
                  <span class="dot">{read ? '✓' : ''}</span>
                  <span class="fm-text">
                    <b>{s.title}</b>
                    <span>{ss.total ? `${ss.correct}/${ss.total}` : 'no slides matched'}</span>
                  </span>
                </button>
                {state === 'now' && s.points.length > 0 && (
                  <ol class="substeps">
                    {shownSteps(s).map(({ p, k }) => (
                      <li key={k} class={k < readTo ? 'read' : k === readTo ? 'now' : ''}>{p.label || `Step ${k + 1}`}</li>
                    ))}
                  </ol>
                )}
              </li>
            );
          })}
          {pending.map((id) => (
            <li key={id} class="next pending">
              <div class="fm-node"><span class="dot" /><span class="fm-text"><b>{data.ilos.get(id)?.text.slice(0, 48)}…</b><span>being written</span></span></div>
            </li>
          ))}
        </ol>
      </div>
      <div class="rail-card">
        <div class="rail-h">Sources</div>
        <div class="small muted">Lessons are built from the slides and the lecturer's words in the recording transcript.</div>
        <div style={{ marginTop: '6px' }}><TranscriptButton lecture={lecture} /></div>
      </div>
    </aside>
  );
}

/** One step of the lesson: a single idea, its place in the diagram, and its slide. */
function StepCard({ section, index, ilo, questions, onNext, onBack, review, items }: {
  section: LearnSection; index: number; ilo?: Ilo; questions: number; onNext: () => void; items: Map<string, Item>;
  /** "◀ Back" to the step read before this one */
  onBack?: () => void;
  /** looking back at a step already read: move between steps instead of answering */
  review?: { back?: () => void; forward?: () => void; close: () => void; to: string };
}) {
  const short = useContext(ModContext);
  const [tool, setTool] = useState<'simple' | 'source' | 'sofar' | 'overview' | null>(null);
  useEffect(() => setTool(null), [section.id, index]);
  // Enter moves on (after a short pause, so the Enter that answered the last question doesn't skip this step)
  const found = useLive(() => { const t = section.points[index]?.text; return t ? sceneFor(section, t) : Promise.resolve(null); }, [section.id, index]);
  const [noScene, setNoScene] = useState(false), [stageAt, setStage] = useState<number | null>(null);
  const scene = noScene ? null : found ?? null;
  const stage = scene ? stageAt ?? (review ? scene.stages.length - 1 : 0) : 0, more = !!scene && !review && stage < scene.stages.length - 1;
  const next = useRef(onNext);
  next.current = more ? () => setStage(stage + 1) : onNext;
  useEffect(() => {
    const shown = Date.now();
    const on = (e: KeyboardEvent) => {
      if (document.querySelector('.model-pop')) return;
      const el = e.target as HTMLElement | null;
      if (e.key !== 'Enter' || e.repeat || e.shiftKey || Date.now() - shown < 600) return;
      if (el?.closest('.help-panel') || el?.tagName === 'TEXTAREA' || el?.tagName === 'INPUT' || el?.tagName === 'BUTTON') return;
      e.preventDefault();
      next.current();
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [section.id, index, stage]);
  const steps = shownSteps(section);
  const n = steps.length;
  const pos = steps.findIndex((x) => x.k === index); // its place among the steps shown
  const p = section.points[index];
  const drawing = useMemo(() => stepDrawings(section, items.values()).get(index), [section.id, index]);
  const simpleRec = useLive(() => simpleFor(section), [section.id]);
  const simple = p ? simpleStep(simpleRec, p.text) : undefined;
  const [openTerm, setOpenTerm] = useState<string | null>(null);
  if (!p) {
    return (
      <div class="card paper explain step-card mod-edge">
        <ModTag short={short} />
        <h2 class="ex-title">{section.title}</h2>
        {ilo && <div class="ilo-line">ILO: {ilo.text}</div>}
        <p class="ex-intro">{section.intro}</p>
        <button class="btn big" style={{ marginTop: '12px' }} onClick={onNext}>Skip this outcome for now</button>
      </div>
    );
  }
  // a long step shows only the part before and the current one, so it stays on one screen; Back and the dots reach the rest
  const from = p.text.split(/\s+/).length > 45 ? Math.max(0, stage - 1) : 0;
  const label = p.label || `Step ${pos + 1}`;
  const toolButton = (id: NonNullable<typeof tool>, text: string) => (
    <button type="button" class="study-tool-button" aria-expanded={tool === id} onClick={() => setTool(tool === id ? null : id)}>{text}</button>
  );
  const withTerms = (text: string) => splitTerms(text, simple?.terms ?? []).map((part, i) => 'term' in part ? <button type="button" class="term-link" key={i} aria-expanded={openTerm === part.term} onClick={() => setOpenTerm(openTerm === part.term ? null : part.term)}>{part.term}</button> : <span key={i}>{part.text}</span>);
  const nextLabel = pos + 1 < n ? steps[pos + 1].p.label || `Step ${pos + 2}` : null;
  return (
    <div class="card paper explain step-card mod-edge">
      <div class="row small"><ModTag short={short} />{review && <span class="tag"><Icon name="chevron-left" size={12} /> Looking back</span>}{ilo && <span class="tag ok"><Icon name="target" size={12} /> {ilo.id}</span>}</div>
      <div class="lesson-step-body">
        <div class="lesson-step-copy">
      {pos === 0 && (
        <>
          <h2 class="ex-title">{section.title}</h2>
          {ilo && !stage && <div class="ilo-line">ILO: {ilo.text}</div>}
          {!stage && <AimsLine section={section} />}
          {!stage && section.intro && <p class="ex-intro">{section.intro}</p>}
        </>
      )}
      <div class="step-dots" aria-label={`Step ${pos + 1} of ${n}`}>
        {steps.map(({ k }) => <span key={k} class={k < index ? 'read' : k === index ? 'now' : ''} />)}
      </div>
      <div class="step-k">Step {pos + 1} of {n}</div>
      <h3 class="step-label">{label}{p.stressed && <span class="tag warn stressed" title="The lecturer stressed this in the recording"><Icon name="star" size={12} /> Lecturer stressed this</span>}</h3>
          {scene ? <div class="step-text">{scene.stages.map((g, i) => (i < from || (i > stage && !(review && !from))) ? null : <p key={i} class={i === stage ? 'now' : 'said'}>{withTerms(clauses(p.text).slice(i ? scene.stages[i - 1].to + 1 : 0, g.to + 1).join('').trim())}</p>)}</div>
            : <p class="step-text">{withTerms(p.text)}</p>}
          {openTerm && <div class="small term-meaning" role="status"><b>{openTerm}:</b> {simple?.terms.find((t) => t.term.toLowerCase() === openTerm.toLowerCase())?.meaning}</div>}
        </div>
        <div class="lesson-step-art">{found === undefined ? null : scene ? <StepScene key={p.text} scene={scene} text={p.text} stage={stage} onStage={setStage} onFail={() => setNoScene(true)} /> : drawing ? <ModelDiagram key={drawing.id} svg={drawing.diagram!.svg!} alt={drawing.diagram!.ask} /> : <Visual v={builtTo(section, index)} active={p.visualItem} />}</div>
      </div>
      <div class="lesson-step-tools">
        {simple?.line && toolButton('simple', 'Simpler')}
        {toolButton('source', 'Source')}
        <HelpChat step={{ chunkId: p.chunkId, label, text: p.text, quote: p.quote }} ilo={ilo} answered studentAnswer="" correctAnswer="" onUsedBeforeAnswer={() => {}} compact />
        {pos > 0 && toolButton('sofar', 'Steps so far')}
        {(scene || drawing) && section.visual.kind !== 'none' && section.visual.items.length >= 2 && toolButton('overview', 'Whole section')}
      </div>
      {tool === 'simple' && simple?.line && <div class="simple-line">{simple.line}</div>}
      {tool === 'source' && <div class="step-source"><SourceQuote chunkId={p.chunkId} quote={p.quote} />{p.merged?.sources.map((x, i) => <SourceQuote key={i} chunkId={x.chunkId} quote={x.quote} />)}<ChunkSlide chunkId={p.chunkId} /></div>}
      {tool === 'sofar' && <ol class="so-far">{steps.slice(0, pos).map(({ p: q, k }) => <li key={k}><b>{q.label || `Step ${k + 1}`}:</b> {q.text}</li>)}</ol>}
      {tool === 'overview' && <div class="lesson-step-art"><Visual v={builtTo(section, index)} active={p.visualItem} /></div>}
      {review ? (
        <div class="row step-nav">
          <button class="btn" disabled={!review.back} onClick={review.back}><Icon name="chevron-left" size={14} /> Back</button>
          {review.forward && <button class="btn" onClick={review.forward}>Forward <Icon name="chevron-right" size={14} /></button>}
          <button class="btn primary" onClick={review.close}>{review.to} →</button>
        </div>
      ) : (
        <div class="row step-nav">
          {(onBack || stage > 0) && <button class="btn" onClick={stage > 0 ? () => setStage(stage - 1) : onBack} aria-label={stage > 0 ? 'Back to the previous part' : 'Back to the previous step'}><Icon name="chevron-left" size={14} /> Back</button>}
          <button class="btn primary big" onClick={() => next.current()}>
            {more ? 'Show next →' : questions ? `Got it: question on ${label} →` : nextLabel ? `Next: ${nextLabel} →` : 'Finish this section →'}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Where a point comes from, and its verbatim quote: "📽 slide 12" for slides, "🎙 lecturer · 12:30" for
 * the recording transcript (quoted as the lecturer's words).
 */
function SourceQuote({ chunkId, quote }: { chunkId: string; quote: string }) {
  const src = useLive(async () => {
    const d = await db();
    const c = await d.get('chunks', chunkId);
    if (!c) return null;
    const f = await d.get('files', c.fileId);
    return { spoken: isTranscript(f, c), where: c.locator.kind === 'time' ? fmtTime(c.locator.start) : locatorLabel(c.locator), file: c.fileName.replace(/\.[^.]+$/, '') };
  }, [chunkId]);
  const spoken = !!src?.spoken;
  return (
    <div class={'source small' + (spoken ? ' spoken' : '')}>
      <div class="src-who" title={src?.file}>{spoken ? `In the lecture${src!.where.startsWith('section') ? '' : ` (${src!.where})`}` : src?.where ?? 'Source'}</div>
      “<mark>{quote}</mark>”
    </div>
  );
}

/** The slide (rendered PDF page or PowerPoint pictures) a single step comes from. */
function ChunkSlide({ chunkId }: { chunkId: string }) {
  const ref = useLive(async () => {
    const d = await db();
    const c = await d.get('chunks', chunkId);
    if (!c) return null;
    const f = await d.get('files', c.fileId);
    const pics = (await d.getAllFromIndex('images', 'byChunk', c.id)).some((i) => i.status === 'active');
    return { c, f, pics };
  }, [chunkId]);
  if (!ref) return null;
  const { c, f, pics } = ref;
  const pdf = f && f.kind === 'pdf' && c.locator.kind === 'page' ? { file: f, page: c.locator.page } : undefined;
  if (!pdf && !pics) return null; // text-only slides add nothing to the step itself
  return (
    <div class="one-slide">
      <div class="slide-row">
        <SlideThumb chunkId={pics ? c.id : undefined} chunkText={c.text} where={`${c.fileName.replace(/\.[^.]+$/, '')} · ${locatorLabel(c.locator)}`} pdf={pdf} />
      </div>
    </div>
  );
}

/** The whole section at once, for re-reading from the lesson map. */
function ExplainCard({ section, ilo, onDone }: { section: LearnSection; ilo?: Ilo; onDone: () => void }) {
  const short = useContext(ModContext);
  const [openQuote, setOpenQuote] = useState<number | null>(null);
  return (
    <div class="card paper explain mod-edge">
      <div class="row small"><ModTag short={short} /><span class="tag"><Icon name="book" size={12} /> Re-read</span>{ilo && <span class="tag ok"><Icon name="target" size={12} /> {ilo.id}</span>}</div>
      <h2 class="ex-title">{section.title}</h2>
      {ilo && <div class="ilo-line">ILO: {ilo.text}</div>}
      <AimsLine section={section} />
      {section.intro && <p class="ex-intro">{section.intro}</p>}
      {section.points.length > 0 && (
        <ol class="ex-points">
          {shownSteps(section).map(({ p, k: i }) => (
            <li key={i} style={{ '--i': i }}>
              <span>{p.label && <b>{p.label}: </b>}{p.text}{p.stressed && <span class="tag warn stressed"><Icon name="star" size={12} /> stressed</span>}</span>
              <button type="button" class="study-tool-button" aria-expanded={openQuote === i} onClick={() => setOpenQuote(openQuote === i ? null : i)}>Source</button>
              {openQuote === i && <SourceQuote chunkId={p.chunkId} quote={p.quote} />}
            </li>
          ))}
        </ol>
      )}
      <Visual v={section.visual} />
      <SlideStrip section={section} />
      <button class="btn primary big" style={{ marginTop: '12px' }} onClick={onDone}>← Back to the lesson</button>
    </div>
  );
}

/** The original slides behind this section: rendered PDF pages, or the passage text for PPTX and transcripts. */
function SlideStrip({ section }: { section: LearnSection }) {
  const refs = useLive(async () => {
    const d = await db();
    const chunks = (await Promise.all(section.chunkIds.map((id) => d.get('chunks', id)))).filter((c) => !!c);
    // slides with pictures first: they are what the explanation can't draw
    const withPics = await Promise.all(chunks.map(async (c) => (await d.getAllFromIndex('images', 'byChunk', c!.id)).some((i) => i.status === 'active')));
    const ranked = chunks.map((c, i) => ({ c: c!, pics: withPics[i] })).sort((a, b) => Number(b.pics) - Number(a.pics)).slice(0, 4);
    const files = await Promise.all(ranked.map((r) => d.get('files', r.c.fileId)));
    return ranked.map((r, i) => ({ c: r.c, f: files[i], pics: r.pics }));
  }, [section.id]);
  if (!refs?.length) return null;
  return (
    <details class="slides" open>
      <summary>From the slides and recording ({refs.length})</summary>
      <div class="slide-row">
        {refs.map(({ c, f, pics }) => (
          <SlideThumb
            key={c.id}
            chunkId={pics ? c.id : undefined}
            chunkText={c.text}
            where={`${c.fileName.replace(/\.[^.]+$/, '')} · ${locatorLabel(c.locator)}`}
            pdf={f && f.kind === 'pdf' && c.locator.kind === 'page' ? { file: f, page: c.locator.page } : undefined}
          />
        ))}
      </div>
    </details>
  );
}
function SlideThumb({ chunkId, chunkText, where, pdf }: { chunkId?: string; chunkText: string; where: string; pdf?: { file: import('../types').SourceFile; page: number } }) {
  const [img, setImg] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  const { pics } = useSlidePics(chunkId);
  useEffect(() => {
    if (!pdf) return;
    let alive = true;
    void (async () => {
      const blob = await ensureBlob(pdf.file).catch(() => null);
      if (!blob || !alive) return;
      const c = await renderStoredPdfPage(blob, pdf.page, 900);
      if (alive) setImg(c.toDataURL('image/jpeg', 0.85));
    })();
    return () => { alive = false; };
  }, [pdf?.file.id, pdf?.page]);
  const text = <div class="slide-text">{big ? chunkText : chunkText.slice(0, 260) + (chunkText.length > 260 ? '…' : '')}</div>;
  return (
    <figure class={'slide-thumb' + (big ? ' big' : '')} onClick={() => setBig(!big)}>
      {img ? (
        <img src={img} alt={where} />
      ) : pics.length ? (
        <>
          <div class={'pic-grid n' + Math.min(big ? pics.length : 1, 3)}>
            {(big ? pics : pics.slice(0, 1)).map((p) => <img key={p.id} src={p.url} width={p.w} height={p.h} alt={where} />)}
            {!big && pics.length > 1 && <span class="pic-count">+{pics.length - 1}</span>}
          </div>
          {big && text}
        </>
      ) : (
        text
      )}
      <figcaption>{where}</figcaption>
    </figure>
  );
}

function LectureDone({ lecture, data, moduleId }: { lecture: Lecture; data: Data; moduleId: string }) {
  const st = lectureState(lecture, data.sections, data.items, data.latest);
  const next = data.lectures.find((l) => l.number > lecture.number && l.iloIds.length);
  const total = data.sections.reduce((n, s) => n + liveItems(s, data.items).length, 0);
  const [anki, setAnki] = useState(() => ankiStatus());
  const [poll, setPoll] = useState(() => ankiPollState(lecture.id));
  useEffect(() => {
    const update = () => { setAnki(ankiStatus()); setPoll(ankiPollState(lecture.id)); };
    window.addEventListener(ANKI_STATUS_EVENT, update);
    return () => window.removeEventListener(ANKI_STATUS_EVENT, update);
  }, [lecture.id]);
  const upload = anki?.lectures[lecture.id];
  useEffect(() => { confetti(window.innerWidth / 2, 140, 24); }, []);
  return (
    <>
    <WrappedCards lecture={lecture} sections={data.sections} items={data.items} attempts={data.attempts} prediction={data.prediction} guess={data.guess} />
    <div class="card center">
      <h2>{lecture.title}: lecture complete</h2>
      <p class="small muted">{data.sections.length} sections · {total} questions answered.{!REVIEWS_IN_ANKI ? (data.fast ? ' The other written questions come back in review.' : ' More written questions come back in review.') : ''}</p>
      {REVIEWS_IN_ANKI && <p class="small muted">{poll.active ? poll.writing ? 'Writing cards…' : 'Adding cards to Anki…' : poll.failed ? 'Anki helper did not reply. Is it installed and is your Mac online?' : anki?.problem ? anki.problem : anki?.ok === false ? 'Anki update needs attention' : upload?.state === 'sent' ? `${upload.cards} cards added to Anki` : upload?.state === 'writing' ? 'Writing cards…' : upload?.state === 'pending' ? 'Cards are queued for Anki' : 'Cards will be added to Anki.'}</p>}
      {REVIEWS_IN_ANKI && (poll.failed || anki?.problem || anki?.ok === false) && <button class="btn sm" onClick={() => openHelper('upload', lecture.id)}>Try again</button>}
      {REVIEWS_IN_ANKI && upload?.state !== 'sent' && !poll.active && !poll.failed && <button class="btn sm" onClick={() => openHelper('finish', lecture.id)}>Add cards to Anki</button>}
      {!REVIEWS_IN_ANKI && <details class="small muted"><summary>How spaced recap works</summary>Questions return for review before you are likely to forget them.</details>}
      {!REVIEWS_IN_ANKI && st.due > 0 && <button class="btn primary big" onClick={() => go(`/m/${moduleId}/l/${lecture.id}/recap`)}>Recap now ({st.due} due)</button>}
      {next && <button class={'btn big' + (!REVIEWS_IN_ANKI && !st.due ? ' primary' : '')} style={{ marginTop: '8px' }} onClick={() => go(`/m/${moduleId}/l/${next.id}`)}>Next: L{next.number} · {next.title} →</button>}
      <button class="btn" style={{ marginTop: '8px', width: '100%' }} onClick={() => go(`/m/${moduleId}/l/${lecture.id}/page`)}>Fill in the lecture from memory</button>
      <EssayButton lecture={lecture} />
      <button class="btn ghost" style={{ marginTop: '6px', width: '100%' }} onClick={() => go(`/m/${moduleId}`)}>All lectures</button>
    </div>
    </>
  );
}

/** The module-wide ILOs this section feeds into. */
function AimsLine({ section }: { section: LearnSection }) {
  const aims = useLive(() => moduleAims(section.moduleId), [section.moduleId]);
  const mine = (aims ?? []).filter((a) => section.aims?.includes(a.id));
  if (!mine.length) return null;
  return <div class="ilo-line aim-line">{mine.map((a) => <div key={a.id}><Icon name="compass" size={13} /> Module-wide {a.id}: {a.text}</div>)}</div>;
}

/** A lecture (or the rest of one) not written yet, with "Let my computer write lessons" on. */
function ComputerWait({ lecture, more, handedOver, onWrite, onBack }: { lecture: Lecture; more: boolean; handedOver: boolean; onWrite: () => void; onBack: () => void }) {
  const est = useLive(() => (handedOver ? Promise.resolve(undefined) : estimateLecture(lecture)), [lecture.id, handedOver]);
  return (
    <div class="card">
      <p>
        <Icon name="computer" size={16} /> {handedOver ? <>Your computer will write this section. It runs on your Claude subscription next time it’s on, or straight away if you run <code>npm run write-ahead</code> there.</> : <>{more ? 'The rest of this lecture hasn’t' : 'This lecture’s lesson hasn’t'} been written yet. Your computer writes it on your Claude
        subscription next time it’s on, or straight away if you run <code>npm run write-ahead</code> there.</>}
      </p>
      <ComputerLine />
      <div class="row" style={{ marginTop: '10px' }}>
        {!handedOver && <button class="btn primary" onClick={onWrite}>Write it now with the API{est ? ` (≈ £${est.estimate.toFixed(2)})` : ''}</button>}
        <button class="btn ghost" onClick={onBack}>Back</button>
      </div>
    </div>
  );
}

/** "Before you start": predict what the lecture will explain. Your guess comes back when you finish it. */
function PredictCard({ lectureId, questions }: { lectureId: string; questions: Prediction[] }) {
  const [answers, setAnswers] = useState<string[]>(questions.map(() => ''));
  return (
    <div class="card predict-card">
      <h2><Icon name="sparkle" size={20} /> Before you start: make a guess</h2>
      <p class="small muted">You haven't been taught this yet, and that's the point: guessing first, even wrongly, makes the real answer stick. Your guess comes back next to the answer when you finish the lecture.</p>
      {questions.map((q, i) => (
        <label key={i} class="predict-q">
          <b>{q.prompt}</b>
          <textarea rows={2} placeholder="Your best guess (a sentence is plenty)" value={answers[i]}
            onInput={(e) => setAnswers(answers.map((a, k) => (k === i ? e.currentTarget.value : a)))} />
        </label>
      ))}
      <div class="row">
        <button class="btn primary" disabled={answers.every((a) => !a.trim())} onClick={() => void saveGuess(lectureId, answers.map((a) => a.trim()))}>Save my guess and start</button>
        <button class="btn ghost" onClick={() => void saveGuess(lectureId, null)}>Skip</button>
      </div>
    </div>
  );
}
