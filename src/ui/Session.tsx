import { useEffect, useRef, useState } from 'preact/hooks';
import { byModule, db } from '../db';
import { reviewable } from '../learn/points';
import type { Attempt, Ilo, Item, MarkDetail } from '../types';

/** An answered question, kept so you can look back at its mark after moving on. */
type Done = { item: Item; attempt: Attempt; mark: MarkDetail };
import { aiStatus } from '../ai/client';
import { topUpPool } from '../engine/generate';
import { settings } from '../settings';
import { daysToExam } from '../plan/deadline';
import { examDate } from '../plan/store';
import { loadTarget } from '../plan/target';
import { FocusMode } from './Focus';
import { SESSION_TARGET_MS, endSession, nextItem, reviewLeft, startSession, startedSections, unlocked, type SessionCtx, type SessionSummary } from '../engine/session';
import { Bar, Spinner, TopBar, go, where } from './common';
import { syncNow } from '../sync/sync';
import { Doodles, FootArt } from './Doodles';
import { confetti, toast } from './fun';
import { achievements, loadGame, type GameState } from '../engine/game';
import { QuestionCard } from './QuestionCard';
import { tipFor } from '../engine/itemText';
import { FixIt } from './FixIt';
import { Icon } from './Icon';

type Phase = 'loading' | 'question' | 'empty' | 'summary';

/**
 * quick = a short review for low-energy days: just this many questions you've seen before, due ones first.
 * review = everything due today in the module, with no time or question limit. Neither: mixed practice, new questions included.
 */
