/** Lecture Wrapped: swipe (or ← →) through a few cards about how the lecture went. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { lectureWrapped } from '../learn/wrapped';
import type { Attempt, Item, LearnSection, Lecture } from '../types';
import type { Guess, PredictRec } from '../learn/predict';

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function WrappedCards({ lecture, sections, items, attempts, prediction, guess }: { lecture: Lecture; sections: LearnSection[]; items: Map<string, Item>; attempts: Attempt[]; prediction?: PredictRec; guess?: Guess }) {
  const w = lectureWrapped(sections, items, attempts);
  const cards = [
    <>
      <div class="wr-big">🏁</div>
      <h3>L{lecture.number} · {lecture.title}</h3>
      <p>{w.sections} sections, {w.questions} questions, {w.answers} answers{w.minutes ? ` in about ${w.minutes} min` : ''}.</p>
      <p class="wr-stat">{pct(w.firstTry)} <span>right first time</span></p>
    </>,
    w.hardest && (
      <>
        <div class="wr-big">🧗</div>
        <h3>Your toughest step</h3>
        <p><b>{w.hardest.label}</b> <span class="muted">({w.hardest.section})</span></p>
        <p class="small">{w.hardest.text}</p>
        <p class="muted small">Missed {w.hardest.misses} time{w.hardest.misses === 1 ? '' : 's'} before it clicked. Expect it in recaps.</p>
      </>
    ),
    w.beaten && (
      <>
        <div class="wr-big">🥊</div>
        <h3>A mistake you beat</h3>
        <p class="small">{w.beaten.prompt}</p>
        <p class="small">You first said <s>{w.beaten.was.slice(0, 120)}</s></p>
        <p class="small">Now you know: <b>{w.beaten.answer.slice(0, 160)}</b></p>
      </>
    ),
    prediction && guess?.answers && (
      <>
        <div class="wr-big">🔮</div>
        <h3>Your prediction, before the lecture</h3>
        {prediction.questions.map((q, i) => guess.answers![i] ? (
          <div key={i} class="small" style={{ textAlign: 'left', margin: '8px 0' }}>
            <p><b>{q.prompt}</b></p>
            <p>You guessed: <i>{guess.answers![i]}</i></p>
            <p>The answer: {q.answer}</p>
          </div>
        ) : null)}
      </>
    ),
    w.answers >= 5 && (
      <>
        <div class="wr-big">🎯</div>
        <h3>How sure vs how right</h3>
        <p class="wr-stat">{pct(w.sure)} <span>sure on average</span></p>
        <p class="wr-stat">{pct(w.right)} <span>right</span></p>
        <p class="small muted">
          {w.sure - w.right > 0.1 ? 'A bit overconfident: slow down on the ones that feel easy.' : w.right - w.sure > 0.1 ? 'You know more than you think: trust yourself more.' : 'Well calibrated: your confidence is a good guide.'}
        </p>
      </>
    ),
  ].filter(Boolean);
  const [i, setI] = useState(0);
  const go = (d: number) => setI((x) => Math.max(0, Math.min(cards.length - 1, x + d)));
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [cards.length]);
  const startX = useRef<number | null>(null);
  return (
    <div class="card wrapped" aria-roledescription="carousel" aria-label="Lecture Wrapped"
      onPointerDown={(e) => (startX.current = e.clientX)}
      onPointerUp={(e) => { if (startX.current !== null && Math.abs(e.clientX - startX.current) > 40) go(e.clientX < startX.current ? 1 : -1); startX.current = null; }}>
      <div class="wr-card" key={i} aria-live="polite">{cards[i]}</div>
      <div class="row wr-nav">
        <button class="btn sm ghost" disabled={i === 0} onClick={() => go(-1)} aria-label="Previous card">◀</button>
        <span class="wr-dots">{cards.map((_, k) => <button key={k} class={'wr-dot' + (k === i ? ' on' : '')} aria-label={`Card ${k + 1}`} onClick={() => setI(k)} />)}</span>
        <button class="btn sm ghost" disabled={i === cards.length - 1} onClick={() => go(1)} aria-label="Next card">▶</button>
      </div>
    </div>
  );
}
