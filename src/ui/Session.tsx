import { useEffect, useRef, useState } from 'preact/hooks';
import { byModule, db } from '../db';
import { reviewScope } from '../learn/points';
import type { Attempt, Ilo, Item, LearnSection, MarkDetail } from '../types';
import { stepForQuestion } from '../learn/progress';
import { loadAll, StepCard } from './Learn';

/** An answered question, kept so you can look back at its mark after moving on. */
type Done = { item: Item; attempt: Attempt; mark: MarkDetail };
import { aiStatus } from '../ai/client';
import { topUpPool } from '../engine/generate';
import { settings } from '../settings';
import { daysToExam } from '../plan/deadline';
import { examDate } from '../plan/store';
import { loadTarget } from '../plan/target';
import { SESSION_TARGET_MS, askable, endSession, nextItem, reviewLeft, startSession, type SessionCtx, type SessionSummary } from '../engine/session';
import { Bar, Spinner, TopBar, go } from './common';
import { syncNow } from '../sync/sync';
import { confetti, toast } from './fun';
import { achievements, loadGame, type GameState } from '../engine/game';
import { QuestionCard } from './QuestionCard';
import { FixIt } from './FixIt';
import { Icon } from './Icon';
import { Nudge, startMilestones } from './Milestone';
import { nudgeFor, type Milestone } from '../valley/milestone';
import { loadValley } from '../valley/state';
import { VALLEY_SHOWN } from '../valley/shown';

type Phase = 'loading' | 'question' | 'empty' | 'summary';

/**
 * review = everything due today in the module, up to today's target, or without a limit once its lectures are finished. Otherwise (and not a lecture's recap): mixed practice, new questions included.
 */