export function Session({ moduleId, lectureId, quick, review }: { moduleId: string; lectureId?: string; quick?: number; review?: boolean }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [loadingMsg, setLoadingMsg] = useState('');
  const ctxRef = useRef<SessionCtx | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [fixedFor, setFixedFor] = useState(0); // which question (by count) has had its fix-it round
  const [ilos, setIlos] = useState<Map<string, Ilo>>(new Map());
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [emptyMsg, setEmptyMsg] = useState('');
  const [now, setNow] = useState(Date.now());
  const [combo, setCombo] = useState(0);
  const [correctN, setCorrectN] = useState(0);
  const gameRef = useRef<GameState | null>(null);
  const startXp = useRef(0);
  const [sessionXp, setSessionXp] = useState(0);
  // the last answered question (set when its mark shows) and the one you reopened to look at its mark again
  const lastRef = useRef<Done | null>(null);
  const [prev, setPrev] = useState<Done | null>(null);
  const [looking, setLooking] = useState<Done | null>(null);
  const [title, setTitle] = useState(lectureId ? 'Recap' : quick ? `Just ${quick}` : review ? 'Review' : 'Session');
  const celebrate = async () => {
    const before = gameRef.current;
    const after = await loadGame();
    gameRef.current = after;
    setSessionXp(after.xp - startXp.current);
    if (!before) return;
    const msgs = achievements(before, after);
    msgs.forEach((m, i) => setTimeout(() => toast(m), i * 700));
    if (msgs.length) confetti(window.innerWidth / 2, 120, 90);
  };

  useEffect(() => {
    if (phase === 'summary') document.body.dataset.stage = 'reward';
  }, [phase]);
  useEffect(() => () => { document.body.dataset.stage = 'home'; }, []);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    (async () => {
      try {
      const mod = await (await db()).get('modules', moduleId);
      if (!mod || mod.iloStatus !== 'confirmed') return go(`/m/${moduleId}/ilos`);
      if (!lectureId && daysToExam(await examDate(moduleId)) < 0) {
        setEmptyMsg(`The ${mod.name} exam is over, so there is nothing left to practise. If the date is wrong, change it on the exam plan page.`);
        return setPhase('empty');
      }
      setIlos(new Map((await byModule('ilos', moduleId)).map((i) => [i.id, i])));
      if (lectureId) {
        const lec = await (await db()).get('lectures', lectureId);
        if (lec) setTitle(`Recap · ${lec.number ? 'L' + lec.number + ' ' : ''}${lec.title}`);
      }
      gameRef.current = await loadGame();
      startXp.current = gameRef.current.xp;
      // recap: only this lecture's questions you have already met
      const started = await startedSections();
      const inCovered = await reviewable();
      const ctx = await startSession(moduleId, lectureId ? (i) => i.lectureId === lectureId && i.seenCount > 0 : quick ? (i) => i.seenCount > 0 && inCovered(i) : review ? inCovered : (i) => unlocked(i, started) && inCovered(i), review);
      ctxRef.current = ctx;
      const today = review ? (await loadTarget())?.modules.find((m) => m.id === moduleId) : undefined;
      if (today?.toDo && today.toDo < (today.dueNow ?? 0)) ctx.limit = today.toDo; // its part of the day, while another exam comes first
      let it = await nextItem(ctx);
      if (!it && !lectureId && !quick && !review) {
        const st = await aiStatus();
        if (st.ready && !settings.waitForComputer()) {
          setLoadingMsg('Writing your first questions from the slides…');
          await topUpPool(moduleId, 2);
          it = await nextItem(ctx);
        }
        if (!it) {
          setEmptyMsg(
            settings.waitForComputer()
              ? 'No review questions yet: your computer writes them next time it runs (or turn off "Let my computer write lessons" in Settings).'
              : st.ready
              ? 'No questions could be made yet. Check that your ILOs are matched to uploaded passages (see "What I know").'
              : `${st.message} There are no questions on this device yet.`,
          );
          return setPhase('empty');
        }
      }
      if (!it) {
        setEmptyMsg(review ? `No ${mod.name} reviews left today. You're all caught up.` : quick ? 'Nothing to review yet: start a lesson first.' : 'Nothing to recap in this lecture yet: finish its lesson first.');
        return setPhase('empty');
      }
      setItem(it);
      setPhase('question');
      } catch (e) {
        console.error(e);
        setEmptyMsg(`Couldn't load this session: ${e instanceof Error ? e.message : String(e)}`);
        setPhase('empty');
      }
    })();
  }, [moduleId, lectureId]);

  const onAnswered = async (_a: Attempt, m: MarkDetail) => {
    lastRef.current = { item: item!, attempt: _a, mark: m };
    if (m.score >= 0.7) setCorrectN((n) => n + 1);
    if (m.score >= 0.99 && _a.response) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
    } else setCombo(0);
    celebrate();
    if (!lectureId && !quick && !review) {
      const unseen = (await byModule('items', moduleId)).filter((i) => i.status === 'active' && !i.sectionId && !i.needs && !i.paper && i.seenCount === 0).length;
      if (unseen < 6 && !settings.waitForComputer()) topUpPool(moduleId); // only while you're doing a mixed review and it's running low
    }
  };

  const leftAtEnd = useRef(0);
  const finish = async () => {
    const ctx = ctxRef.current!;
    // stopped early: what is still due (the question on screen only if you hadn't answered it)
    leftAtEnd.current = review ? await reviewLeft(ctx) : 0;
    setSummary(await endSession(ctx));
    void syncNow('session finished');
    await celebrate();
    setPhase('summary');
  };

  const next = async () => {
    try {
      const ctx = ctxRef.current!;
      if (lastRef.current) { setPrev(lastRef.current); lastRef.current = null; }
      setPhase('loading');
      setLoadingMsg('');
      if (quick && ctx.served.length >= quick) return await finish();
      const it = await nextItem(ctx);
      if (it) {
        setItem(it);
        return setPhase('question');
      }
      await finish();
    } catch (e) {
      console.error(e);
      setEmptyMsg(`Couldn't load the next question: ${e instanceof Error ? e.message : String(e)}`);
      setPhase('empty');
    }
  };

  const stop = async () => {
    const ctx = ctxRef.current;
    if (!ctx || ctx.record.attemptIds.length === 0) return go(lectureId ? `/m/${moduleId}` : '/');
    await finish();
  };

  const elapsed = ctxRef.current ? now - ctxRef.current.record.startedAt : 0;
  const answered = ctxRef.current?.record.attemptIds.length ?? 0;
  const left = review ? ctxRef.current?.left ?? 0 : undefined;

  if (phase === 'summary' && summary) return <Summary summary={summary} moduleId={moduleId} xp={sessionXp} game={gameRef.current} quick={!!quick} review={review} left={leftAtEnd.current} />;

  const fixing = !!item && ctxRef.current?.fix === item.id && fixedFor !== ctxRef.current.served.length;
  return (
    <div class="has-doodles">
      <Doodles set="session" rotate={answered} />
      <TopBar title={title} back={lectureId ? `/m/${moduleId}` : '/'} />
      <FocusMode />
      {item && phase === 'question' && (
        <SessionRail elapsed={elapsed} answered={answered} correct={correctN} xp={sessionXp} combo={combo} item={item} ilos={ilos} left={left} />
      )}
      <div class="wrap">
        <div class="session-top small muted">
          <Bar value={left === undefined ? elapsed / SESSION_TARGET_MS : answered / Math.max(1, answered + left)} thin />
          {combo >= 2 && <span class="combo" key={combo}><Icon name="flame" size={13} /> {combo} in a row</span>}
          {sessionXp > 0 && <span class="tag"><Icon name="bolt" size={12} /> {sessionXp} XP</span>}
          <span>{answered} done{left !== undefined && phase === 'question' && ` · ${left} to go`}</span>
          {phase === 'question' && prev && !looking && <button class="btn sm ghost" onClick={() => setLooking(prev)}>Back to last mark</button>}
          <button class="btn sm" onClick={stop}>End</button>
        </div>

        {phase === 'loading' && <div class="center muted"><Spinner />{loadingMsg}</div>}
        {phase === 'empty' && (
          <div class="card">
            <p>{emptyMsg}</p>
            <div class="row">
              {review && emptyMsg.startsWith('No ') && <button class="btn primary" onClick={() => go(`/m/${moduleId}/study`)}>Try some new questions</button>}
              <button class="btn" onClick={() => go(`/m/${moduleId}`)}>Back to the module</button>
              <button class="btn ghost" onClick={() => go('/')}>Home</button>
            </div>
          </div>
        )}

        {item && phase === 'question' && fixing && !looking && (
          <FixIt key={item.id} item={item} onDone={() => setFixedFor(ctxRef.current!.served.length)} />
        )}
        {item && phase === 'question' && ctxRef.current && (!fixing || looking) && (
          <QuestionCard key={looking ? 'mark-' + looking.item.id : `${item.id}:${ctxRef.current.served.length}`} ctx={ctxRef.current} item={looking ? looking.item : item} ilos={ilos} onAnswered={onAnswered} onNext={looking ? () => setLooking(null) : next} onXp={celebrate}
            review={looking ? { attempt: looking.attempt, mark: looking.mark } : undefined}
            tags={ctxRef.current?.paired?.[item.id] ? [{ icon: 'shuffle', text: `often mixed up with ${ctxRef.current.paired[item.id]}`, cls: 'warn' }] : undefined} />
        )}
        {item && phase === 'question' && <FootArt rotate={answered} />}
      </div>
    </div>
  );
}

