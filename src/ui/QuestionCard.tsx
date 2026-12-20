/**
 * One question, start to finish: answer → confidence → marking → feedback (+ help chat).
 * Shared by mixed sessions, lecture lessons and recaps. Remount with key={item.id} for each question.
 */
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import type { Attempt, Confidence, Ilo, Item, MarkDetail } from '../types';
import { AiUnavailableError } from '../ai/client';
import { addOnBase, explainMode, markShortAI, markShortFast, remarkShortAI, reviewAnswer, selfMark } from '../engine/marking';
import { aiStatus } from '../ai/client';
import type { ReviewOut } from '../ai/prompts';
import { CONF_LABEL } from '../engine/mastery';
import { applyRemark, disputeMark, markCloze, markMcq, markMulti, markNumber, markOrder, recordAttempt, recordElaboration, type SessionCtx } from '../engine/session';
import { Spinner, draft } from './common';
import { byModule, db } from '../db';
import { isSpotTurn, spotFiller } from '../engine/spot';
import { SpotMistake } from './SpotMistake';
import { ClozeInput, McqInput, MultiInput, NumberInput, OrderInput, ShortInput, initialOrder, optionOrder } from './answers';
import { DataView } from './DataView';
import { Calc } from './Calc';
import { DrawPad } from './DrawPad';
import { Visual } from './Visual';
import { toVisual } from '../ai/prompts';
import { PaperFigure } from './Papers';
import { correctTextOf } from '../engine/itemText';
import { SourceView } from './SourceView';
import { HelpChat } from './HelpChat';
import { ModContext, ModTag, praise, themeFor, themeStyle, toast } from './fun';
import { xpForAttempt } from '../engine/game';
import { Icon, type IconName } from './Icon';

export const TYPE_LABEL: Record<Item['type'], string> = {
  mcq: 'Choose one',
  cloze: 'Fill the gap',
  short: 'Explain',
  order: 'Put in order',
  multi: 'Select all that apply',
  number: 'Calculate',
};


type QPhase = 'answer' | 'marking' | 'selfmark' | 'feedback';