export function Session({ moduleId, lectureId, review }: { moduleId: string; lectureId?: string; review?: boolean }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [loadingMsg, setLoadingMsg] = useState('');
  const ctxRef = useRef<SessionCtx | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  const [ilos, setIlos] = useState<Map<string, Ilo>>(new Map());
  const [fixedFor, setFixedFor] = useState(0); // which question (by count) has had its fix-it round
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [emptyMsg, setEmptyMsg] = useState('');
  const [now, setNow] = useState(Date.now());
  const gameRef = useRef<GameState | null>(null);
  const startXp = useRef(0);
  const [sessionXp, setSessionXp] = useState(0);
  // the last answered question (set when its mark shows) and the one you reopened to look at its mark again
  const lastRef = useRef<Done | null>(null);
  const [prev, setPrev] = useState<Done | null>(null);
  const [looking, setLooking] = useState<Done | null>(null);
  // "Back to the steps" on a review question: the lesson step it is about, opened by id so it never shows on the next question
  const [lesson, setLesson] = useState<{ itemId: string; sections: LearnSection[]; items: Map<string, Item>; at: { secId: string; k: number } } | null>(null);
  const [peeking, setPeeking] = useState<string | null>(null);
  const [lookedAt, setLookedAt] = useState<string | null>(null);
  const questionKey = item && ctxRef.current ? `${item.id}:${ctxRef.current.served.length}` : null;
  useEffect(() => {
    if (!review || !item?.lectureId || !item.sectionId) { setLesson(null); return; }
    let gone = false;
    loadAll(moduleId, item.lectureId).then((d) => {
      const at = gone ? null : stepForQuestion(d.sections, item);
      if (!gone) setLesson(at ? { itemId: item.id, sections: d.sections, items: d.items, at } : null);
    }).catch(() => { if (!gone) setLesson(null); }); // the review still works without the button
    return () => { gone = true; };
  }, [review, item?.id]);
  const [nudge, setNudge] = useState<Milestone>();
  const nudgeAsked = useRef(false);
  const stopping = useRef(false);
  const [title, setTitle] = useState(lectureId ? 'Recap' : review ? 'Review' : 'Session');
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
      setIlos(new Map((await byModule('ilos', moduleId)).map((i) => [i.id, i])));
      if (!lectureId && daysToExam(await examDate(moduleId)) < 0) {
        setEmptyMsg(`The ${mod.name} exam is over, so there is nothing left to practise. If the date is wrong, change it on the exam plan page.`);
        return setPhase('empty');
      }
      if (lectureId) {
        const lec = await (await db()).get('lectures', lectureId);
        if (lec) setTitle(`Recap · ${lec.number ? 'L' + lec.number + ' ' : ''}${lec.title}`);
      }
      gameRef.current = await loadGame();
      if (VALLEY_SHOWN) void startMilestones();
      startXp.current = gameRef.current.xp;
      // recap: only this lecture's questions you have already met
      const { ok: inCovered, fresh } = await reviewScope();
      const ctx = await startSession(moduleId, lectureId ? (i) => i.lectureId === lectureId && (i.seenCount > 0 || (!!i.sectionId && inCovered(i))) /* a lesson's held-back written questions are first asked in review, recap included */ : inCovered, review);
      ctxRef.current = ctx;
      const today = review ? (await loadTarget())?.modules.find((m) => m.id === moduleId) : undefined;
      if (today) {
        // stops when today's target is met; opened again after that, it carries on. With the lectures finished there is no limit
        Object.assign(ctx, { open: today.open, fresh: fresh.filter((i) => i.moduleId === moduleId), freshLeft: today.freshLeft });
        if (today.open) goalRef.current = today.toDo;
        else if (today.toDo) ctx.limit = today.toDo;
      }
      let it = await nextItem(ctx);
      if (!it && !lectureId && !review) {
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
        setEmptyMsg(review ? `No ${mod.name} reviews left today. You're all caught up.` : 'Nothing to recap in this lecture yet: finish its lesson first.');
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
    celebrate();
    if (!lectureId && !review) {
      const unseen = (await byModule('items', moduleId)).filter((i) => i.status === 'active' && !i.sectionId && !i.needs && !i.paper && i.seenCount === 0).length;
      if (unseen < 6 && !settings.waitForComputer()) topUpPool(moduleId); // only while you're doing a mixed review and it's running low
    }
  };

  const leftAtEnd = useRef(0);
  const goalRef = useRef<number | null>(null); // a review with its lectures finished: how many are waiting today (after those it carries on)
  const finish = async () => {
    const ctx = ctxRef.current!;
    // stopped early: what is still due (the question on screen only if you hadn't answered it)
    leftAtEnd.current = review ? goalRef.current === null ? await reviewLeft(ctx) : Math.max(0, goalRef.current - Object.keys(ctx.tries ?? {}).length) : 0;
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
    if (stopping.current || nudge) return;
    stopping.current = true;
    const ctx = ctxRef.current;
    if (!ctx || ctx.record.attemptIds.length === 0) return go(lectureId ? `/m/${moduleId}` : '/');
    if (VALLEY_SHOWN && !nudgeAsked.current) {
      try {
        const v = await loadValley(), o = { asked: false, answered: ctx.record.attemptIds.length };
        const m = nudgeFor(v, o) && nudgeFor(v, { ...o, left: await askable(ctx, 3) + (lastRef.current ? 0 : 1) }); // plus the one on screen, if it isn't answered yet
        if (m) { nudgeAsked.current = true; stopping.current = false; setNudge(m); return; }
      } catch { /* ending the session still works if the valley cannot load */ }
    }
    try { await finish(); } finally { stopping.current = false; }
  };

  const endNudge = async (end: boolean) => {
    setNudge(undefined);
    if (end) { stopping.current = true; try { await finish(); } finally { stopping.current = false; } }
    else if (lastRef.current) await next();
  };

  const elapsed = ctxRef.current ? now - ctxRef.current.record.startedAt : 0;
  const answered = ctxRef.current?.record.attemptIds.length ?? 0;
  const goal = goalRef.current, met = goal !== null && Object.keys(ctxRef.current?.tries ?? {}).length >= goal;
  const left = !review ? undefined : goal === null ? ctxRef.current?.left ?? 0 : Math.max(0, goal - Object.keys(ctxRef.current?.tries ?? {}).length);

  if (phase === 'summary' && summary) return <Summary summary={summary} moduleId={moduleId} xp={sessionXp} game={gameRef.current} review={review} left={leftAtEnd.current} />;

  const fixing = !!item && ctxRef.current?.fix === item.id && fixedFor !== ctxRef.current.served.length;
  return (
    <div class="has-doodles">
      <TopBar title={title} back={lectureId ? `/m/${moduleId}` : '/'} study />
      {nudge && <Nudge m={nudge} onStay={() => void endNudge(false)} onEnd={() => void endNudge(true)} />}
      <div class="wrap">
        <div class="session-top small muted">
          <Bar value={left === undefined ? elapsed / SESSION_TARGET_MS : answered / Math.max(1, answered + left)} thin />
          <span>{answered}{left !== undefined && phase === 'question' ? met ? ' done · nothing left waiting today, keep going if you like' : ` of ${answered + left}` : ' done'}</span>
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
        {review && item && phase === 'question' && ctxRef.current && !looking && !fixing && lesson?.itemId === item.id && peeking !== item.id && (
          <button class="btn sm ghost back-steps" onClick={() => { setLookedAt(questionKey); setPeeking(item.id); }} title="Look back at the steps you've read. Before you answer, this counts like a hint."><Icon name="chevron-left" size={14} /> Back to the steps</button>
        )}
        {review && item && phase === 'question' && peeking === item.id && lesson?.itemId === item.id && (() => {
          const sec = lesson.sections.find((s) => s.id === lesson.at.secId);
          return sec && (
            <div class="lesson-peek">
              <StepCard section={sec} index={lesson.at.k} items={lesson.items} ilo={ilos.get(sec.iloId)} questions={0}
                review={{ close: () => setPeeking(null), to: 'Return to the question' }} onNext={() => setPeeking(null)} />
            </div>
          );
        })()}
        {item && phase === 'question' && ctxRef.current && (!fixing || looking) && (
          <div hidden={peeking === item.id}>
          <QuestionCard key={looking ? 'mark-' + looking.item.id : `${item.id}:${ctxRef.current.served.length}`} ctx={ctxRef.current} item={looking ? looking.item : item} ilos={ilos} onAnswered={onAnswered} onNext={looking ? () => setLooking(null) : next} onXp={celebrate} milestone={!looking}
            review={looking ? { attempt: looking.attempt, mark: looking.mark } : undefined} looked={!looking && lookedAt === questionKey}
            tags={ctxRef.current?.paired?.[item.id] ? [{ icon: 'shuffle', text: `often mixed up with ${ctxRef.current.paired[item.id]}`, cls: 'warn' }] : undefined} />
          </div>
        )}
      </div>
    </div>
  );
}

