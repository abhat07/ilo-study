import { useEffect, useRef, useState } from 'preact/hooks';
import { byModule, db } from '../db';
import { isMiss } from '../engine/essay';
import { correctTextOf } from '../engine/itemText';
import { pointOf } from '../learn/points';
import type { Attempt, Item } from '../types';
import { seededOrder } from './answers';
import { Highlighted } from './SourceView';

export function whatWentWrong(q: Item, a: Attempt): { ask: string; options: string[]; right: number } | null {
  if (q.type === 'mcq') {
    const chosen = q.options.findIndex((o) => o === a.response);
    if (chosen < 0 || chosen === q.correctIndex || !q.distractorWhy[chosen]?.trim()) return null;
    const entries = q.options.map((o, i) => ({ option: q.distractorWhy[i]?.trim(), i })).filter((x) => x.i !== q.correctIndex && !!x.option);
    const distinct = [...new Set(entries.map((x) => x.option!))];
    const rightText = q.distractorWhy[chosen]?.trim();
    if (distinct.length < 2 || !rightText || !distinct.includes(rightText)) return null;
    const order = seededOrder(distinct.length, a.id);
    const options = order.map((i) => distinct[i]);
    return { ask: 'Why is your answer wrong?', options, right: options.indexOf(rightText) };
  }
  const points = a.mark.points ?? [];
  const missing = points.find((p) => !p.awarded);
  const awarded = points.filter((p) => p.awarded).map((p) => p.point);
  if (!missing || !awarded.length) return null;
  const options = [missing.point, ...awarded.slice(0, 3)];
  const order = seededOrder(options.length, a.id);
  const shuffled = order.map((i) => options[i]);
  return { ask: 'Which of these was missing from your answer?', options: shuffled, right: shuffled.indexOf(missing.point) };
}

function responseText(q: Item, a: Attempt) {
  if (!a.response) return "I don't know";
  if (q.type !== 'order') return a.response;
  try { const parsed: unknown = JSON.parse(a.response); return Array.isArray(parsed) ? parsed.join(' → ') : a.response; } catch { return a.response; }
}

/** Before another go at a point you've missed 3 times in a row: what went wrong, say it from memory, check it. Free. */
export function FixIt({ item, onDone }: { item: Item; onDone: () => void }) {
  const [step, setStep] = useState(0); // 0 = loading
  const [miss, setMiss] = useState<{ q: Item; a: Attempt } | null>(null);
  const [passage, setPassage] = useState(item.source.quote);
  const [choice, setChoice] = useState<number | null>(null);
  const [recall, setRecall] = useState('');
  const card = useRef<HTMLDivElement>(null);
  // the answer box or the main button takes the focus; a choice is left alone, so Enter can't pick one by accident
  useEffect(() => { card.current?.querySelector<HTMLElement>('textarea, .btn.primary')?.focus(); }, [step, choice]);
  useEffect(() => {
    void (async () => {
      let found = false;
      try {
        const [items, attempts] = await Promise.all([byModule('items', item.moduleId), byModule('attempts', item.moduleId)]);
        const group = new Map(items.filter((q) => pointOf(q) === pointOf(item)).map((q) => [q.id, q]));
        const a = attempts.filter((x) => group.has(x.itemId) && isMiss(x)).sort((x, y) => y.at - x.at)[0];
        if (a) { setMiss({ q: group.get(a.itemId)!, a }); found = true; }
        const full = (await (await db()).get('chunks', item.source.chunkId))?.text ?? item.source.quote;
        const quote = item.source.quote.trim(), at = full.toLowerCase().indexOf(quote.toLowerCase());
        if (at >= 0) { // quote not in the passage: the quote alone is clearer than an arbitrary slice
          const from = Math.max(0, at - 300), to = Math.min(full.length, at + quote.length + 300);
          setPassage((from > 0 ? '… ' : '') + full.slice(from, to) + (to < full.length ? ' …' : ''));
        }
      } catch (e) {
        console.error(e); // the passage alone still helps: never block the question
      }
      setStep(found ? 1 : 3);
    })();
  }, []);
  if (!step) return null;
  const check = miss && whatWentWrong(miss.q, miss.a);
  const right = miss ? miss.a.mark.modelAnswer ?? correctTextOf(miss.q) : correctTextOf(item);
  const shown = !check || choice !== null;
  return (
    <div class="card fixit-card stack" ref={card}>
      <div class="small muted">Fix-it round · {step} of 3</div>
      {step === 1 && miss && <>
        <h3>What went wrong?</h3>
        <p class="small muted">You've missed this point a few times, so let's sort it out.</p>
        <div class="prompt">{miss.q.prompt}</div>
        <div class={shown ? 'diagram-compare' : ''}>
          <div><div class="small muted">You said</div>{responseText(miss.q, miss.a)}</div>
          {shown && <div><div class="small muted">Right answer</div>{right}</div>}
        </div>
        {check && <div role="group" aria-label={check.ask}>
          <p><b>{check.ask}</b></p>
          {check.options.map((o, i) => <button type="button" key={i} disabled={shown} onClick={() => setChoice(i)}
            class={'opt' + (!shown ? '' : i === check.right ? ' right' : i === choice ? ' wrong' : '')}>{o}</button>)}
        </div>}
        {shown && <>
          {check && <div class="small" aria-live="polite">{choice === check.right ? "Yes, that's it." : "Not quite: it's the green one."}</div>}
          {miss.q.explanation && <div class="small"><b>Why:</b> {miss.q.explanation}</div>}
          <div><button class="btn primary" onClick={() => setStep(2)}>Next: say it from memory</button></div>
        </>}
      </>}
      {step === 2 && miss && <>
        <h3>Say it from memory</h3>
        <div class="prompt">{miss.q.prompt}</div>
        <textarea aria-label="The right answer in your own words" placeholder="What's the right answer, and why?" value={recall} onInput={(e) => setRecall(e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) setStep(3); }} />
        <div class="row"><button class="btn primary" onClick={() => setStep(3)}>Check it against the lecture</button><span class="small muted">Not marked. Just for you.</span></div>
      </>}
      {step === 3 && <>
        <h3>Check it</h3>
        {recall.trim() && <div class="diagram-compare">
          <div><div class="small muted">You wrote</div>{recall}</div>
          <div><div class="small muted">Right answer</div>{right}</div>
        </div>}
        {item.paper ? !recall.trim() && <div>{right}</div> : <div class="passage small"><Highlighted text={passage} quote={item.source.quote} /></div>}
        <div><button class="btn primary" onClick={onDone}>Now try a question on it</button></div>
      </>}
    </div>
  );
}