function Summary({ summary, moduleId, xp, game, quick, review, left }: { summary: SessionSummary; moduleId: string; xp: number; game: GameState | null; quick?: boolean; review?: boolean; left: number }) {
  const pct = summary.answered ? Math.round((summary.correct / summary.answered) * 100) : 0;
  useEffect(() => {
    if (summary.answered > 0) {
      confetti(window.innerWidth / 2, 140, 80);
      setTimeout(() => confetti(window.innerWidth * 0.25, 220, 40), 250);
      setTimeout(() => confetti(window.innerWidth * 0.75, 220, 40), 450);
    }
  }, []);
  const headline = pct >= 80 ? 'Outstanding session!' : pct >= 50 ? 'Solid work!' : summary.answered ? "Every mistake here is one you won't make in the exam." : 'Session ended';
  return (
    <div class="has-doodles">
      <Doodles set="home" />
      <TopBar title={review ? (left ? 'Review paused' : 'Review finished') : 'Session complete'} back="/" />
      <div class="wrap">
        <div class="card">
          <div class="trophy" aria-hidden="true">{pct >= 80 ? '🏆' : pct >= 50 ? '🌟' : '💪'}</div>
          <h2 class="center">{headline}</h2>
          {game && (
            <div class="center" style={{ marginTop: '6px' }}>
              <span class="xp-chip" style={{ marginLeft: '0px' }}>+{xp} XP</span>
              <div class="small muted" style={{ marginTop: '6px' }}>Level {game.level.level} · {game.level.title} · {game.level.next - game.xp} XP to next level · 🔥 {game.streak}-day streak</div>
            </div>
          )}
          <div class="grid3" style={{ margin: '14px 0' }}>
            <div class="stat-tile"><div class="big-num">{summary.answered}</div><div class="small muted">answered</div></div>
            <div class="stat-tile"><div class="big-num">{pct}%</div><div class="small muted">correct</div></div>
            <div class="stat-tile"><div class="big-num">{summary.minutes}</div><div class="small muted">minutes</div></div>
          </div>
          {Object.entries(summary.confidenceByType).some(([, counts]) => counts && (counts.overconfident > 0 || counts.underconfident > 0)) && (
            <p class="small muted" aria-label="Confidence by question type">
              {Object.entries(summary.confidenceByType).flatMap(([type, counts]) => {
                if (!counts || (!counts.overconfident && !counts.underconfident)) return [];
                const label = ({ mcq: 'MCQ', cloze: 'Cloze', short: 'Written', order: 'Ordering', multi: 'Multi-select', number: 'Calculation' } as const)[type as keyof typeof summary.confidenceByType];
                return [`${label}: ${counts.overconfident} confident but wrong · ${counts.underconfident} unsure but right`];
              }).join('  |  ')}
            </p>
          )}
          <h3><Icon name="chart" size={18} /> What changed</h3>
          {summary.changes.length === 0 && <p class="small muted">No change in mastery estimates this time (repeats of seen questions count only a little).</p>}
          {summary.changes.slice(0, 8).map((c) => (
            <div key={c.ilo.id} class="ilo-row">
              <div class="small"><span class="ilo-id">{c.ilo.id}</span> {c.ilo.text}</div>
              <div class="row small">
                <div style={{ flex: 1 }}><Bar value={c.after} /></div>
                <span>{c.before === 0 ? `first estimate: ${Math.round(c.after * 100)}` : `${Math.round(c.before * 100)} → ${Math.round(c.after * 100)}`}</span>
              </div>
            </div>
          ))}
          {summary.nextDue && (
            <p class="small muted" style={{ marginTop: '12px' }}>
              Next review due {summary.nextDue.getTime() <= Date.now() + 3600_000 ? 'within the hour' : summary.nextDue.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.
            </p>
          )}
          {review && <p class="small">{left ? `${left} still to go today. Start the review again to carry on.` : "Today's reviews are done."}</p>}
          {quick && summary.answered > 0 && <p class="small">Done: today counts. Feeling warmer? Carry on with the rest of your reviews.</p>}
          <button class="btn primary big" onClick={() => go('/')}>Finish</button>
          {quick && <button class="btn" style={{ marginTop: '6px', width: '100%' }} onClick={() => go(`/m/${moduleId}/review`)}>Keep going →</button>}
          {review && !left && <button class="btn" style={{ marginTop: '6px', width: '100%' }} onClick={() => go(`/m/${moduleId}/study`)}>Try some new questions</button>}
          <button class="btn ghost" style={{ marginTop: '6px', width: '100%' }} onClick={() => go(`/m/${moduleId}`)}>See what I know</button>
        </div>
      </div>
    </div>
  );
}

/** Wide screens: a quiet side panel with session progress and what is being tested. */
function SessionRail(props: { elapsed: number; answered: number; correct: number; xp: number; combo: number; item: Item; ilos: Map<string, Ilo>; left?: number }) {
  const pct = props.left === undefined ? Math.min(1, props.elapsed / SESSION_TARGET_MS) : props.answered / Math.max(1, props.answered + props.left);
  const r = 30, c = 2 * Math.PI * r;
  const mins = Math.max(0, Math.ceil((SESSION_TARGET_MS - props.elapsed) / 60_000));
  const ilo = props.ilos.get(props.item.iloIds[0]);
  return (
    <aside class="rail" aria-label="Session progress">
      <div class="rail-card">
        <div class="rail-ring">
          <svg width={74} height={74} viewBox="0 0 74 74">
            <circle cx={37} cy={37} r={r} class="track" />
            <circle cx={37} cy={37} r={r} class="val" stroke-dasharray={c} stroke-dashoffset={c * (1 - pct)} />
          </svg>
          <div><b>{props.left ?? mins}</b><span>{props.left === undefined ? 'min left' : 'to go'}</span></div>
        </div>
        <div class="rail-stats">
          <div><b>{props.answered}</b><span>answered</span></div>
          <div><b>{props.answered ? Math.round((props.correct / props.answered) * 100) : 0}%</b><span>correct</span></div>
          <div><b>{props.xp}</b><span>XP</span></div>
          <div><b>{props.combo}</b><span>streak</span></div>
        </div>
      </div>
      <div class="rail-card">
        <div class="rail-h">Now testing</div>
        <div class="small"><b class="ilo-id">{props.item.iloIds[0]}</b> {ilo?.text}</div>
        <div class="small muted" style={{ marginTop: '6px' }}>From {where(props.item.source.fileName, props.item.source.locator)}</div>
        <div class="small muted">Level {props.item.level} · {['', 'recall', 'explain', 'apply'][props.item.level]}{props.item.seenCount ? ' · review' : ' · new'}</div>
      </div>
      <div class="rail-card">
        <div class="rail-h">Tip</div>
        <div class="small">{tipFor(props.item)}</div>
      </div>
    </aside>
  );
}