function Summary({ summary, moduleId, xp, game, review, left }: { summary: SessionSummary; moduleId: string; xp: number; game: GameState | null; review?: boolean; left: number }) {
  const pct = summary.answered ? Math.round((summary.correct / summary.answered) * 100) : 0;
  useEffect(() => {
    if (summary.answered > 0) {
      confetti(window.innerWidth / 2, 140, 24);
    }
  }, []);
  const headline = pct >= 80 ? 'Outstanding session!' : pct >= 50 ? 'Solid work!' : summary.answered ? "Every mistake here is one you won't make in the exam." : 'Session ended';
  return (
    <div class="has-doodles">
      <TopBar title={review ? (left ? 'Review paused' : 'Review finished') : 'Session complete'} back="/" study />
      <div class="wrap">
        <div class="card">
          <h2 class="center">{headline}</h2>
          {game && (
            <div class="center" style={{ marginTop: '6px' }}>
              <span class="xp-chip" style={{ marginLeft: '0px' }}>+{xp} XP</span>
              <div class="small muted" style={{ marginTop: '6px' }}>Level {game.level.level} · {game.level.title} · {game.level.next - game.xp} XP to next level · {game.streak}-day streak</div>
            </div>
          )}
          <div class="grid3" style={{ margin: '14px 0' }}>
            <div class="stat-tile"><div class="big-num">{summary.answered}</div><div class="small muted">answered</div></div>
            <div class="stat-tile"><div class="big-num">{pct}%</div><div class="small muted">correct</div></div>
            <div class="stat-tile"><div class="big-num">{summary.minutes}</div><div class="small muted">minutes</div></div>
          </div>
          <h3><Icon name="chart" size={18} /> What changed</h3>
          {summary.changes.length === 0 && <p class="small muted">No change in mastery estimates this time.</p>}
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
              Next review {summary.nextDue.getTime() <= Date.now() + 3600_000 ? 'within the hour' : summary.nextDue.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.
            </p>
          )}
          {review && <p class="small">{left ? `${left} still to go today. Start the review again to carry on.` : "Today's reviews are done."}</p>}
          <button class="btn primary big" onClick={() => go('/')}>Finish</button>
          {review && !left && <button class="btn" style={{ marginTop: '6px', width: '100%' }} onClick={() => go(`/m/${moduleId}/study`)}>Try some new questions</button>}
          <button class="btn ghost" style={{ marginTop: '6px', width: '100%' }} onClick={() => go(`/m/${moduleId}`)}>See what I know</button>
        </div>
      </div>
    </div>
  );
}
