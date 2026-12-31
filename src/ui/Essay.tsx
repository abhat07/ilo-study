import { useEffect, useRef, useState } from 'preact/hooks';
import { db, notifyChange } from '../db';
import { AiUnavailableError } from '../ai/client';
import { classOf, coveragePct, CLASS_NAME, ESSAY_PASS, essayStatus, essayXp, loadEssays, loadQuestion, loadTries, type EssayQ, type EssayTry } from '../engine/essay';
import { disputeEssay, submitEssay, writeEssay } from '../learn/essays';
import { isDemo } from '../mode';
import { syncNow } from '../sync/sync';
import { animalFor, GOT_PREFIX, loadValley, savedRewards } from '../valley/state';
import { VALLEY_SHOWN } from '../valley/shown';
import type { Lecture } from '../types';
import { DataView } from './DataView';
import { Calc } from './Calc';
import { ask } from './Confirm';
import { Icon } from './Icon';
import { REVIEWS_IN_ANKI } from '../anki';
import { ShortInput } from './answers';
import { Spinner, TopBar, go, useLive } from './common';
import { MarkPoints } from './MarkPoints';
import { creditOf } from '../engine/marking';

const draftKey = (id: string, n: number, practice = false) => `ilo.essay:${id}:${n}${practice ? ':p' : ''}`;
type Draft = { answers: string[]; counts: boolean };
const readDraft = (key: string): Draft | undefined => { try { const x = localStorage.getItem(key); return x ? JSON.parse(x) as Draft : undefined; } catch { return undefined; } };
/** Nothing is kept until something is typed: a blank draft would hold on to a retry that was only looked at. */
const writeDraft = (key: string, value: Draft) => { try { if (value.answers.some((a) => a.trim())) localStorage.setItem(key, JSON.stringify(value)); else localStorage.removeItem(key); } catch { /* typing still works when storage is full or disabled */ } };
const gradeText = (pct: number) => `${pct < 40 ? 'Below a Third' : CLASS_NAME[classOf(pct)]} · ${pct}%`;
const animalsFor = async (lectureId: string) => (await savedRewards()).filter(([k]) => k.startsWith(GOT_PREFIX + 'essay') && k.endsWith(':' + lectureId)).map(([, r]) => (r.id && animalFor(r.id)?.name) || 'an animal, waiting for room');
const xpOf = async (lectureId: string, at: number) => essayXp(await loadTries(lectureId)).find((x) => x.at === at)?.xp ?? 0;
const NOT_WRITTEN = "Your Mac is writing this lecture's essay. It appears after its next run.";
const words = (s: string) => s.trim() ? s.trim().split(/\s+/).length : 0;

export function EssayButton({ lecture }: { lecture: Lecture }) {
  const state = useLive(async () => {
    const essays = await loadEssays(), rec = essays.recs.get(lecture.id), status = essayStatus(rec, essays.retry === lecture.id), n = rec?.tries ?? 0;
    let q = await loadQuestion(lecture.id, n);
    if (isDemo() && status === 'ready' && !q) { await writeEssay(lecture, n); q = await loadQuestion(lecture.id, n); }
    return { rec, status, q };
  }, [lecture.id]);
  if (!state) return null;
  const { rec, status, q } = state;
  if (status === 'wait') return <p class="small muted center">Below a 2:2 last time. You get one retry a day, picked at random: look in Coming next on Home. <button class="btn ghost sm" onClick={() => go(`/m/${lecture.moduleId}/l/${lecture.id}/essay`)}>See your essay</button></p>;
  if (status === 'done') return <p class="small muted center">Essay: {gradeText(rec!.best)} <button class="btn ghost sm" onClick={() => go(`/m/${lecture.moduleId}/l/${lecture.id}/essay`)}>See your essay</button></p>;
  if (!q) return <p class="small muted center">{NOT_WRITTEN}</p>;
  return <button class={'btn big' + (REVIEWS_IN_ANKI ? ' primary' : '')} style={{ marginTop: '8px' }} onClick={() => go(`/m/${lecture.moduleId}/l/${lecture.id}/essay`)}><Icon name="pen" size={16} /> Write the lecture essay: 10–15 minutes</button>;
}

