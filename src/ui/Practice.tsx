import { useEffect, useRef, useState } from 'preact/hooks';
import type { Item, Module } from '../types';
import { ensureModules, kvGet, notifyChange } from '../db';
import { answered, dayOf, finishPaper, isTick, logPaper, markAnswer, moduleOf, PAPER_SIZE, paperFor, paperId, paperItems, papers, rightOf, saveAnswers, startPaper, tickValues, tierOf, todaysPapers, type Answer, type DailyPaper, type PaperMark, type TodayPaper } from '../engine/daily';
import { Bar, Spinner, TopBar, go, useLive } from './common';
import { MultiInput, ClozeInput, NumberInput, OrderInput, initialOrder, seededOrder } from './answers';
import { DataView } from './DataView';
import { Calc, needsCalc } from './Calc';
import { PaperFigure } from './Papers';
import { TYPE_LABEL } from './QuestionCard';
import { ModTag, confetti, themeFor, themeStyle, toast } from './fun';
import { EmptyState } from './EmptyState';
import { Icon } from './Icon';
import { ask } from './Confirm';
import { syncNow } from '../sync/sync';
import { ValleyPick } from './ValleyPick';
import { VALLEY_SHOWN } from '../valley/shown';
import { loadValley, animalFor, GOT_PREFIX, type Rec, type ValleyState } from '../valley/state';

type Phase = 'loading' | 'error' | 'empty' | 'intro' | 'paper' | 'marking' | 'result';

/** How today's paper for a module stands, for Home and the list. */
export const paperStatus = (x: TodayPaper) => (x.p?.done ? `${x.p.pct}%` : x.p ? `${Object.keys(x.p.ans).length} of ${x.p.ids.length}` : x.ready >= PAPER_SIZE ? 'Not started' : 'Being written');

