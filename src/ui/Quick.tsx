import { useEffect, useRef, useState } from 'preact/hooks';
import type { Attempt, Confidence, Item, MarkDetail, Module } from '../types';
import { db, ensureModules } from '../db';
import { pointOf, reviewable } from '../learn/points';
import { QUICK_STEP, pickQuick, quickRight } from '../engine/quick';
import { markCloze, markMcq, markMulti, markNumber, markOrder, recordAttempt, startSession, type SessionCtx } from '../engine/session';
import { checkWord } from '../engine/marking';
import { Bar, Spinner, TopBar, go } from './common';
import { ClozeInput, McqInput, MultiInput, NumberInput, OrderInput, initialOrder, optionOrder } from './answers';
import { DataView } from './DataView';
import { Calc } from './Calc';
import { PaperFigure } from './Papers';
import { TYPE_LABEL } from './QuestionCard';
import { ModTag, confetti, themeFor, themeStyle, toast } from './fun';
import { EmptyState } from './EmptyState';
import { Icon } from './Icon';
import { quickTally, loadValley } from '../valley/state';
import { syncNow } from '../sync/sync';

type Phase = 'loading' | 'question' | 'empty' | 'feedback' | 'error';

/** How long Next waits for the AI's check of a typed word before the app's own mark stands. */
const WORD_WAIT_MS = 4000;