export function QuestionCard(props: {
  ctx: SessionCtx;
  item: Item;
  ilos: Map<string, Ilo>;
  /** extra tags shown above the question, e.g. "review" or "links topics" */
  tags?: { text: string; cls?: string; icon?: IconName }[];
  onAnswered: (a: Attempt, m: MarkDetail) => void;
  onNext: () => void;
  onXp: () => void;
  /** label for the button after feedback, e.g. "Next: Annealing →" */
  nextLabel?: string;
  /** you looked back at the lesson steps: before answering, that counts like a hint */
  looked?: boolean;
  /** never offer "add to your last answer" (boss fights test full recall) */
  noAddOn?: boolean;
  /** look back at a question already answered: opens on its mark, records nothing */
  review?: { attempt: Attempt; mark: MarkDetail };
}) {
  const { item, ilos, review } = props;
  const short = useContext(ModContext);
  const edgeStyle = item.crossLink && item.crossLink.length >= 2
    ? { ...themeStyle(themeFor({ short: item.crossLink[0] })), '--edge-2': themeFor({ short: item.crossLink[1] }).accent }
    : undefined;
  const [phase, setPhase] = useState<QPhase>(review ? 'feedback' : 'answer');
  const [choice, setChoice] = useState<number | null>(review && item.type === 'mcq' ? item.options.indexOf(review.attempt.response) : null);
  const [picks, setPicks] = useState<number[]>(review && item.type === 'multi' ? item.options.flatMap((o, i) => (review.attempt.response.split('; ').includes(o) ? [i] : [])) : []);
  const [text, setText] = useState(() => draft.get('draft:' + item.id) ?? '');
  const [drawing, setDrawing] = useState<string | null>(null);
  // a typed answer survives a reload: saved as you type, cleared on submit (the drawing restores itself via DrawPad)
  useEffect(() => {
    if (phase !== 'answer') return; // leaving the answer phase cancels a pending save, so a submitted answer never comes back
    const t = setTimeout(() => (text ? draft.set('draft:' + item.id, text) : draft.del('draft:' + item.id)), 500);
    return () => clearTimeout(t);
  }, [text, phase]);
  // moving on or leaving the session drops an unsubmitted draft (a page reload doesn't unmount, so it survives that)
  useEffect(() => () => { draft.del('draft:' + item.id); draft.del('draw:' + item.id); }, []);
  // rewrite and re-mark (written answers): practice only, it doesn't change the review schedule or mastery
  const [rewriting, setRewriting] = useState(false);
  const [rewriteText, setRewriteText] = useState('');
  const [rewrites, setRewrites] = useState(0);
  // options are reshuffled each time it comes round again (fixed while this card is up)
  const [opts] = useState(() => optionOrder(item, item.seenCount));
  const [order, setOrder] = useState<string[]>(item.type === 'order' ? (review ? parseOr(review.attempt.response, []) : initialOrder(item, item.seenCount)) : []);
  const [confidence, setConfidence] = useState<Confidence>(2);
  const [attempt, setAttempt] = useState<Attempt | null>(review?.attempt ?? null);
  const [mark, setMark] = useState<MarkDetail | null>(review?.mark ?? null);
  const [markNote, setMarkNote] = useState('');
  const [ticks, setTicks] = useState<boolean[]>(item.rubric.map(() => false));
  const shownAt = useRef(Date.now());
  const hintedRef = useRef(false);
  // add to your last answer: a recent AI-marked essay that wasn't a First is shown, and you write only what was missing
  const [base, setBase] = useState<Attempt | null>(null);
  const [fresh, setFresh] = useState(false);
  const [addedTo, setAddedTo] = useState<Attempt | null>(null);
  useEffect(() => {
    if (item.type !== 'short' || props.noAddOn) return;
    void db().then((d) => d.getAllFromIndex('attempts', 'byItem', item.id)).then((all) => setBase(addOnBase(all, item, Date.now())));
  }, []);
  const addOn = base && !fresh ? base : null;
  // spot the mistake: every other time, a fill-the-gap shows its sentence with a wrong term in the gap (undefined = still choosing it)
  const [spot, setSpot] = useState<string | null | undefined>(() => (!review && isSpotTurn(item) ? undefined : null));
  useEffect(() => {
    if (spot === undefined) byModule('items', item.moduleId).then((all) => setSpot(spotFiller(item, all)), () => setSpot(null));
  }, []);
  const spotting = !!spot && phase === 'answer';

  // Colour by learning stage: calm while retrieving, outcome-coloured feedback.
  useEffect(() => {
    document.body.dataset.stage =
      phase === 'feedback' && mark
        ? mark.exam ? (mark.exam.cls === 'first' ? 'correct' : mark.exam.cls === '2:1' ? 'partial' : 'miss')
          : mark.score >= 0.99 ? 'correct' : mark.score >= 0.5 ? 'partial' : 'miss'
        : 'retrieve';
  }, [phase, mark]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const responseString = (): string | null => {
    if (item.type === 'mcq') return choice === null ? null : String(choice);
    if (item.type === 'order') return JSON.stringify(order);
    if (item.type === 'multi') return picks.length ? JSON.stringify([...picks].sort()) : null;
    if (item.type === 'short' && !text.trim() && drawing) return '(diagram only)';
    if (addOn) return text.trim() ? addOn.response + '\n\n' + text.trim() : null;
    return text.trim() ? text.trim() : null;
  };

  const finishAttempt = async (resp: string, conf: Confidence, m: MarkDetail) => {
    draft.del('draft:' + item.id);
    draft.del('draw:' + item.id);
    const a = await recordAttempt(props.ctx, item, resp, conf, m, Date.now() - shownAt.current, hintedRef.current || !!props.looked);
    setAddedTo(addOn);
    setAttempt(a);
    setMark(m);
    setPhase('feedback');
    props.onAnswered(a, m);
    return a;
  };

  // a written answer starts marking when you press Enter, so it's usually ready by the time you've said how sure you are;
  // `first` is the marks and feedback as soon as they're written, `full` adds the checklist and model answer
  type Early = { key: string; first: Promise<MarkDetail>; full: Promise<{ mark: MarkDetail; check?: Promise<MarkDetail | null> }>; done?: boolean };
  const early = useRef<Early | null>(null);
  const markEarly = (resp: string) => {
    const key = `${item.id}\u0000${resp}\u0000${drawing ?? ''}`;
    if (early.current?.key !== key) {
      let show!: (m: MarkDetail) => void;
      const shown = new Promise<MarkDetail>((r) => { show = r; });
      const full = markShortFast(item, resp, drawing ?? undefined, addOn ? { before: addOn.response, beforeExam: addOn.mark.exam!, beforeGaps: addOn.mark.firstGaps } : undefined, undefined, show);
      const e: Early = { key, first: Promise.race([shown, full.then((r) => r.mark)]), full };
      full.then(() => { e.done = true; }, () => {}); // a failure is handled when you submit
      e.first.catch(() => {});
      early.current = e;
    }
    return early.current;
  };
  // what is still on its way after the mark is shown: the rest of the reply, or a stronger marker's check
  const [pending, setPending] = useState<'' | 'rest' | 'check'>('');
  const [checkedFrom, setCheckedFrom] = useState<MarkDetail | null>(null);

  const submit = async (conf: Confidence, skipped = false) => {
    setConfidence(conf);
    const resp = skipped ? '' : responseString();
    if (resp === null) return;
    if (skipped) return finishAttempt('', 1, { by: 'auto', score: 0, reasoning: "You chose \"I don't know\" — trying first still helps you learn the answer." });
    if (item.type === 'mcq') return finishAttempt(item.options[Number(resp)], conf, markMcq(item, Number(resp)));
    if (item.type === 'multi') return finishAttempt(picks.map((i) => item.options[i]).join('; '), conf, markMulti(item, picks));
    if (item.type === 'number') return finishAttempt(resp, conf, markNumber(item, resp));
    if (item.type === 'cloze') {
      const local = markCloze(item, resp);
      if (local.score >= 1 || !(await aiStatus()).ready) return finishAttempt(resp, conf, local);
      // not the expected word: a tutor checks whether it's a correct synonym (and explains if not)
      setPhase('marking');
      try {
        const r = await reviewAnswer(item, resp, item.answer);
        return finishAttempt(resp, conf, r.acceptable
          ? { by: 'ai', score: 1, reasoning: `Accepted: ${r.explanation}` }
          : local);
      } catch {
        return finishAttempt(resp, conf, local);
      }
    }
    if (item.type === 'order') return finishAttempt(resp, conf, markOrder(item, order));
    if (addOn) hintedRef.current = true; // weaker evidence: part of the answer was already written
    setPhase('marking');
    const e = markEarly(resp);
    let a: Attempt;
    try {
      a = await finishAttempt(resp, conf, await e.first);
    } catch (err) {
      setMarkNote(err instanceof AiUnavailableError ? `AI marking unavailable (${err.message}) — mark yourself against the rubric.` : 'AI marking failed — mark yourself against the rubric.');
      setPhase('selfmark');
      return;
    }
    const upgrade = async (m: MarkDetail) => { a = await applyRemark(a, m); setAttempt(a); setMark(m); };
    if (!e.done) setPending('rest');
    try {
      const r = await e.full;
      if (r.mark !== a.mark) await upgrade(r.mark); // same marks, now with the checklist and model answer
      if (!r.check) return;
      setPending('check');
      const c = await r.check;
      if (c && (c.score !== r.mark.score || c.exam?.cls !== r.mark.exam?.cls || c.exam?.pct !== r.mark.exam?.pct)) {
        await upgrade(c);
        setCheckedFrom(r.mark);
        props.onXp();
      }
    } catch {
      // the rest of the reply failed: the marks and feedback already shown stay
    } finally {
      setPending('');
    }
  };

  // Keyboard: Enter (once there is an answer) moves to "how sure are you?", where 1–4 submits with that
  // confidence and Esc goes back to the answer. Before that, A–D or 1–4 pick a multiple-choice option
  // (Shift+Enter is a new line in a written answer). After the feedback, Enter goes on to the next question.
  const [confirming, setConfirming] = useState(false);
  const confRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!confirming) return;
    confRef.current?.focus(); // off the answer box, so 1–4 aren't typed into it
    confRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [confirming]);
  const shownFeedbackAt = useRef(0);
  useEffect(() => {
    if (phase === 'feedback') shownFeedbackAt.current = Date.now();
  }, [phase]);
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    // keys belong to the help chat, shortcuts, or the lesson steps you went back to (this card is hidden then)
    if (el?.closest('.help-panel, .calc, .drawpad') || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.lesson-peek')) return;
    const typing = !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT');
    if (phase === 'answer') {
      if (confirming) {
        if (/^[1-4]$/.test(e.key) && !typing) {
          e.preventDefault();
          setConfirming(false);
          void submit(Number(e.key) as Confidence);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setConfirming(false);
          (document.querySelector('.q-card input, .q-card textarea, .q-card .opt.sel') as HTMLElement | null)?.focus();
          return;
        }
        if (!typing) return; // e.g. Enter on a focused confidence button clicks that button
        setConfirming(false); // you clicked back into the answer: editing again
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.repeat) {
        if (el?.tagName === 'TEXTAREA' && el !== document.querySelector('.q-card textarea')) return;
        // a focused button other than an option (a confidence button, "I don't know") keeps its own Enter
        if (el?.tagName === 'BUTTON' && !el.classList.contains('opt') && !el.classList.contains('mv')) return;
        if (responseString() === null) return;
        e.preventDefault(); // also stops a focused option clicking again
        setConfirming(true);
        if (item.type === 'short') void markEarly(responseString()!);
        return;
      }
      if ((item.type === 'mcq' || item.type === 'multi') && !typing) {
        const k = /^[1-6]$/.test(e.key) ? Number(e.key) - 1 : /^[a-fA-F]$/.test(e.key) ? e.key.toLowerCase().charCodeAt(0) - 97 : -1;
        if (k < 0 || k >= item.options.length) return;
        const oi = opts[k];
        if (item.type === 'mcq') setChoice(oi);
        else setPicks((p) => (p.includes(oi) ? p.filter((x) => x !== oi) : [...p, oi]));
      }
    } else if (phase === 'feedback' && !rewriting && e.key === 'Enter' && !e.repeat && !typing && Date.now() - shownFeedbackAt.current > 500) {
      // a focused button (e.g. "Dispute this mark") keeps its own Enter; the Next button is handled here, once
      if (el?.tagName === 'BUTTON' && !el.classList.contains('big')) return;
      e.preventDefault();
      props.onNext();
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  return (
    <>
      <div class="card q-card paper mod-edge" style={edgeStyle}>
        <div class="row small">
          {edgeStyle
            ? <span class="row small cross-link" role="group" aria-label="Links between modules">{item.crossLink!.map((name, i) => <>{i > 0 && <Icon name="link" size={12} aria-label="links" />}<ModTag short={name} /></>)}</span>
            : <ModTag short={short} />}
          <span class="tag">{spot ? 'Spot the mistake' : TYPE_LABEL[item.type]}</span>
          {props.tags?.map((t) => <span key={t.text} class={'tag ' + (t.cls ?? '')}>{t.icon && <><Icon name={t.icon} size={12} />{' '}</>}{t.text}</span>)}
          {item.transfer && <span class="tag warn">new scenario</span>}
          {item.paper && <span class="tag ok"><Icon name="doc" size={12} /> {item.paper.label}</span>}
          {item.evidence && <span class="tag ok"><Icon name="flask" size={12} /> evidence to cite</span>}
          {!edgeStyle && item.crossLink && <span class="tag ok"><Icon name="link" size={12} /> {item.crossLink.join(' ↔ ')}</span>}
          {item.seenCount === 0 && phase === 'answer' && <span class="tag ok">new</span>}
        </div>
        {spotting
          ? <SpotMistake prompt={item.prompt} filler={spot!} value={text} onChange={setText} onRevealed={() => { hintedRef.current = true; }} />
          : spot !== undefined && <div class="prompt">{item.prompt}{item.diagram && <span class="diagram-ask"> (include a diagram)</span>}</div>}
        <div class="ilo-line">
          {item.iloIds.map((id) => <span key={id}><Icon name="target" size={12} /> <b>{id}</b> {ilos.get(id)?.text}</span>)}
        </div>
        {item.guide && <div class="q-guide">{item.guide}</div>}
        {item.data && <DataView d={item.data} />}
        {(item.data || item.type === 'number') && <Calc key={item.id} />}
        {item.paper?.figs.map((f) => <PaperFigure key={f} paperId={item.paper!.id} ref_={f} />)}

        {phase === 'answer' && (
          <>
            {item.type === 'mcq' && <McqInput item={item} value={choice} onChange={setChoice} order={opts} />}
            {item.type === 'cloze' && spot === null && <ClozeInput value={text} onChange={setText} onEnter={() => {}} />}
            {item.type === 'short' && (item.diagram ? (
              <div class="answer-split">
                <ShortInput value={text} onChange={setText} />
                <DrawPad ask={item.diagram.ask} onChange={setDrawing} draftKey={'draw:' + item.id} />
              </div>
            ) : addOn ? (
              <div class="stack">
                <div class="small"><b>Your last answer</b> <span class="muted">· {examText(addOn.mark.exam!)}. Add only what was missing.</span></div>
                <div class="prev-answer small">{addOn.response}</div>
                <ShortInput value={text} onChange={setText} placeholder="Add what was missing…" />
                <div><button class="btn ghost sm" onClick={() => { setFresh(true); setConfirming(false); }}>Write it fresh instead</button></div>
              </div>
            ) : <ShortInput value={text} onChange={setText} />)}
            {item.type === 'order' && <OrderInput order={order} onChange={setOrder} />}
            {item.type === 'multi' && <MultiInput item={item} value={picks} onChange={setPicks} order={opts} />}
            {item.type === 'number' && <NumberInput value={text} onChange={setText} />}
            <div class="conf-label" aria-live="polite">{confirming ? <>How sure are you? <kbd>1</kbd>–<kbd>4</kbd> · <kbd>Esc</kbd> to edit</> : <>How sure are you? <kbd>Enter</kbd>, then <kbd>1</kbd>–<kbd>4</kbd>{item.type === 'short' ? ' · Shift+Enter for a new line' : item.type === 'multi' ? ' · wrong ticks cost a mark, like the exam' : ''}</>}</div>
            <div class={'conf' + (confirming ? ' confirming' : '')} ref={confRef} tabIndex={-1} role="group" aria-label="How sure are you?">
              {([1, 2, 3, 4] as Confidence[]).map((c) => (
                <button key={c} disabled={responseString() === null} onClick={() => submit(c)}>
                  {confirming && <kbd class="ck">{c}</kbd>}
                  {CONF_LABEL[c]}
                  <small>{['~25%', '~50%', '~75%', '~95%'][c - 1]}</small>
                </button>
              ))}
            </div>
            {!addOn && <button class="btn ghost sm" style={{ marginTop: '6px' }} onClick={() => submit(1, true)}>I don't know — show me</button>}
          </>
        )}

        {phase === 'marking' && <div class="center muted small"><Spinner />{item.type === 'cloze' ? 'Checking whether your word means the same…' : 'Marking your answer…'}</div>}

        {phase === 'selfmark' && (
          <SelfMark item={item} answer={text} note={markNote} ticks={ticks} setTicks={setTicks}
            onDone={() => finishAttempt(text.trim(), confidence, selfMark(item, ticks))} />
        )}

        {phase === 'feedback' && mark && attempt && (rewriting ? (
          <Rewrite item={item} ctx={props.ctx} prev={{ exam: mark.exam, firstGaps: mark.firstGaps }} onCancel={() => setRewriting(false)}
            onMarked={(m, d, t) => { setMark(m); setRewriteText(t); setDrawing(d); setRewrites((n) => n + 1); setRewriting(false); props.onXp(); }} />
        ) : (<>
          {addedTo?.mark.exam && rewrites === 0 && <div class="small muted">Last time {examText(addedTo.mark.exam)} → now {mark.exam ? `${examText(mark.exam)} (${mark.exam.pct >= addedTo.mark.exam.pct ? '+' : ''}${mark.exam.pct - addedTo.mark.exam.pct})` : `${Math.round(mark.score * 100)}%`}</div>}
          {pending && <div class="small muted"><Spinner /> {pending === 'rest' ? 'Writing the checklist and model answer…' : 'A stronger marker is double-checking this mark…'}</div>}
          {checkedFrom && rewrites === 0 && <div class="small notice">A stronger marker checked this and changed it from {checkedFrom.exam ? examText(checkedFrom.exam) : `${Math.round(checkedFrom.score * 100)}%`} to {mark.exam ? examText(mark.exam) : `${Math.round(mark.score * 100)}%`}. The new mark is the one that counts.{mark.changeReason && <> <b>Why:</b> {mark.changeReason}</>}</div>}
          <Feedback key={rewrites} item={item} mark={mark} attempt={rewrites > 0 ? { ...attempt, response: rewriteText } : attempt} order={order} opts={opts} choice={choice} picks={picks} drawing={drawing} ctx={props.ctx} onNext={props.onNext} onXp={props.onXp} nextLabel={props.nextLabel}
            practice={rewrites > 0} onRewrite={item.type === 'short' && mark.by === 'ai' && !pending ? () => setRewriting(true) : undefined} />
        </>))}
      </div>
      <div class="lesson-step-tools"><HelpChat
        item={item}
        ilo={ilos.get(item.iloIds[0])}
        answered={phase === 'feedback'}
        studentAnswer={attempt?.response ?? ''}
        correctAnswer={correctTextOf(item)}
        onUsedBeforeAnswer={() => { hintedRef.current = true; }}
        compact
      /></div>
    </>
  );
}

/** The model diagram, with a pop-out box (drawn on the page, like DrawPad's, so the card's transform doesn't trap it). */
function ModelDiagram(props: { svg: string; alt: string }) {
  const [full, setFull] = useState(false);
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(props.svg);
  useEffect(() => {
    if (!full) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [full]);
  return (<>
    <img class="model-drawing" src={src} alt={props.alt} />
    <button class="btn ghost sm" onClick={() => setFull(true)}><Icon name="expand" size={13} /> Make bigger</button>
    {full && createPortal(
      <div class="modal-back popout" onPointerDown={(e) => { if (e.target === e.currentTarget) setFull(false); }}>
        <div class="model-pop" role="dialog" aria-modal="true" aria-label="Model diagram, bigger">
          <div class="model-pop-bar"><button class="btn ghost sm" onClick={() => setFull(false)}><Icon name="close" size={13} /> Done</button></div>
          <img src={src} alt={props.alt} />
        </div>
      </div>,
      document.body,
    )}
  </>);
}

function SelfMark(props: { item: Item; answer: string; note: string; ticks: boolean[]; setTicks: (t: boolean[]) => void; onDone: () => void }) {
  const { item } = props;
  return (
    <div class="stack">
      <div class="notice small">{props.note}</div>
      <div class="small"><b>Your answer:</b> {props.answer}</div>
      <div class="small"><b>Model answer:</b> {item.answer}</div>
      <div class="small"><b>Tick each point your answer made:</b></div>
      {item.rubric.map((r, i) => (
        <label class="row small" key={i}>
          <input type="checkbox" checked={props.ticks[i]} onChange={(e) => {
            const t = [...props.ticks];
            t[i] = e.currentTarget.checked;
            props.setTicks(t);
          }} />
          {r.point}
        </label>
      ))}
      <button class="btn primary" onClick={props.onDone}>Save self-mark</button>
    </div>
  );
}

function verdict(score: number, seed: number) {
  if (score >= 0.99) return { cls: 'ok', txt: praise(seed) };
  if (score >= 0.5) return { cls: 'part', txt: `Partly right (${Math.round(score * 100)}%)` };
  return { cls: 'bad', txt: score > 0 ? `Not quite (${Math.round(score * 100)}%)` : 'Not this time' };
}

/** "2:1 · 64%", no praise */
/** a stored answer that isn't JSON (a skipped order question is '') falls back */
const parseOr = <T,>(s: string, fallback: T): T => { try { return JSON.parse(s); } catch { return fallback; } };

const examText = (e: NonNullable<MarkDetail['exam']>) => `${e.cls === 'first' ? 'First' : e.cls === 'fail' ? 'Fail' : e.cls === 'third' ? 'Third' : e.cls} · ${e.pct}%`;

/** 3+ mark written answers: the class and exam mark ("2:1 · 68%"); 100% only for a first. */
function examVerdict(e: NonNullable<MarkDetail['exam']>, seed: number) {
  const name = e.cls === 'first' ? 'First' : e.cls === 'fail' ? 'Fail' : e.cls === 'third' ? 'Third' : e.cls;
  if (e.cls === 'first') return { cls: 'ok', txt: `${praise(seed)} First · ${e.pct}%` };
  if (e.cls === '2:1') return { cls: 'part', txt: `${name} · ${e.pct}%` };
  return { cls: 'bad', txt: `${name} · ${e.pct}%` };
}

/** Rewrite a written answer from memory (feedback and model answer hidden) and have it marked again: practice only. */
function Rewrite({ item, ctx, prev, onCancel, onMarked }: { item: Item; ctx: SessionCtx; prev: { exam?: MarkDetail['exam']; firstGaps?: string[] }; onCancel: () => void; onMarked: (m: MarkDetail, drawing: string | null, text: string) => void }) {
  const [text, setText] = useState('');
  const [drawing, setDrawing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async () => {
    setBusy(true);
    setErr('');
    try {
      const m = await markShortAI(item, text.trim() || '(diagram only)', drawing ?? undefined, undefined, prev);
      await recordElaboration(ctx, item, text.trim(), m.score);
      onMarked(m, drawing, text.trim());
    } catch (e) {
      setErr(e instanceof AiUnavailableError ? `Couldn't mark it: ${e.message}` : "Couldn't mark it just now.");
      setBusy(false);
    }
  };
  useEffect(() => (document.querySelector('.rewrite textarea') as HTMLElement | null)?.focus(), []);
  return (
    <div class="stack rewrite">
      <div class="small"><b><Icon name="pencil" size={14} /> Rewrite it from memory.</b> <span class="muted">Practice only: it's marked, but doesn't change when this question comes back.</span></div>
      {item.diagram ? (
        <div class="answer-split">
          <ShortInput value={text} onChange={setText} />
          <DrawPad ask={item.diagram.ask} onChange={setDrawing} />
        </div>
      ) : <ShortInput value={text} onChange={setText} />}
      {busy && <div class="small muted"><Spinner /> Marking your rewrite…</div>}
      {err && <div class="small notice">{err}</div>}
      <div class="row">
        <button class="btn primary" disabled={busy || (!text.trim() && !drawing)} onClick={submit}>Mark my rewrite</button>
        <button class="btn ghost" disabled={busy} onClick={onCancel}>Back to the feedback</button>
      </div>
    </div>
  );
}

function Feedback(props: { item: Item; mark: MarkDetail; attempt: Attempt; order: string[]; opts: number[]; choice: number | null; picks: number[]; drawing: string | null; ctx: SessionCtx; onNext: () => void; onXp: () => void; nextLabel?: string; practice?: boolean; onRewrite?: () => void }) {
  const { item, mark, attempt } = props;
  const xp = xpForAttempt(attempt);
  const [disputing, setDisputing] = useState(false);
  const [reason, setReason] = useState('');
  const [disputed, setDisputed] = useState(false);
  const [remark, setRemark] = useState<{ busy: boolean; before: number; after?: MarkDetail; failed?: boolean } | null>(null);
  const now = remark?.after ?? mark; // the mark that counts, after any re-mark
  const v = now.exam ? examVerdict(now.exam, attempt.at) : verdict(now.score, attempt.at);
  const dispute = async () => {
    await disputeMark(attempt, reason.trim());
    setDisputed(true);
    setDisputing(false);
    // written answers marked by AI: a stronger marker looks again, reading your reason (about 0.5p)
    if (item.type !== 'short' || mark.by !== 'ai') return;
    setRemark({ busy: true, before: mark.score });
    try {
      const m = await remarkShortAI(item, attempt.response, reason.trim(), props.drawing ?? undefined);
      await applyRemark(attempt, m);
      setRemark({ busy: false, before: mark.score, after: m });
    } catch {
      setRemark({ busy: false, before: mark.score, failed: true });
    }
  };
  // stored distractorWhy/explanation already cover MCQ-style answers (fuller one on request); cloze review doubles as the synonym check and is cached
  const mode = explainMode(item.type, mark.score);
  const [detail, setDetail] = useState<ReviewOut | null>(null);
  const [detailBusy, setDetailBusy] = useState(mode === 'auto');
  const [detailFailed, setDetailFailed] = useState(false);
  const [elab, setElab] = useState('');
  const [elabShown, setElabShown] = useState(false);
  const [elabDone, setElabDone] = useState(false);
  const showElab = !!item.elaborationPrompt && (item.level >= 2 || (props.ctx?.served.length ?? 0) % 3 === 0);

  const correctText = correctTextOf(item);

  const cur = useRef(''); // the item+attempt on screen, so a late reply for a previous one is ignored
  const fetchDetail = () => {
    const id = cur.current;
    setDetailBusy(true);
    setDetailFailed(false);
    void reviewAnswer(item, attempt.response, correctText)
      .then((r) => cur.current === id && setDetail(r))
      .catch(() => cur.current === id && setDetailFailed(true)) // offline or over the limit: the question's own explanation stays
      .finally(() => cur.current === id && setDetailBusy(false));
  };
  useEffect(() => {
    cur.current = item.id + attempt.id;
    setDetail(null);
    setDetailFailed(false);
    setDetailBusy(false);
    if (mode === 'auto') fetchDetail();
    return () => { cur.current = ''; };
  }, [item.id, attempt.id]);

  return (
    <div class="stack">
      <div class={'verdict ' + v.cls}>{v.txt}{item.type === 'short' && now.by === 'ai' && now.marks && ` · ${now.marks.got}/${now.marks.of} marks`}{!props.practice && <span class="xp-chip" title={xp.parts.map((p) => `${p.label} +${p.xp}`).join(' · ')}>+{xp.total} XP</span>}</div>
      {attempt.hinted && <div class="small muted"><Icon name="sparkle" size={13} /> You had some help before answering, so this counts as half evidence and comes back a little sooner.</div>}

      {!props.practice && attempt.confidence >= 3 && now.score < 0.5 && (
        <div class="small muted">You said “{CONF_LABEL[attempt.confidence]}”, so this one is worth fixing. It comes back soon.</div>
      )}
      {!props.practice && attempt.confidence <= 2 && now.score >= 0.99 && attempt.response && (
        <div class="small muted">Right, though you weren't sure. Spaced reviews will firm this up.</div>
      )}

      {item.type === 'mcq' && (
        <div>
          {props.opts.map((oi, k) => (
            <div key={oi} class={'opt' + (oi === item.correctIndex ? ' right' : oi === props.choice ? ' wrong' : '')}>
              <span class="letter">{String.fromCharCode(65 + k)}</span>{item.options[oi]}
              {(oi === item.correctIndex || oi === props.choice) && <span class="res"><Icon name={oi === item.correctIndex ? 'check' : 'close'} size={18} /></span>}
              {(oi === item.correctIndex || oi === props.choice) && <span class="why">{item.distractorWhy[oi]}</span>}
            </div>
          ))}
          <details class="small muted"><summary>Why the others are wrong</summary>
            <ul>{props.opts.filter((oi) => oi !== item.correctIndex && oi !== props.choice).map((oi) => <li key={oi}><b>{item.options[oi]}:</b> {item.distractorWhy[oi]}</li>)}</ul>
          </details>
        </div>
      )}
      {item.type === 'multi' && (
        <div>
          <div class="small muted">{mark.reasoning}</div>
          {props.opts.map((oi, k) => {
            const right = (item.correctIndices ?? []).includes(oi);
            const picked = props.picks.includes(oi);
            return (
              <div key={oi} class={'opt' + (right ? ' right' : picked ? ' wrong' : '')}>
                <span class="letter">{picked ? '✓' : String.fromCharCode(65 + k)}</span>{item.options[oi]}
                {right && !picked && <span class="tag warn">missed</span>}
                {(right || picked) && <span class="res"><Icon name={right ? 'check' : 'close'} size={18} /></span>}
                <span class="why">{item.distractorWhy[oi]}</span>
              </div>
            );
          })}
        </div>
      )}
      {item.type === 'number' && (
        <div class="small">You wrote: <b>{attempt.response || '—'}</b> · Answer: <b>{item.answer}</b>{mark.score < 0.99 && attempt.response && <div class="muted">{mark.reasoning}</div>}</div>
      )}
      {item.type === 'cloze' && (
        <div class="small">You wrote: <b>{attempt.response || '—'}</b> · Expected: <b>{item.answer}</b>{mark.reasoning && <div class="muted">{mark.reasoning}</div>}</div>
      )}
      {item.type === 'order' && (
        <div>
          <div class="small muted">Your order (green = in the right place):</div>
          <OrderInput order={props.order} onChange={() => {}} result={item.steps} />
          <div class="small" style={{ marginTop: '6px' }}><b>Correct order:</b></div>
          <ol class="small">{item.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        </div>
      )}
      {item.type === 'short' && (() => {
        const ai = mark.by === 'ai';
        const points = (
          <ul class="rubric">
            {(mark.points ?? item.rubric.map((r) => ({ point: r.point, awarded: false, reasoning: '' }))).map((p, i) => (
              <li key={i}>
                <span class={p.awarded ? 'yes' : 'no'}><Icon name={p.awarded ? 'check' : 'close'} size={14} /></span> {p.point}
                {p.reasoning && ai && <div class="muted">{p.reasoning}</div>}
              </li>
            ))}
          </ul>
        );
        const missed = (mark.points ?? []).filter((p) => !p.awarded);
        const model = <div><b>{mark.modelAnswer ? 'Model answer (100%):' : 'Model answer:'}</b> {mark.modelAnswer ?? item.answer}</div>;
        return (<>
          <div class="small stack">
            <div><b>Your answer:</b> {attempt.response || '—'}</div>
            {item.diagram && (
              <div><div class="small muted">Your diagram</div>{props.drawing ? <img class="your-drawing" src={props.drawing} alt="Your drawing" /> : <div class="small muted">None drawn</div>}</div>
            )}
          </div>
          {mark.feedback && (
            <div class="detail-why"><b>{mark.score >= 0.99 ? 'Tutor:' : 'Tutor feedback:'}</b> {mark.feedback}
              {mark.firstGaps?.length && (mark.exam?.pct ?? 0) < 90 ? <div class="next-level"><b>{mark.exam?.cls === 'first' ? 'To reach 80%+:' : 'For a first:'}</b><ul>{mark.firstGaps.map((g, i) => <li key={i}>{g}</li>)}</ul></div>
                : !mark.firstGaps?.length && mark.nextLevel && <div class="next-level"><b>For a first:</b> {mark.nextLevel}</div>}
            </div>
          )}
          {ai && !!missed.length && <div><b>What you missed</b><ul class="rubric">{missed.map((p, i) => <li key={i}><span class="no"><Icon name="close" size={14} /></span> {p.point}</li>)}</ul></div>}
          <details class="next-level" open={!ai}><summary>{item.diagram ? 'Model answer and diagram' : 'Model answer'}</summary>{!ai && <div><b>What the marker looked for</b> <span class="tag warn">self-marked</span></div>}{points}{model}{item.diagram && <div><div class="small muted">Model diagram</div>{item.diagram.svg ? <ModelDiagram svg={item.diagram.svg} alt={item.diagram.ask} /> : <Visual v={item.diagram.model} />}<details class="small"><summary>Features it must show</summary><Visual v={item.diagram.model} /></details></div>}</details>
        </>);
      })()}

      {item.type === 'short' && mark.feedback ? null : detail ? (
        <div class="detail-why"><b>Why:</b> {detail.explanation}{toVisual(detail.diagram) && <Visual v={toVisual(detail.diagram)!} />}</div>
      ) : (
        <div><b>{item.type === 'number' ? 'Working:' : 'Why:'}</b> <span class={item.type === 'number' ? 'working' : ''}>{item.explanation}</span>{detailBusy && <span class="small muted"> <Spinner /> writing a fuller explanation…</span>}
          {mode === 'button' && !detailBusy && <div class="lesson-step-tools">{detailFailed && <span class="small muted">Couldn't get a fuller explanation right now. </span>}<button class="study-tool-button" onClick={fetchDetail}>{detailFailed ? 'Try again' : 'Explain more'}</button></div>}</div>
      )}
      {detail?.beyond_materials && <div class="beyond"><b>Beyond course materials:</b> {detail.beyond_materials}</div>}
      {!item.paper && <div class="lesson-step-tools"><SourceView item={item} /></div>}

      {item.beyondMaterials && (
        <div class="beyond"><b>Beyond course materials:</b> {item.beyondMaterials}</div>
      )}


      {showElab && !elabDone && (
        <div class="think">
          <div class="small"><b><Icon name="sparkle" size={14} /> Think it through</b> (optional, not marked)</div>
          <div style={{ margin: '6px 0' }}>{item.elaborationPrompt}</div>
          {!elabShown ? (
            <>
              <textarea style={{ minHeight: '70px' }} placeholder="Explain in a sentence or two…" value={elab} onInput={(e) => setElab(e.currentTarget.value)} />
              <button class="btn sm" style={{ marginTop: '6px' }} onClick={() => setElabShown(true)}>Compare with the lecture</button>
            </>
          ) : (
            <>
              <div class="source small">{item.elaborationAnswer}</div>
              <div class="small" style={{ marginTop: '6px' }}>How close were you?</div>
              <div class="row">
                {[['Missed it', 0], ['Partly', 0.5], ['Got it', 1]].map(([l, s]) => (
                  <button key={l as string} class="btn sm" onClick={async () => { await recordElaboration(props.ctx, item, elab, s as number); setElabDone(true); if (elab.trim()) toast('Thought it through <b>+5 XP</b>', 1600); props.onXp(); }}>{l}</button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {props.practice && <div class="small muted"><Icon name="pencil" size={13} /> This is your rewrite's mark (practice: it doesn't change your review schedule).</div>}
      <div class="row spread">
        {props.practice ? <span /> : !disputed ? (
          <button class="study-tool-button" onClick={() => setDisputing(!disputing)}>Dispute</button>
        ) : remark?.after ? <span /> : (
          <span class="small muted">Dispute logged. This answer doesn't count towards your mastery estimate.</span>
        )}
      </div>
      {disputing && !disputed && (
        <div class="stack">
          <textarea ref={(el) => { if (el && !reason) el.focus(); }} style={{ minHeight: '60px' }} placeholder="Why is the mark wrong? (e.g. my answer says the same thing in other words)" value={reason} onInput={(e) => setReason(e.currentTarget.value)} />
          <button class="btn sm" disabled={!reason.trim()} onClick={dispute}>{item.type === 'short' && mark.by === 'ai' ? 'Dispute and re-mark' : 'Log dispute'}</button>
        </div>
      )}

      {remark?.busy && <div class="small muted"><Spinner /> A stronger marker is looking at your answer again…</div>}
      {remark?.failed && <div class="small muted">Couldn't re-mark right now; your dispute is logged.</div>}
      {remark?.after && (
        <div class="detail-why">
          <b>Re-marked:</b> {Math.round(remark.before * 100)}% → <b>{remark.after.exam ? `${remark.after.exam.cls === 'first' ? 'First' : remark.after.exam.cls} · ${remark.after.exam.pct}%` : `${Math.round(remark.after.score * 100)}%`}</b>{remark.after.score > remark.before ? ' (mark raised)' : remark.after.score < remark.before ? ' (kept at the new mark)' : ' (unchanged)'}.
          {' '}{remark.after.changeReason && <><b>Why the mark changed:</b> {remark.after.changeReason} </>}{remark.after.feedback || remark.after.reasoning}
          <ul class="rubric">
            {(remark.after.points ?? []).map((p, i) => <li key={i}><span class={p.awarded ? 'yes' : 'no'}><Icon name={p.awarded ? 'check' : 'close'} size={14} /></span> {p.point}</li>)}
          </ul>
        </div>
      )}

      <div class="row q-feedback-actions">{props.onRewrite && <button class="btn ghost" onClick={props.onRewrite}><Icon name="pencil" size={14} /> Rewrite</button>}
      <button class="btn primary big" onClick={props.onNext}>{props.nextLabel ?? 'Next  →'}</button>
      </div>
    </div>
  );
}

