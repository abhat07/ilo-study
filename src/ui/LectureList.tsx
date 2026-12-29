import { lectureOverview, nextLecture, type LectureRow } from '../learn/overview';
import { fmtMin } from '../learn/progress';
import { go, useLive } from './common';
import { TranscriptButton } from './Transcript';
import { EmptyState } from './EmptyState';
import { Icon } from './Icon';
import { Ring } from './Visual';
import { fastPass, setFastPass } from '../plan/store';
import { REVIEWS_IN_ANKI, openHelper } from '../anki';
import { db, notifyChange } from '../db';

/** The module's lectures, each with its progress ring, and what to do next. */
export function LectureList({ moduleId }: { moduleId: string }) {
  const rows = useLive(() => lectureOverview(moduleId), [moduleId]);
  const fast = useLive(() => fastPass());
  if (!rows) return null;
  if (!rows.length) {
    return (
      <>
        <div class="group-label">Lectures</div>
        <div class="group"><EmptyState icon="book" text="Confirm the ILOs first, then each lecture gets its own lesson." /></div>
      </>
    );
  }
  const next = nextLecture(rows);
  const totalDue = rows.reduce((n, r) => n + r.st.due, 0);
  return (
    <>
      <div class="row spread group-head">
        <details class="small muted group-note"><summary>How lessons work</summary>
        Lectures use short steps from your slides and transcript, with questions as you go. {fast ? 'In fast pass, lessons ask only the quick questions (plus a written one where a topic has no quick one). ' : 'Each topic asks one written question. '}{REVIEWS_IN_ANKI ? 'Wrong answers get one in-lesson retry; spaced reviews are in Anki.' : 'An answer under 50% is asked once more; at 100% the lecture moves to spaced recap.'} Times adjust to your pace.
      </details>
        <a class="small" href={`#/m/${moduleId}/lectures`}>Edit lectures</a>
      </div>
      {fast && <p class="small muted">Fast pass is on: quick questions only. <button class="btn sm ghost" onClick={() => void setFastPass(false)}>Turn off</button></p>}
      {!REVIEWS_IN_ANKI && totalDue > 0 && <div class="pill-row" style={{ marginBottom: '8px' }}><span class="pill hot"><Icon name="clock" size={13} /> {totalDue} recap questions due</span></div>}
      <div class="group lec-list">
        {rows.map((r) => {
          const L = r.lecture;
          const isNext = next?.lecture.id === L.id;
          const label = r.st.done ? (REVIEWS_IN_ANKI ? 'Done' : r.st.due ? `Recap (${r.st.due})` : 'Review') : r.st.started ? 'Continue' : 'Start';
          const path = !REVIEWS_IN_ANKI && r.st.done && r.st.due ? `/m/${moduleId}/l/${L.id}/recap` : `/m/${moduleId}/l/${L.id}`;
          return (
            <div key={L.id} class={'group-row lec-row' + (isNext ? ' next' : '') + (r.st.done ? ' done' : '')}>
              {L.iloIds.length > 0 && <Ring value={r.st.frac} size={44} stroke={5} />}
              <div class="lec-main">
                <div class="small muted">{L.number ? `Lecture ${L.number}` : 'Not tied to a lecture'}</div>
                <b>{L.title}</b>
                <div class="small muted">{r.st.done ? 'Done' : `${label} · ${fmtMin(r.st.started ? r.mins.left : r.mins.total)}`}</div>
                <details class="lecture-more"><summary class="small">More</summary>
                  <div class="small muted">{L.iloIds.length} ILO{L.iloIds.length === 1 ? '' : 's'} · {L.fileIds.length} file{L.fileIds.length === 1 ? '' : 's'}{r.questions ? ` · ${r.correct}/${r.questions} questions right` : ''}</div>
                  <TranscriptButton lecture={L} compact />
                  {L.iloIds.length > 0 && <a class="small" href={`#/m/${moduleId}/l/${L.id}/page`}>Lecture on one page</a>}
                </details>
              </div>
              {!r.st.done && L.iloIds.length > 0 && REVIEWS_IN_ANKI && <button class="btn ghost sm" onClick={async () => { await (await db()).put('kv', { at: Date.now() }, `anki:send:${L.id}`); notifyChange(); openHelper('send', L.id); }}>Send to Anki</button>}
              {L.iloIds.length > 0 ? (
                <button class="btn sm" onClick={() => go(path)}>{label}</button>
              ) : (
                <span class="small muted">no ILOs</span>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** "≈ 25 min", "≈ 12 min left", "recap ≈ 4 min" */
export function timeText(r: LectureRow): string {
  if (r.st.done) return REVIEWS_IN_ANKI ? 'Done · reviews in Anki' : r.mins.recap ? `recap ≈ ${fmtMin(r.mins.recap)}` : `≈ ${fmtMin(r.mins.total)} in total · nothing due`;
  if (r.st.started) return `≈ ${fmtMin(r.mins.left)} left of ≈ ${fmtMin(r.mins.total)}`;
  return `≈ ${fmtMin(r.mins.total)}`;
}