export function Essay({ moduleId, lectureId }: { moduleId: string; lectureId: string }) {
  const [lecture, setLecture] = useState<Lecture>();
  const [q, setQ] = useState<EssayQ>();
  const [attempt, setAttempt] = useState<EssayTry>();
  const [answers, setAnswers] = useState<string[]>([]);
  const [counts, setCounts] = useState(true);
  const [phase, setPhase] = useState<'loading' | 'write' | 'marking' | 'result'>('loading');
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const [earnedXp, setEarnedXp] = useState(0);
  const [rewardNames, setRewardNames] = useState<string[]>([]);
  const [practiceMode, setPracticeMode] = useState(false);
  const busy = useRef(false);

  const refresh = async () => {
    const d = await db(), L = await d.get('lectures', lectureId);
    if (!L) { go(`/m/${moduleId}`); return; }
    setLecture(L);
    const state = await loadEssays(), rec = state.recs.get(lectureId), status = essayStatus(rec, state.retry === lectureId), n = rec?.tries ?? 0;
    if (isDemo() && status === 'ready' && !(await loadQuestion(lectureId, n))) await writeEssay(L, n);
    if (status === 'ready') {
      const question = await loadQuestion(lectureId, n);
      if (question) {
        const draft = readDraft(draftKey(lectureId, n));
        setQ(question); setAttempt(undefined); setCounts(draft?.counts ?? true); setPracticeMode(false); setAnswers(draft?.answers ?? question.parts.map(() => '')); setPhase('write');
        return;
      }
    }
    // a retry you had started keeps its place when the day changes
    const draft = readDraft(draftKey(lectureId, n)), resumed = status === 'wait' && draft?.counts ? await loadQuestion(lectureId, n) : undefined;
    if (draft && resumed) { setQ(resumed); setAttempt(undefined); setCounts(true); setPracticeMode(false); setAnswers(draft.answers); setPhase('write'); return; }
    const tries = (await loadTries(lectureId)).filter((t) => t.counts).sort((a, b) => b.at - a.at), latest = tries[0];
    if (latest) { setAttempt(latest); setEarnedXp(await xpOf(lectureId, latest.at)); setQ(await loadQuestion(lectureId, latest.n)); setAnswers(latest.answers); if (VALLEY_SHOWN) setRewardNames(await animalsFor(lectureId)); setPhase('result'); return; }
    setPhase('write');
  };
  useEffect(() => { void refresh().catch((e) => { setError(e instanceof Error ? e.message : String(e)); setPhase('write'); }); }, [lectureId]);
  useEffect(() => { if (phase !== 'write' || !q) return; writeDraft(draftKey(lectureId, q.n, practiceMode), { answers, counts }); }, [answers, counts, phase, q?.n, practiceMode]);

  const submit = async () => {
    if (!q || busy.current) return;
    busy.current = true;
    try {
      if (answers.some((a) => !a.trim()) && !(await ask({ title: 'Some parts are empty', body: 'Mark the essay with these parts blank?', confirm: 'Mark my essay' }))) return;
      setPhase('marking'); setError('');
      if (VALLEY_SHOWN) await loadValley();
      const t = await submitEssay(q, answers, counts);
      setEarnedXp(await xpOf(lectureId, t.at));
      if (VALLEY_SHOWN) try { await loadValley(); } catch (e) { console.warn(e); }
      try { localStorage.removeItem(draftKey(lectureId, q.n, practiceMode)); } catch { /* submitted essay is already saved */ }
      if (VALLEY_SHOWN) setRewardNames(await animalsFor(lectureId));
      notifyChange(); void syncNow('essay');
      setAttempt(t); setPhase('result');
    } catch (e) { setError(e instanceof AiUnavailableError ? e.message : e instanceof Error ? e.message : String(e)); setPhase('write'); }
    finally { busy.current = false; }
  };
  const dispute = async () => {
    if (!q || !attempt || !reason.trim() || busy.current || attempt.upd !== attempt.at) return;
    busy.current = true; setPhase('marking'); setError('');
    try { if (VALLEY_SHOWN) await loadValley(); const next = await disputeEssay(q, attempt, reason); if (VALLEY_SHOWN) try { await loadValley(); } catch (e) { console.warn(e); } setEarnedXp(await xpOf(lectureId, next.at)); if (VALLEY_SHOWN) setRewardNames(await animalsFor(lectureId)); notifyChange(); void syncNow('essay'); setAttempt(next); setReason(''); setPhase('result'); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); setPhase('result'); }
    finally { busy.current = false; }
  };
  const practice = async () => { if (!lecture || !q) return; const n = (await loadEssays()).recs.get(lectureId)?.tries ?? 0; const question = await loadQuestion(lectureId, n - 1); if (!question) return; const key = draftKey(lectureId, question.n, true), draft = readDraft(key); setQ(question); setAnswers(draft?.answers ?? question.parts.map(() => '')); setCounts(false); setPracticeMode(true); setAttempt(undefined); setPhase('write'); };
  const title = lecture ? `L${lecture.number} · ${lecture.title}` : 'Lecture essay';
  return <div><TopBar title={title} back={`/m/${moduleId}/l/${lectureId}`} study /><main class="wrap essay-page">
    {phase === 'loading' && <div class="center muted"><Spinner /></div>}
    {error && <p class="essay-error" role="alert">{error}</p>}
    {phase === 'write' && q && <>
      <h1>{q.title}</h1><p>{q.intro}</p>{q.data && <DataView d={q.data} />}
      {q.parts.map((p, i) => <section class="essay-part" key={i}><h2>({String.fromCharCode(97 + i)}) <span>{p.ask}</span></h2><div class="small muted">{p.weight}% · {words(answers[i] ?? '')} words</div><ShortInput value={answers[i] ?? ''} onChange={(v) => setAnswers((old) => old.map((x, j) => j === i ? v : x))} placeholder="Write your answer" /></section>)}
      {q.data && <Calc />}
      <details class="small muted"><summary>How the essay works</summary><p>{VALLEY_SHOWN ? 'Below 40: 20 XP. Third: 50 XP. 2:2: 100 XP. 2:1: 100 XP and an animal. First: 150 XP and a rare animal. High first (80+): 200 XP, a rare animal and a second animal. Below 2:2 comes back with a new question.' : 'Below 40: 20 XP. Third: 50 XP. 2:2: 100 XP. 2:1: 100 XP. First: 150 XP. High first (80+): 200 XP. Below 2:2 comes back with a new question.'}</p></details>
      {practiceMode && <p class="small muted">Practice: marked, but earns nothing</p>}
      <button class="btn primary big" disabled={!answers.some((a) => a.trim())} onClick={() => void submit()}>Mark my essay</button>
    </>}
    {phase === 'write' && !q && !error && <p class="muted center">{NOT_WRITTEN}</p>}
    {phase === 'marking' && <div class="center muted"><Spinner /> Marking your essay…</div>}
    {phase === 'result' && attempt && q && <>
      <h1>{gradeText(attempt.mark.pct)}</h1>
      <p class="small muted">{attempt.counts ? `Earned ${[`${earnedXp} XP`, ...(VALLEY_SHOWN ? rewardNames : [])].join(' · ')}.` : 'Practice: marked, but earns nothing.'}{attempt.counts && attempt.best < ESSAY_PASS && ' It comes back as a daily retry with a new question.'}{attempt.best > attempt.mark.pct && ` Your reward keeps the earlier, better mark (${attempt.best}%).`}</p>
      {attempt.mark.reply && <p class="essay-dispute-reply"><b>Your dispute:</b> {attempt.mark.reply}</p>}
      {q.parts.map((p, i) => {
        const part = attempt.mark.parts[i], pts = part?.points ?? [], got = pts.reduce((sum, point) => sum + (creditOf(point) === 'full' ? 1 : creditOf(point) === 'half' ? 0.5 : 0), 0);
        return <section class="essay-result-part" key={i}>
          <h2>({String.fromCharCode(97 + i)}) {got}/{pts.length} · {part?.pct ?? 0}%</h2>
          <p class="small muted essay-ask">{p.ask}</p>
          <MarkPoints points={pts} />
          {part?.error && <p class="essay-major"><b>Main error (−{coveragePct(got / Math.max(1, pts.length)) - part.pct}%):</b> {part.error}</p>}
          {part?.firstGap && <div class="first-gaps"><b>For a first:</b> {part.firstGap}</div>}
        </section>;
      })}
      <section class="essay-review"><b>Tutor review</b>{attempt.mark.feedback.split(/\n\s*\n/).filter(Boolean).map((part, i) => <p key={i}>{part}</p>)}{attempt.mark.parts.map((part, i) => part.comment && <p key={`legacy-${i}`}>{part.comment}</p>)}</section>
      {attempt.mark.gaps?.length ? <div class="first-gaps"><b>For a first:</b><ul>{attempt.mark.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul></div> : null}
      {q.parts.map((p, i) => <details class="essay-answer" key={i}><summary>({String.fromCharCode(97 + i)}) Your answer and model answer</summary><p><b>Your answer</b><br />{attempt.answers[i] || 'No answer'}</p><p><b>Model answer</b><br />{p.model}</p></details>)}
      {attempt.upd === attempt.at && <details class="essay-dispute"><summary>Dispute this mark</summary><textarea value={reason} onInput={(e) => setReason(e.currentTarget.value)} placeholder="What should the marker reconsider?" aria-label="Why the mark is wrong" /><button class="btn" disabled={!reason.trim()} onClick={() => void dispute()}>Look at it again</button></details>}
      <button class="btn" onClick={() => void practice()}>Practise it again</button>
    </>}
  </main></div>;
}
