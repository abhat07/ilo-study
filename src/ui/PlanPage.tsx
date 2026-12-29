/** #/plan: exam countdown and the day-by-day plan, write-ahead and module-wide ILO cards. */
import { useState } from 'preact/hooks';
import { byModule } from '../db';
import { loadPlan } from '../plan/load';
import type { DayTask, Plan } from '../plan/plan';
import { joinSubtopics } from '../learn/points';
import { examDate, fastPass, fastPassOffered, learnByIso, moduleAims, setExamDate, setFastPass, setLearnBy } from '../plan/store';
import { planWriteAhead, writeAhead, writeAheadError, writeAheadProgress } from '../learn/writeAhead';
import { fmtMin } from '../learn/progress';
import { sortedModules } from '../db';
import { Bar, Spinner, go, useLive } from './common';
import { toast } from './fun';
import { settings } from '../settings';
import { ComputerLine, ComputerToday } from './Computer';
import { Icon } from './Icon';
import { EmptyState } from './EmptyState';
import { load as loadHome, ReviewForecast } from './HomeParts';
import { ModTag, themeFor, themeStyle, accentStrong } from './fun';
import { PageTitle } from './EmptyState';
import { REVIEWS_IN_ANKI, openHelper } from '../anki';

const fmtDate = (t: number, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(t).toLocaleDateString('en-GB', opts);

function taskPath(t: DayTask): string {
  if (t.placeholder) return `/m/${t.moduleId}/upload`;
  if (t.kind === 'learn' && t.lectureId) return `/m/${t.moduleId}/l/${t.lectureId}`;
  return `/m/${t.moduleId}/${t.due ? 'review' : 'study'}`;
}

function TaskRow({ t }: { t: DayTask }) {
  const style = themeStyle(themeFor({ short: t.short }));
  if (t.kind === 'exam') return <li class="task exam mod-edge" style={style}><Icon name="pen" /> <b>{t.label}</b> · good luck!</li>;
  return (
    <li class={'task mod-edge ' + t.kind} style={style}>
      <span><Icon name={t.kind === 'learn' ? 'book' : 'repeat'} /> {t.label}</span>
      <span class="small muted">{t.minutes ? `≈ ${fmtMin(t.minutes)}` : ''}</span>
      <button class="btn sm" onClick={() => REVIEWS_IN_ANKI && t.kind === 'review' ? openHelper('open') : go(taskPath(t))}>{t.placeholder ? 'Upload' : REVIEWS_IN_ANKI && t.kind === 'review' ? 'Open Anki' : 'Go'}</button>
    </li>
  );
}

export function PlanPage() {
  const plan = useLive(() => loadPlan());
  const mods = useLive(async () => Promise.all((await sortedModules()).map(async (m) => ({ m, date: await examDate(m.id) }))));
  const learnBy = useLive(() => learnByIso());
  const home = useLive(loadHome);
  return (
    <>
      <div class="wrap plan-page">
        <PageTitle title="Exam plan" />
        {!plan && <Spinner />}
        {plan && <Overview plan={plan} />}
        {home && <ReviewForecast data={home} />}
        {plan && <Calendar plan={plan} />}
        <div class="card">
          <h2><Icon name="plan" /> Exam dates</h2>
          {mods?.map(({ m, date }) => (
            <label key={m.id} class="row spread exam-date">
              <span><b>{m.short}</b> <span class="small muted">{m.name}</span></span>
              <input type="date" value={date} onChange={(e) => void setExamDate(m.id, e.currentTarget.value).then(() => joinSubtopics(m.id)).then(() => toast(`${m.short} exam date saved${REVIEWS_IN_ANKI ? '' : ': reviews now end the day before'}`))} />
            </label>
          ))}
          <label class="row spread exam-date">
            <span><b>Finish all lectures by</b> <span class="small muted">what the daily target aims for; then {REVIEWS_IN_ANKI ? 'Anki and essays' : 'review and essays'}</span></span>
            <input type="date" value={learnBy ?? ''} onChange={(e) => void setLearnBy(e.currentTarget.value).then(() => toast('Saved: today’s target is updated'))} />
          </label>
          <p class="small muted">Saved and synced to your other devices. The exam is the hard deadline: {REVIEWS_IN_ANKI ? 'Anki reviews stop counting after it.' : 'every review lands before it, and afterwards the module stops being planned, reviewed or written for.'}</p>
        </div>
        <ComputerLine />
        <ComputerToday />
        {mods?.map(({ m }) => <WriteAheadCard key={m.id} moduleId={m.id} title={`Write ${m.short} lessons ahead`} />)}
      </div>
    </>
  );
}

function Overview({ plan }: { plan: Plan }) {
  const fast = useLive(() => fastPass());
  const live = plan.modules.filter((m) => m.phase !== 'none');
  if (!live.length) return <div class="card"><EmptyState icon="plan" text="Set an exam date below and your countdown and daily plan appear here." /></div>;
  return (
    <div class="card">
      <div class="countdowns">
        {live.map((m) => (
          <div key={m.id} class={'cd mod-edge' + (m.phase === 'past' ? ' past' : m.daysLeft <= 7 ? ' soon' : '')} style={themeStyle(themeFor({ short: m.short }))}>
            <b>{m.phase === 'past' ? '✓' : m.daysLeft}</b>
            <span>{m.phase === 'past' ? m.daysLeft === 0 ? `${m.short} exam today` : `${m.short} exam done` : `day${m.daysLeft === 1 ? '' : 's'} to ${m.short}`}</span>
            <small>{fmtDate(m.examAt)}</small>
          </div>
        ))}
      </div>
      {live.filter((m) => m.phase === 'learn' || m.phase === 'review').map((m) => (
        <div key={m.id} class="plan-mod mod-edge" style={themeStyle(themeFor({ short: m.short }))}>
          <div class="row spread small">
            <ModTag short={m.short} />
            <span class="muted">{m.lecturesDone}/{m.lecturesTotal} lectures · {m.learnLeft ? `≈ ${fmtMin(m.learnLeft)} of lessons left` : 'all lessons done'}</span>
          </div>
          <Bar value={m.lecturesTotal ? m.lecturesDone / m.lecturesTotal : 0} thin color={accentStrong(themeFor({ short: m.short }))} />
          <div class="small muted">
            {m.phase === 'learn'
              ? m.learnLeft
                ? `≈ ${fmtMin(m.perDay)} a day${m.after ? ` for now, more once ${m.after} is done,` : ''} finishes every lesson by ${fmtDate(m.learnEnds)}; the last ${m.reviewDays} day${m.reviewDays === 1 ? '' : 's'} before the exam are for ${REVIEWS_IN_ANKI ? 'Anki and essays' : 'review'}.`
                : `Every lesson is done: keep it fresh with ${REVIEWS_IN_ANKI ? 'Anki' : 'recap'} until the last ${m.reviewDays} days, which are for ${REVIEWS_IN_ANKI ? 'Anki and essays' : 'review'}.`
              : REVIEWS_IN_ANKI ? 'Exam phase: Anki, weak spots and exam-style questions.' : 'Review phase: weak spots, recap and exam-style questions.'}
          </div>
        </div>
      ))}
      {plan.perDay > 0 && (
        <p class={'small ' + (plan.perDay > 120 ? 'notice' : 'muted')}>
          In total ≈ <b>{fmtMin(plan.perDay)}</b> of lessons a day{plan.perDay > 120 ? ': a lot. Writing lessons ahead and starting today makes it lighter.' : '.'} Missed a day? The plan
          spreads what's left over the days remaining, so there is nothing to catch up.
        </p>
      )}
      {fastPassOffered.on && fast !== undefined && <div class="row spread small" style={{ margin: '8px 0 12px' }}>
        <span class="muted">{REVIEWS_IN_ANKI ? (fast ? 'Fast pass is on: lessons ask only the quick questions. Anki handles spaced reviews.' : 'Fast pass: lessons ask only the quick questions (fill the gap, multiple choice, select all, put in order). Anki handles spaced reviews.') : (fast ? 'Fast pass is on: lessons ask only the quick questions. Written and calculation questions come back in review.' : 'Fast pass: lessons ask only the quick questions (fill the gap, multiple choice, select all, put in order). Written and calculation questions come back later in review.')}</span>
        <button class="btn sm" onClick={() => void setFastPass(!fast)}>{fast ? 'Turn off fast pass' : 'Turn on fast pass'}</button>
      </div>}
      {plan.today.length > 0 && (
        <>
          <h3>Next in the plan</h3>
          <ul class="tasks">{plan.today.map((t, i) => <TaskRow key={i} t={t} />)}</ul>
        </>
      )}
      {plan.weak.length > 0 && (
        <>
          <h3>Weak spots</h3>
          <ul class="small weak-list">
            {plan.weak.slice(0, 6).map((w) => (
              <li key={w.id}><a href={`#/m/${w.moduleId}/study`}><b>{w.id}</b></a> {w.text} <span class="muted">({Math.round(w.mastery * 100)}%)</span></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Calendar({ plan }: { plan: Plan }) {
  const [all, setAll] = useState(false);
  const days = all ? plan.days : plan.days.slice(0, 14);
  if (!days.length) return null;
  return (
    <div class="card">
      <h2><Icon name="plan" /> Day by day</h2>
      <p class="small muted">{REVIEWS_IN_ANKI ? 'Anki reviews come on top of lessons and essays.' : 'Recap questions come on top, timed by spaced repetition.'} This updates itself as you go.</p>
      <ol class="cal">
        {days.map((d, i) => (
          <li key={d.key} class={(i === 0 ? 'today ' : '') + (d.tasks.some((t) => t.kind === 'exam') ? 'examday' : '')}>
            <div class="cal-d"><b>{i === 0 ? 'Today' : fmtDate(d.date, { weekday: 'short' })}</b><span>{fmtDate(d.date, { day: 'numeric', month: 'short' })}</span></div>
            <div class="cal-t">
              {d.tasks.length === 0 && <span class="muted small">Free</span>}
              {d.tasks.map((t, k) => (
                <span key={k} class={'cal-chip mod-edge ' + t.kind} style={themeStyle(themeFor({ short: t.short }))}>{t.kind === 'exam' ? <Icon name="pen" size={12} /> : t.kind === 'review' ? <Icon name="repeat" size={12} /> : null}{t.kind !== 'learn' ? ' ' : ''}{t.kind === 'review' ? `${t.short} ${REVIEWS_IN_ANKI ? 'Anki' : 'review'}` : t.label}{t.minutes ? ` · ${fmtMin(t.minutes)}` : ''}</span>
              ))}
            </div>
          </li>
        ))}
      </ol>
      {plan.days.length > 14 && <button class="btn ghost" onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${plan.days.length} days`}</button>}
    </div>
  );
}

/** Write every lesson the module still needs now, in the background. */
export function WriteAheadCard({ moduleId, title = 'Write lessons ahead' }: { moduleId: string; title?: string }) {
  const info = useLive(async () => {
    const mod = (await sortedModules()).find((m) => m.id === moduleId);
    const ready = mod?.iloStatus === 'confirmed' && (await byModule('ilos', moduleId)).length > 0;
    const progress = writeAheadProgress(moduleId);
    const todo = ready && !progress ? await planWriteAhead(moduleId) : null;
    return { ready, progress, todo, error: writeAheadError(moduleId) };
  }, [moduleId]);
  if (!info?.ready) return null;
  const { progress, todo, error } = info;
  const send = async () => {
    const r = await writeAhead(moduleId);
    if (r.error) toast(`Stopped after ${r.lectures} lecture${r.lectures === 1 ? '' : 's'}: ${r.error}`, 6000);
    else toast(r.lectures ? `Lessons written for ${r.lectures} lecture${r.lectures === 1 ? '' : 's'}` : 'Nothing left to write');
  };
  return (
    <div class="card">
      <h2>{title}</h2>
      {error && !progress && <p class="small" role="alert"><Icon name="warning" /> The last try stopped: <b>{error}</b></p>}
      {progress ? (
        <p class="small">Writing lessons: {progress.done} of {progress.of} lecture{progress.of === 1 ? '' : 's'} done. Keep the app open; you can use it meanwhile.</p>
      ) : todo && todo.sections && settings.waitForComputer() ? (
        <>
          <details class="small"><summary>Writing details</summary><p>
            <Icon name="computer" /> {todo.sections} lesson section{todo.sections === 1 ? '' : 's'} across {todo.lectures} lecture{todo.lectures === 1 ? '' : 's'} are waiting for
            your computer, which writes them on your Claude subscription when it's next on (or run <code>npm run write-ahead</code>).
          </p></details>
          <button class="btn sm ghost" onClick={() => void send()}>Write them now with the API instead (≈ £{todo.estimate.toFixed(2)})</button>
        </>
      ) : todo && todo.sections ? (
        <>
          <details class="small"><summary>{todo.sections} lesson sections still need writing</summary><p>
            {todo.sections} lesson section{todo.sections === 1 ? '' : 's'} across {todo.lectures} lecture{todo.lectures === 1 ? '' : 's'} still need writing.
            Write them all now (≈ £{todo.estimate.toFixed(2)}, usually less: each lecture's material is cached after its first section), so lessons open instantly later.
            It takes a few minutes; keep the app open.
          </p></details>
          <button class="btn primary" onClick={() => void send()}>Write {todo.sections} ahead (≈ £{todo.estimate.toFixed(2)})</button>
        </>
      ) : (
        <p class="small muted">Every lesson in this module is written.</p>
      )}
    </div>
  );
}

/** Module page: the module-wide ILOs, and which lessons feed into each. */
export function AimsCard({ moduleId }: { moduleId: string }) {
  const data = useLive(async () => {
    const [aims, sections] = await Promise.all([moduleAims(moduleId), byModule('sections', moduleId)]);
    return { aims, sections };
  }, [moduleId]);
  if (!data) return null;
  return (
    <div class="card">
      <div class="row spread">
        <h2><Icon name="compass" /> Module-wide ILOs</h2>
        <a class="small" href={`#/m/${moduleId}/ilos`}>{data.aims.length ? 'Edit' : 'Add them'}</a>
      </div>
      {data.aims.length === 0 ? (
        <details class="small muted"><summary>About module-wide ILOs</summary><p>The module's overarching outcomes. Add them on the ILO page (tick "Module-wide ILO"): lessons then say how each lecture feeds into them and ask essay-style questions that connect the two.</p></details>
      ) : (
        <ul class="small aims">
          {data.aims.map((a) => {
            const feeds = data.sections.filter((s) => s.aims?.includes(a.id));
            return (
              <li key={a.id}>
                <b>{a.id}</b> {a.text}
                <div class="muted">{feeds.length ? `${feeds.length} lesson section${feeds.length === 1 ? '' : 's'} feed into this: ${feeds.slice(0, 4).map((s) => s.title).join('; ')}${feeds.length > 4 ? '…' : ''}` : 'No lessons linked yet (they link as they are written).'}</div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
