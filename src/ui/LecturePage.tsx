import { useEffect, useState } from 'preact/hooks';
import { db, byModule } from '../db';
import { sectionsOf } from '../learn/lectures';
import { fastSections, latestScores, lectureState, readToOf, shownSteps } from '../learn/progress';
import { fastPass } from '../plan/store';
import { maskLabel } from '../learn/buildUp';
import { normalise } from '../ingest/text';
import type { LearnSection } from '../types';
import { EmptyState } from './EmptyState';
import { TopBar, useLive } from './common';

export function LecturePage({ moduleId, lectureId }: { moduleId: string; lectureId: string }) {
  const data = useLive(async () => {
    const d = await db();
    const [lecture, stored, items, attempts, fast] = await Promise.all([d.get('lectures', lectureId), byModule('sections', moduleId), byModule('items', moduleId), byModule('attempts', moduleId), fastPass()]);
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const all = fast ? fastSections(stored, itemMap) : stored;
    return { lecture, sections: lecture ? sectionsOf(lecture, all) : [], all, items: itemMap, attempts };
  }, [moduleId, lectureId]);
  const [fill, setFill] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [round, setRound] = useState(0);
  const done = data?.lecture ? lectureState(data.lecture, data.sections, data.items, latestScores(data.attempts)).done : false;
  useEffect(() => { if (done) setFill(true); }, [data?.lecture?.id, done]);
  if (!data) return null;
  const L = data.lecture;
  if (!L) return <><TopBar title="Lecture on one page" back={`/m/${moduleId}`} /><div class="wrap"><div class="card">This lecture no longer exists. <a href={`#/m/${moduleId}`}>Back to the module</a></div></div></>;
  const missing = Math.max(0, L.iloIds.length - data.sections.length);
  const readCount = data.sections.reduce((n, s) => n + readToOf(s), 0);
  return <div class="has-doodles lecture-page"><TopBar title={`${L.number ? `L${L.number} · ` : ''}${L.title}`} back={`/m/${moduleId}`} /><div class="wrap">
    <div class="row spread"><h1>Lecture on one page</h1><div class="row"><button class={`btn sm${!fill ? ' primary' : ''}`} onClick={() => setFill(false)}>Outline</button><button class={`btn sm${fill ? ' primary' : ''}`} disabled={!readCount} onClick={() => setFill(true)}>Fill in from memory</button></div></div>
    <p class="small muted">Practice only: your answers are not recorded and do not affect progress.</p>
    {!readCount && <p class="small muted">Read some lesson steps first to practise filling them in.</p>}
    {!data.sections.some((s) => s.points.length) && <EmptyState icon="book" text="No sections have been written for this lecture yet." />}
    {data.sections.map((s, i) => s.points.length ? <LectureSection key={`${s.id}-${round}`} section={s} number={i + 1} fill={fill} showAll={showAll} /> : null)}
    {missing > 0 && <p class="small muted">{missing} section{missing === 1 ? ' is' : 's are'} not written yet.</p>}
    {readCount > 0 && <div class="row"><button class="btn sm" onClick={() => setShowAll(true)}>Show all</button><button class="btn sm ghost" onClick={() => { setShowAll(false); setFill(true); setRound(round + 1); }}>Start again</button></div>}
  </div></div>;
}

function LectureSection({ section, number, fill, showAll }: { section: LearnSection; number: number; fill: boolean; showAll: boolean }) {
  return <section class="card"><h2>{number}. {section.title}</h2><ol>{shownSteps(section).map(({ p, k }) => <LectureStep key={k} text={p.text} label={p.label || `Step ${k + 1}`} hidden={fill && !showAll && !!p.label && k < readToOf(section)} />)}</ol></section>;
}

/** Case, punctuation and simple plurals don't matter. */
const comparable = (s: string) => normalise(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean).map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)).join(' ');

function LectureStep({ text, label, hidden }: { text: string; label: string; hidden: boolean }) {
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState('');
  if (!hidden) return <li><b>{label}:</b> {text}</li>;
  const check = () => setResult(comparable(answer) === comparable(label) ? '✓ Got it' : `It was: ${label}`);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    check();
    const inputs = [...document.querySelectorAll<HTMLInputElement>('.lecture-page input')];
    inputs[inputs.indexOf(e.currentTarget as HTMLInputElement) + 1]?.focus();
  };
  return (
    <li>
      <label>
        {maskLabel(text, label)}
        <input type="text" placeholder="Name this step" value={answer} onInput={(e) => setAnswer(e.currentTarget.value)} onKeyDown={onKeyDown} />
      </label>
      <button class="btn sm" onClick={check}>Check</button>
      <span class="small" role="status"> {result}</span>
    </li>
  );
}