/** Endless questions marked on the device; only a typed word it can't match goes to the AI (checkWord). An answer is saved when you leave its feedback, so "I was right" and "I guessed" are free to change. */
export function Quick() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [item, setItem] = useState<Item | null>(null);
  const [tally, setTally] = useState({ total: 0, today: 0 });
  const totalRef = useRef(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [picks, setPicks] = useState<number[]>([]);
  const [text, setText] = useState('');
  const [order, setOrder] = useState<string[]>([]);
  const [mark, setMark] = useState<MarkDetail | null>(null);
  const [checking, setChecking] = useState(false);
  const [why, setWhy] = useState('');
  const wordCheck = useRef<Promise<void> | null>(null);
  const [guess, setGuess] = useState(false);
  const attemptsRef = useRef<Attempt[]>([]);
  const pool = useRef<Item[] | undefined>(undefined);
  const served = useRef<string[]>([]);
  const contexts = useRef(new Map<string, SessionCtx>());
  const itemRef = useRef<Item | null>(null), markRef = useRef<MarkDetail | null>(null), respRef = useRef(''), confidenceRef = useRef<Confidence>(3);
  const saved = useRef(false), saving = useRef(false), shownAt = useRef(0), feedbackAt = useRef(0), advancing = useRef(false);

  const refreshTally = async () => { const t = await quickTally(); totalRef.current = t.total; setTally(t); };
  const next = async () => {
    try {
      if (!pool.current) { // read once: thousands of questions are too slow to read again for each one
        const d = await db();
        const [canAsk, items, attempts] = await Promise.all([reviewable(), d.getAll('items'), d.getAll('attempts')]);
        attemptsRef.current = attempts;
        pool.current = items.filter(canAsk);
      }
      const it = pickQuick(pool.current, attemptsRef.current, served.current);
      if (!it) { setItem(null); setPhase('empty'); return; }
      itemRef.current = it; saved.current = false; saving.current = false;
      setItem(it); setChoice(null); setPicks([]); setText(''); setMark(null); markRef.current = null; setGuess(false); setChecking(false); setWhy(''); wordCheck.current = null;
      setOrder(it.type === 'order' ? initialOrder(it, it.seenCount) : []);
      respRef.current = ''; confidenceRef.current = 3; shownAt.current = Date.now();
      setPhase('question');
    } catch (e) { console.warn(e); setPhase('error'); }
  };
  useEffect(() => {
    document.body.dataset.stage = 'retrieve';
    void refreshTally().then(next);
    return () => { document.body.dataset.stage = 'home'; void saveCurrent().catch(console.error); };
  }, []);

  const response = (): string => {
    if (!item) return '';
    if (item.type === 'mcq') return choice === null ? '' : item.options[choice];
    if (item.type === 'multi') return picks.map((i) => item.options[i]).join('; ');
    if (item.type === 'order') return JSON.stringify(order);
    return text.trim();
  };
  const check = (skip = false) => {
    if (!item || phase !== 'question' || saving.current) return;
    const resp = skip ? '' : response();
    if (!skip && !resp) return;
    saving.current = true;
    respRef.current = resp; confidenceRef.current = skip ? 1 : 3;
    const m = skip ? { by: 'auto', score: 0, reasoning: 'You chose to see the answer.' } as MarkDetail
      : item.type === 'mcq' ? markMcq(item, choice!)
      : item.type === 'multi' ? markMulti(item, picks)
      : item.type === 'cloze' ? markCloze(item, resp)
      : item.type === 'number' ? markNumber(item, resp)
      : markOrder(item, order);
    markRef.current = m; setMark(m); setPhase('feedback'); feedbackAt.current = Date.now();
    const stage = (x: MarkDetail) => { document.body.dataset.stage = x.score >= 0.99 ? 'correct' : x.score >= 0.5 ? 'partial' : 'miss'; };
    if (item.type !== 'cloze' || !resp || m.score >= 1) return stage(m);
    setChecking(true);
    wordCheck.current = checkWord(item, resp, m).then((r) => {
      if (markRef.current !== m || saved.current) return; // you moved on, or said you were right
      setChecking(false);
      if (r) { markRef.current = r.mark; setMark(r.mark); setWhy(r.why); }
      stage(r?.mark ?? m);
    });
  };
  const wordChecked = () => Promise.race([wordCheck.current, new Promise((r) => setTimeout(r, WORD_WAIT_MS))]);
  const saveCurrent = async () => {
    const it = itemRef.current, m = markRef.current;
    if (!it || !m || saved.current) return;
    saved.current = true;
    let ctx = contexts.current.get(it.moduleId);
    if (!ctx) { ctx = await startSession(it.moduleId); ctx.quick = true; contexts.current.set(it.moduleId, ctx); }
    try {
      const a = await recordAttempt(ctx, it, respRef.current, confidenceRef.current, m, Math.max(0, feedbackAt.current - shownAt.current));
      attemptsRef.current.push(a);
      const d = await db(), k = pointOf(it); // the questions sharing its schedule changed with it
      pool.current = await Promise.all(pool.current!.map((i) => (pointOf(i) === k ? d.get('items', i.id).then((x) => x ?? i) : i)));
    } catch (e) { saved.current = false; throw e; } // still on screen: Next tries again
    served.current.push(it.id);
    const before = totalRef.current;
    const current = await quickTally(); totalRef.current = current.total; setTally(current);
    if (Math.floor(current.total / QUICK_STEP) > Math.floor(before / QUICK_STEP)) {
      void loadValley().catch(console.warn);
      confetti(window.innerWidth / 2, 120, 90);
    }
  };
  const advance = async () => {
    if (phase !== 'feedback' || advancing.current) return;
    advancing.current = true;
    try {
      await wordChecked();
      await saveCurrent();
      saving.current = false;
      document.body.dataset.stage = 'retrieve';
      await next();
    } catch (e) {
      console.error(e);
      toast("Couldn't save that answer. Press Next to try again.");
    } finally { advancing.current = false; }
  };
  const toggleGuess = () => { confidenceRef.current = guess ? 3 : 1; setGuess(!guess); };
  const end = async () => {
    if (phase === 'feedback') await wordChecked().then(saveCurrent).catch(console.error);
    void syncNow('quick finished').catch(console.warn);
    go('/');
  };
  useEffect(() => {
    const pagehide = () => { void saveCurrent().catch(console.error); };
    addEventListener('pagehide', pagehide);
    return () => removeEventListener('pagehide', pagehide);
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || el?.closest('.calc') || document.querySelector('dialog[open]')) return;
      const typing = !!el && (el.matches('input, textarea, [contenteditable="true"]'));
      if (e.key === 'Enter' && !e.shiftKey) {
        if (el?.matches('a, button:not(.opt, .mv, .primary)')) return; // End, I don't know: their own Enter
        if (phase === 'question' && response()) { e.preventDefault(); check(); }
        else if (phase === 'feedback' && Date.now() - feedbackAt.current > 500 && !typing) { e.preventDefault(); void advance(); }
        return;
      }
      if (phase === 'feedback' && e.key.toLowerCase() === 'g' && !typing && !!markRef.current && markRef.current.score >= .99) {
        toggleGuess();
        return;
      }
      if (phase !== 'question' || typing || (item?.type !== 'mcq' && item?.type !== 'multi')) return;
      const n = /^[1-6]$/.test(e.key) ? Number(e.key) - 1 : /^[a-f]$/i.test(e.key) ? e.key.toLowerCase().charCodeAt(0) - 97 : -1;
      const oi = item ? optionOrder(item, item.seenCount)[n] : undefined;
      if (oi === undefined) return;
      e.preventDefault();
      if (item?.type === 'mcq') setChoice(oi); else setPicks((p) => p.includes(oi) ? p.filter((x) => x !== oi) : [...p, oi]);
    };
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  });

  const [modules, setModules] = useState<Map<string, Module>>(new Map());
  useEffect(() => { void ensureModules().then((ms) => setModules(new Map(ms.map((m) => [m.id, m])))); }, []);
  const module = item ? modules.get(item.moduleId) : undefined;
  const opts = item ? optionOrder(item, item.seenCount) : [];
  const rightToday = !!item && attemptsRef.current.some((a) => a.itemId === item.id && a.at >= new Date().setHours(0, 0, 0, 0) && quickRight(a));
  const optionFeedback = (oi: number) => {
    if (!item || (item.type !== 'mcq' && item.type !== 'multi')) return '';
    const right = item.type === 'mcq' ? oi === item.correctIndex : (item.correctIndices ?? []).includes(oi);
    const picked = item.type === 'mcq' ? choice === oi : picks.includes(oi);
    return right ? ' right' : picked ? ' wrong' : '';
  };
  const rightOptions = item?.type === 'mcq' ? [item.correctIndex] : item?.type === 'multi' ? item.correctIndices ?? [] : [];
  return <div class="has-doodles"><TopBar title="Quick" back="/" study /><div class="wrap">
    <div class="session-top small muted"><Bar thin value={(tally.total % QUICK_STEP) / QUICK_STEP} /><span>{tally.total % QUICK_STEP} of {QUICK_STEP} right to your next animal</span><span>{tally.today} right today</span><button class="btn sm" onClick={() => void end()}>End</button></div>
    {phase === 'loading' && <div class="center"><Spinner /></div>}
    {phase === 'error' && <div class="card"><p>Quick couldn’t load your questions.</p><button class="btn" onClick={() => { setPhase('loading'); void next(); }}>Try again</button></div>}
    {phase === 'empty' && <EmptyState icon="bolt" text="Quick asks about lectures you've started. Start a lesson and its questions appear here." action={<a class="btn" href="#/">Go home</a>} />}
    {item && module && (phase === 'question' || phase === 'feedback') && <div class="card q-card paper mod-edge" style={themeStyle(themeFor(module))}>
      <div class="row spread"><span class="small muted">{TYPE_LABEL[item.type]}</span><ModTag short={module.short} /></div>
      <div class="prompt">{item.prompt}</div>
      {item.guide && <div class="q-guide">{item.guide}</div>}
      {item.type === 'multi' && <p class="small muted">Wrong ticks cost a mark, like the exam.</p>}
      {item.data && <DataView d={item.data} />}
      {(item.data || item.type === 'number') && <Calc key={item.id} />}
      {item.paper?.figs.map((f) => <PaperFigure key={f} paperId={item.paper!.id} ref_={f} />)}
      {rightToday && <p class="small muted">You got this right earlier today, so it doesn't add to the 50.</p>}
      {phase === 'question' ? <>
        {item.type === 'mcq' && <McqInput item={item} value={choice} onChange={setChoice} order={opts} />}
        {item.type === 'multi' && <MultiInput item={item} value={picks} onChange={setPicks} order={opts} />}
        {item.type === 'cloze' && <ClozeInput value={text} onChange={setText} onEnter={() => {}} />}
        {item.type === 'number' && <NumberInput value={text} onChange={setText} />}
        {item.type === 'order' && <OrderInput order={order} onChange={setOrder} />}
        <div class="row" style={{ marginTop: '16px' }}><button class="btn primary" disabled={!response()} onClick={() => check()}>Check</button><button class="btn ghost" onClick={() => check(true)}>I don't know</button></div>
      </> : mark && <>
        <div aria-live="polite" class={checking ? 'verdict' : 'verdict ' + (mark.score >= .99 ? 'ok' : mark.score >= .5 ? 'part' : 'bad')}>
          {checking ? <><Spinner /> Checking whether your word means the same…</> : mark.score >= .99 ? 'Right' : mark.score >= .5 ? `Partly right (${Math.round(mark.score * 100)}%)` : 'Not this time'}
        </div>
        {(item.type === 'mcq' || item.type === 'multi') ? <div role="group">{opts.map((oi, k) => {
          const right = rightOptions.includes(oi), picked = item.type === 'mcq' ? choice === oi : picks.includes(oi);
          return <div key={oi} class={'opt' + optionFeedback(oi)}><span class="letter">{right ? <Icon name="check" size={15} /> : picked ? <Icon name="close" size={15} /> : String.fromCharCode(65 + k)}</span>{item.options[oi]}{picked && !right && item.distractorWhy[oi] && <span class="why">{item.distractorWhy[oi]}</span>}</div>;
        })}</div> : item.type === 'order' ? <>
          {respRef.current && <OrderInput order={order} onChange={() => {}} result={item.steps} />}
          {mark.score < .99 && <><div class="small"><b>Correct order:</b></div><ol class="small">{item.steps.map((s) => <li key={s}>{s}</li>)}</ol></>}
        </> : <p class="small">You wrote: <b>{respRef.current || 'nothing'}</b> · Answer: <b>{item.answer}</b></p>}
        {respRef.current && (item.type === 'multi' || mark.reasoning?.startsWith('Accepted')) && <p class="small muted">{mark.reasoning}</p>}
        {(why || item.explanation) && <p class="small">{why || item.explanation}</p>}
        <div class="row" style={{ marginTop: '16px' }}><button class="btn primary" onClick={() => void advance()}>Next</button>
          {item.type === 'cloze' && mark.score < 1 && !!respRef.current && <button class="btn ghost" onClick={() => { const m = { by: 'self', score: 1, reasoning: 'You said your word means the same.' } as MarkDetail; setMark(m); markRef.current = m; setChecking(false); document.body.dataset.stage = 'correct'; }}>I was right</button>}
          {mark.score >= .99 && <button class="btn ghost" onClick={(e) => { e.currentTarget.blur(); toggleGuess(); }}>{guess ? 'Undo guessed' : 'I guessed'} <kbd>G</kbd></button>}
        </div>
      </>}
    </div>}
  </div></div>;
}