/** `#/mcq`: today's paper for each module, and the finished ones. */
export function PracticeList() {
  const today = useLive(() => todaysPapers()), past = useLive(papers), mods = useLive(ensureModules);
  const ids = new Set(today?.map((x) => x.id)), short = (id: string) => mods?.find((m) => m.id === moduleOf(id))?.short ?? 'Mixed';
  const done = past?.filter((x) => x.p.done && !ids.has(x.id)).sort((a, b) => b.p.done! - a.p.done!) ?? [];
  const next = today?.find((x) => !x.p?.done && (x.p || x.ready >= PAPER_SIZE));
  return <main class="home-page practice-list"><h1>MCQ practice</h1>
    <p class="muted">A 20-question paper for each module every day, marked like the exam.</p>
    {next && <a class="btn primary" href={`#/mcq/${next.m.id}`}>{next.p ? 'Carry on with' : 'Start'} the {next.m.short} paper</a>}
    <h2>Today</h2>
    {today?.map((x) => <a class="home-row" href={`#/mcq/${x.m.id}`} key={x.id}><i class="module-dot" style={themeStyle(themeFor(x.m))} /><span>{x.m.name}</span><span>{paperStatus(x)}</span></a>)}
    {done.length > 0 && <><h2>Earlier papers</h2>{done.map(({ id, p }) => <a class="home-row" href={`#/mcq/${id}`} key={id}><span>{new Date(`${dayOf(id)}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · {short(id)}</span><span>{p.pct === 100 && <span class="practice-perfect"><Icon name="star" size={14} /> Perfect</span>} {p.pct}%</span></a>)}</>}
  </main>;
}

/** One paper: `at` is a module (today's paper) or the id of an earlier one. */
export function Practice({ at }: { at: string }) {
  const earlier = /^\d{4}-\d\d-\d\d/.test(at), moduleId = earlier ? moduleOf(at) : at;
  const id = useRef(earlier ? at : paperId(Date.now(), at));
  const [phase, setPhase] = useState<Phase>('loading'), [paper, setPaper] = useState<DailyPaper>(), [items, setItems] = useState<Item[]>([]);
  const [modules, setModules] = useState<Map<string, Module>>(new Map()), [index, setIndex] = useState(0), [ans, setAns] = useState<Record<string, Answer>>({}), [showAll, setShowAll] = useState(false);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [valley, setValley] = useState<ValleyState>();
  const [savingCheck, setSavingCheck] = useState(false);
  const checking = useRef(false);
  const ansRef = useRef<Record<string, Answer>>({}), msRef = useRef<Record<string, number>>({}), chain = useRef<Promise<boolean>>(Promise.resolve(true)), started = useRef(Date.now()), finishing = useRef(false), mounted = useRef(true);
  const checkedRef = useRef<Set<string>>(new Set());
  const restore = (p: DailyPaper) => {
    ansRef.current = p.ans ?? {}; msRef.current = p.ms ?? {};
    checkedRef.current = new Set(p.checked ?? []);
    setAns(ansRef.current); setChecked(new Set(checkedRef.current));
  };
  const load = async () => {
    try {
      const [p, mods] = await Promise.all([paperFor(id.current), ensureModules()]);
      setModules(new Map(mods.map((m) => [m.id, m])));
      if (p?.done) { setPaper(p); setPhase('result'); void logPaper(id.current).catch(console.warn); return; }
      if (p) { const is = await paperItems(p); setPaper(p); setItems(is); restore(p); setIndex(Math.max(0, is.findIndex((i) => !checkedRef.current.has(i.id)))); started.current = Date.now(); setPhase('paper'); }
      else if (earlier) setPhase('error');
      else setPhase(((await todaysPapers()).find((x) => x.id === id.current)?.ready ?? 0) < PAPER_SIZE ? 'empty' : 'intro');
    } catch (e) { console.warn(e); setPhase('error'); }
  };
  useEffect(() => { document.body.dataset.stage = 'retrieve'; void load(); return () => { mounted.current = false; document.body.dataset.stage = 'home'; if (!checking.current) void persist(); }; }, []);
  const accountTime = () => { const now = Date.now(), elapsed = Math.min(180_000, Math.max(0, now - started.current)); if (items[index]) msRef.current[items[index].id] = (msRef.current[items[index].id] ?? 0) + elapsed; started.current = now; };
  const persist = () => {
    accountTime();
    const a = { ...ansRef.current }, m = { ...msRef.current }, c = [...checkedRef.current];
    chain.current = chain.current.then(async () => {
      const saved = await saveAnswers(id.current, a, m, c);
      if (!saved) throw new Error('Paper not found');
      if (saved && mounted.current) {
        const locked = new Set(checkedRef.current), answers = { ...ansRef.current };
        let changed = false;
        for (const key of saved.checked ?? []) {
          if (!locked.has(key) || JSON.stringify(answers[key]) !== JSON.stringify(saved.ans[key])) {
            locked.add(key); answers[key] = saved.ans[key]; changed = true;
          }
        }
        if (changed) { checkedRef.current = locked; ansRef.current = answers; if (!checking.current) setChecked(new Set(locked)); setAns(answers); }
      }
      if (saved?.done && mounted.current && !finishing.current) { setPaper(saved); setPhase('result'); void logPaper(id.current).catch(console.warn); }
      return true;
    }).catch((e) => { console.warn(e); toast("Couldn't save that answer. Please try again."); return false; });
    return chain.current;
  };
  useEffect(() => { const hide = () => { if (!checking.current) void persist(); }; addEventListener('pagehide', hide); return () => removeEventListener('pagehide', hide); });
  const item = items[index];
  const change = (value?: Answer) => {
    if (!item || checking.current || checkedRef.current.has(item.id)) return;
    const next = { ...ansRef.current };
    if (answered(value)) next[item.id] = value!; else delete next[item.id];
    ansRef.current = next; setAns(next); void persist();
  };
  const check = async () => {
    if (!item || checking.current || checkedRef.current.has(item.id) || !answered(ansRef.current[item.id])) return;
    checking.current = true; setSavingCheck(true);
    checkedRef.current = new Set([...checkedRef.current, item.id]);
    const saved = await persist();
    if (!saved) checkedRef.current.delete(item.id);
    if (mounted.current) { setChecked(new Set(checkedRef.current)); setSavingCheck(false); }
    checking.current = false;
  };
  const jump = (n: number) => { if (checking.current) return; accountTime(); setIndex(Math.max(0, Math.min(items.length - 1, n))); started.current = Date.now(); document.querySelector('.practice-main')?.scrollIntoView({ block: 'start' }); };
  const start = async () => {
    const now = Date.now(); id.current = paperId(now, moduleId!); // the intro may have been open since yesterday
    try { const p = await startPaper(moduleId!, now); if (!p) { setPhase('empty'); return; } const is = await paperItems(p); setPaper(p); setItems(is); restore(p); setIndex(Math.max(0, is.findIndex((i) => !checkedRef.current.has(i.id)))); started.current = Date.now(); setPhase('paper'); }
    catch (e) { console.warn(e); setPhase('error'); }
  };
  const end = () => { if (!checking.current) void persist().then((saved) => { if (saved) go('/mcq'); }); };
  const finish = async () => {
    if (finishing.current || checking.current) return;
    const unchecked = items.findIndex((i) => answered(ansRef.current[i.id]) && !checkedRef.current.has(i.id));
    if (unchecked !== -1) { jump(unchecked); toast('Check each answered question before finishing.'); return; }
    finishing.current = true;
    const blanks = items.filter((i) => !answered(ansRef.current[i.id])).length;
    if (!await ask({ title: 'Finish the paper?', body: blanks ? `${blanks === 1 ? '1 question is' : `${blanks} questions are`} blank. Blanks score 0 but never lose marks.` : 'You can’t change your answers after this.', confirm: 'Finish' })) { finishing.current = false; return; }
    setPhase('marking');
    try {
      if (!await persist()) throw new Error('Could not save answers');
      if (VALLEY_SHOWN) await loadValley().catch(console.warn);
      const p = await finishPaper(id.current); setPaper(p);
      if (VALLEY_SHOWN) await loadValley().then(setValley).catch(console.warn);
      notifyChange();
      if (tierOf(p.pct ?? 0) >= 90) confetti(window.innerWidth / 2, 120, 90);
      setPhase('result'); void logPaper(id.current).catch(console.warn); void syncNow('mcq practice').catch(console.warn);
    } catch (e) { console.warn(e); setPhase('paper'); toast("Couldn't finish your paper. Please try again."); }
    finally { finishing.current = false; }
  };
  const forward = () => {
    if (item && answered(ansRef.current[item.id]) && !checkedRef.current.has(item.id)) { check(); return; }
    if (index === items.length - 1) void finish(); else jump(index + 1);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (checking.current || e.repeat || e.ctrlKey || e.metaKey || e.altKey || el?.closest('.calc') || document.querySelector('dialog[open]')) return;
      const typing = !!el?.matches('input, textarea, [contenteditable="true"]');
      if (e.key === 'Enter' && !e.shiftKey) {
        if (el?.matches('a, button:not(.opt)')) return;
        if (phase === 'paper') { e.preventDefault(); forward(); }
        return;
      }
      if (phase !== 'paper' || !item || typing) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (el?.closest('.order-list, ol')) return; e.preventDefault(); if (e.key === 'ArrowRight') forward(); else jump(index - 1); return; }
      if (!isTick(item) || checkedRef.current.has(item.id)) return;
      const n = /^[1-6]$/.test(e.key) ? Number(e.key) - 1 : /^[a-f]$/i.test(e.key) ? e.key.toLowerCase().charCodeAt(0) - 97 : -1, oi = seededOrder(item.options.length, item.id + id.current)[n];
      if (oi === undefined) return; e.preventDefault(); const old = (ansRef.current[item.id] as number[] | undefined) ?? []; change(old.includes(oi) ? old.filter((x) => x !== oi) : [...old, oi]);
    };
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  });
  const tickValue = item ? (ans[item.id] as number[] | undefined) ?? [] : [];
  const isChecked = !!item && checked.has(item.id);
  const needsCheck = !!item && answered(ans[item.id]) && !isChecked;
  const value = item ? (ans[item.id] as string | undefined) ?? '' : '';
  const order = item?.type === 'order' ? (ans[item.id] as string[] | undefined) ?? initialOrder(item, Number(dayOf(id.current).replaceAll('-', ''))) : [];
  const answeredCount = items.filter((i) => answered(ans[i.id])).length, last = items.length - 1, all = answeredCount === items.length;
  const done = paper?.done ? paper : undefined;
  const pct = done?.pct ?? 0, sum = Math.max(0, Object.values(done?.marks ?? {}).reduce((s, m) => s + m.exam, 0));
  const resultReview = async () => {
    if (VALLEY_SHOWN) {
      const [is, v] = await Promise.all([paperItems(done!), valley ? Promise.resolve(valley) : loadValley()]);
      setItems(is); setValley(v);
    } else setItems(await paperItems(done!));
  };
  useEffect(() => { if (phase === 'result' && done) void resultReview().catch(console.warn); }, [phase, done?.done]);
  const mod = modules.get(moduleId ?? '');
  const todayChoices = valley?.choices.filter((c) => [`${GOT_PREFIX}paper:${id.current}`, `${GOT_PREFIX}paper:${id.current}:2`].includes(c.key)) ?? [];
  return <div><TopBar title={mod ? `${mod.short} MCQ paper` : 'MCQ practice'} back="/mcq" study /><div class="wrap practice-main">
    {phase === 'loading' && <div class="center"><Spinner /></div>}
    {phase === 'error' && <div class="card"><p>MCQ practice couldn’t load.</p><button class="btn primary" onClick={() => { setPhase('loading'); void load(); }}>Try again</button></div>}
    {phase === 'empty' && <EmptyState icon="bolt" text={`Your ${mod?.short ?? ''} paper is being written. Your Mac writes its questions once a day while it’s on, from the ${mod?.short ?? ''} lectures you’ve started.`} action={<a class="btn" href="#/mcq">Back to papers</a>} />}
    {phase === 'intro' && <section class="card practice-intro"><h1>{mod?.name ?? 'Today’s paper'}</h1><p>20 questions from lectures you’ve started. Check each answer for feedback as you go. Once checked, it’s locked. You get one go at today’s paper.</p><h2>Marking</h2><p>Some questions have more than one right answer, and each says how many. Every question is worth 1 mark. Wrong ticks lose marks, so a question can go below 0. You lose nothing for leaving one blank.</p>
      <table class="practice-rules"><thead><tr><th scope="col">Right answers, of 5</th><th scope="col">Each right tick</th><th scope="col">Each wrong tick</th></tr></thead><tbody>{[1, 2, 3].map((n) => <tr key={n}><th scope="row">{COUNT[n]}</th><td>{signed(1 / n)}</td><td>{signed(-1 / (5 - n))}</td></tr>)}</tbody></table>
      <p>Ticking every option scores 0.</p>{VALLEY_SHOWN && <details><summary class="small muted">What each mark brings</summary><ul><li>60%: another of a kind you have</li><li>70%: another, your choice of three</li><li>80%: a new kind</li><li>90%: a new kind, your choice of three</li><li>100%: a rare kind, one more you choose and a gold mark</li></ul></details>}<button class="btn primary" onClick={() => void start()}>Start</button></section>}
    {phase === 'marking' && <div class="center practice-marking"><Spinner /><p>Marking your paper…</p></div>}
    {phase === 'paper' && item && <>
      <div class="session-top small muted practice-head"><Bar thin value={answeredCount / items.length} /><b>Question {index + 1} of {items.length}</b><span>{answeredCount} answered</span><button class="btn sm" onClick={end}>End</button></div>
      <nav class="practice-jump" aria-label="Jump to a question">{items.map((i, n) => <button key={i.id} class={(answered(ans[i.id]) ? 'answered' : '') + (n === index ? ' current' : '')} aria-label={`Question ${n + 1}${checked.has(i.id) ? ', checked' : answered(ans[i.id]) ? ', answered' : ''}`} aria-current={n === index ? 'step' : undefined} onClick={() => jump(n)}>{n + 1}</button>)}</nav>
      <div class="card q-card paper mod-edge" style={modules.get(item.moduleId) ? themeStyle(themeFor(modules.get(item.moduleId)!)) : undefined}>
        <div class="row spread"><span class="small muted">{isTick(item) ? <TickRule item={item} /> : TYPE_LABEL[item.type]}</span>{modules.get(item.moduleId) && <ModTag short={modules.get(item.moduleId)!.short} />}</div>
        <div class="prompt" id="practice-prompt">{item.prompt}</div>{item.guide && <div class="q-guide">{item.guide}</div>}
        {item.data && <DataView d={item.data} />}{needsCalc(item) && <Calc key={item.id} />}{item.paper?.figs.map((f) => <PaperFigure key={f} paperId={item.paper!.id} ref_={f} />)}
        {isChecked ? <QuestionFeedback item={item} ans={ans[item.id]} day={id.current} /> : <>
          {isTick(item) && <div role="group" aria-labelledby="practice-prompt"><MultiInput item={item} value={tickValue} onChange={(x) => change(x)} order={seededOrder(item.options.length, item.id + id.current)} /></div>}
          {item.type === 'cloze' && <ClozeInput value={value} onChange={(x) => change(x)} onEnter={() => {}} />}
          {item.type === 'number' && <NumberInput value={value} onChange={(x) => change(x)} />}
          {item.type === 'order' && <><OrderInput order={order} onChange={(x) => change(x)} />{!answered(ans[item.id]) && <p class="small muted">Not answered until you move a step.</p>}</>}
        </>}
        <div class="row practice-controls"><button class="btn ghost" disabled={index === 0} onClick={() => jump(index - 1)}>Previous</button><span class="practice-spacer" />{needsCheck && <button class="btn ghost" onClick={() => change(undefined)}>Clear answer</button>}
          {needsCheck ? <button class="btn primary" disabled={savingCheck} onClick={() => void check()}>{savingCheck ? 'Saving…' : 'Check answer'}</button> : <>
            {index < last && <button class={all ? 'btn' : 'btn primary'} onClick={forward}>Next</button>}
            {(index === last || all) && <button class="btn primary" onClick={() => void finish()}>Finish</button>}
          </>}
        </div>
      </div>
    </>}
    {phase === 'result' && done && <>
      <section class="card practice-result"><h1>{Math.round(sum * 100) / 100} out of 20 · {pct}%</h1>{pct === 100 && <p class="practice-perfect"><Icon name="star" /> Perfect paper</p>}
        {!VALLEY_SHOWN && <p class="small muted">Papers count towards your study streak.</p>}
        {VALLEY_SHOWN && tierOf(pct) === 0 && <p>No animal this time: 60% brings one. It still counts towards your streak.</p>}
        {VALLEY_SHOWN && tierOf(pct) > 0 && valley && <Brought key={todayChoices.length} id={id.current} />}
        {VALLEY_SHOWN && todayChoices.length > 0 && valley && <ValleyPick state={{ ...valley, pending: [], choices: todayChoices }} onPicked={() => { void loadValley().then(setValley); }} />}
        {earlier ? <p class="small muted">{new Date(`${dayOf(at)}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p> : <p class="small muted">There’s a new paper tomorrow.</p>}
        <a class="btn" href="#/mcq">Back to papers</a>
      </section>
      <section class="practice-review"><div class="row spread"><h2>Review</h2><label class="small"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.currentTarget.checked)} /> Show all questions</label></div>
        {items.map((i, n) => (showAll || (done.marks?.[i.id]?.exam ?? 0) < 0.995) && <ReviewRow key={i.id} n={n + 1} item={i} mark={done.marks?.[i.id]} ans={done.ans[i.id]} day={id.current} />)}
        {!showAll && pct === 100 && <p class="small muted">Full marks on every question.</p>}
      </section>
    </>}
  </div></div>;
}

/** The animal the paper brought without a choice, if it did. */
function Brought({ id }: { id: string }) {
  const [rec, setRec] = useState<Rec | null>(null);
  useEffect(() => { if (VALLEY_SHOWN) void kvGet<Rec | null>(`${GOT_PREFIX}paper:${id}`, null).then(setRec); }, [id]);
  return VALLEY_SHOWN && rec && <p>{rec.id ? <><b>{animalFor(rec.id)?.name}</b> has joined your valley.</> : 'Your valley is full, so this reward is waiting for room.'}</p>;
}

/** +0.67, −0.33 or 0. */
const signed = (x: number) => { const v = Math.round(x * 100) / 100; return v < 0 ? `−${-v}` : v > 0 ? `+${v}` : '0'; };

const COUNT = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'];
/** How many are right and what a tick is worth, printed on each question. */
function TickRule({ item }: { item: Item }) {
  const v = tickValues(item), n = rightOf(item).length;
  return <><b>{COUNT[n]} correct answer{n === 1 ? '' : 's'}</b> · right tick {signed(v.right)}, wrong tick {signed(-v.wrong)}</>;
}

/** The same option feedback appears during the paper and in its review. */
function TickFeedback({ item, ans, day }: { item: Item; ans?: Answer; day: string }) {
  const picked = (ans as number[] | undefined) ?? [];
  return <>{seededOrder(item.options.length, item.id + day).map((oi, k) => {
    const right = rightOf(item).includes(oi), ticked = picked.includes(oi);
    const why = item.distractorWhy?.[oi] || (right ? item.explanation : undefined);
    return <div class={'opt' + (right ? ' right' : ticked ? ' wrong' : '')} key={oi}>
      <span class="letter" aria-hidden="true">{right ? <Icon name="check" size={15} /> : <Icon name="close" size={15} />}</span>
      <span>{String.fromCharCode(65 + k)}. {item.options[oi]} <span class="small muted">· {right ? 'Correct' : 'Incorrect'}{ticked ? ' · You ticked this' : ''}</span>
        <span class="why">{why || 'Explanation unavailable.'}</span></span>
    </div>;
  })}</>;
}

function QuestionFeedback({ item, ans, day }: { item: Item; ans: Answer; day: string }) {
  const mark = !isTick(item) ? markAnswer(item, ans) : undefined;
  return <section aria-label="Answer feedback">
    <p role="status" class="small"><b>Answer checked</b>{mark && ` · ${mark.mark.score >= 0.995 ? 'Correct' : mark.mark.score > 0 ? 'Partly correct' : 'Incorrect'} · ${signed(mark.exam)} marks`}</p>
    {isTick(item) ? <TickFeedback item={item} ans={ans} day={day} /> : <>
      {item.type === 'order' ? <><p class="small"><b>Correct order</b></p><ol class="small">{item.steps.map((s, k) => <li key={k}>{s}</li>)}</ol></>
        : <p class="small">Your answer: <b>{ans as string}</b> · Correct answer: <b>{item.answer}</b></p>}
      <p class="small">{mark?.why || item.explanation || 'Explanation unavailable.'}</p>
    </>}
  </section>;
}

function ReviewRow({ n, item: i, mark, ans, day }: { n: number; item: Item; mark?: PaperMark; ans?: Answer; day: string }) {
  return <details class="practice-review-row"><summary><b>{n}.</b><span class="practice-review-q">{i.prompt}</span><b>{signed(mark?.exam ?? 0)}</b></summary><div class="practice-review-body">
    {i.data && <DataView d={i.data} />}{i.paper?.figs.map((f) => <PaperFigure key={f} paperId={i.paper!.id} ref_={f} />)}
    {!answered(ans) && <p class="small muted">You left this blank.</p>}
    {isTick(i) ? <TickFeedback item={i} ans={ans} day={day} />
      : i.type === 'order' ? <>{answered(ans) && <OrderInput order={ans as string[]} onChange={() => {}} result={i.steps} />}<div class="small"><b>Correct order:</b></div><ol class="small">{i.steps.map((s) => <li key={s}>{s}</li>)}</ol></>
      : <p class="small">{answered(ans) && <>You wrote: <b>{ans as string}</b> · </>}Answer: <b>{i.answer}</b></p>}
    {mark?.mark.by === 'ai' && <p class="small muted">{mark.mark.reasoning}</p>}
    {!isTick(i) && (mark?.why || i.explanation) && <p class="small">{mark?.why || i.explanation}</p>}
  </div></details>;
}
