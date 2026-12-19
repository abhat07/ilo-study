import { lectureOverview, nextLecture, type LectureRow } from '../learn/overview';
import { fmtMin } from '../learn/progress';
import { go, useLive } from './common';
import { Ring } from './Visual';
import { lectureReward, sortedModules } from '../reef/state';
import { TranscriptButton } from './Transcript';
import { Icon } from './Icon';
import { EmptyState } from './EmptyState';

/** The module's lectures, each with its progress ring, and what to do next. */
export function LectureList({ moduleId }: { moduleId: string }) {
  const rows = useLive(() => lectureOverview(moduleId), [moduleId]);
  const mi = useLive(async () => (await sortedModules()).findIndex((m) => m.id === moduleId), [moduleId]);
  const withIlos = rows?.filter((r) => r.lecture.iloIds.length).map((r) => r.lecture.id) ?? [];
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
        <div class="group-label">Lectures</div>
        <a class="small" href={`#/m/${moduleId}/lectures`}>Edit lectures</a>
      </div>
      <p class="small muted group-note">
        Each lecture is a lesson taught in small steps from your slides and the recording transcript: one idea, a question on it,
        then the next idea, with a question every few steps linking them together. Wrong answers repeat until right; at 100% the lecture moves to spaced recap. Times are estimates
        and adjust to your own pace once you have answered a few questions.
      </p>
      {totalDue > 0 && <div class="pill-row" style={{ marginBottom: '8px' }}><span class="pill hot"><Icon name="clock" size={13} /> {totalDue} recap questions due</span></div>}
      <div class="group lec-list mod-edge">
        {rows.map((r) => {
          const L = r.lecture;
          const isNext = next?.lecture.id === L.id;
          const label = r.st.done ? (r.st.due ? `Recap (${r.st.due})` : 'Review') : r.st.started ? 'Continue' : 'Start';
          const path = r.st.done && r.st.due ? `/m/${moduleId}/l/${L.id}/recap` : `/m/${moduleId}/l/${L.id}`;
          return (
            <div key={L.id} class={'group-row lec-row' + (isNext ? ' next' : '') + (r.st.done ? ' done' : '')}>
              <Ring value={r.st.frac} size={52} stroke={6} />
              <div class="lec-main">
                <div class="small muted">{L.number ? `Lecture ${L.number}` : 'Not tied to a lecture'}{isNext ? ' · up next' : ''}</div>
                <b>{L.title}</b>
                <div class="small muted">
                  {L.iloIds.length} ILO{L.iloIds.length === 1 ? '' : 's'} · {L.fileIds.length} file{L.fileIds.length === 1 ? '' : 's'}
                  {r.questions ? ` · ${r.correct}/${r.questions} questions right` : ''}
                  {' · '}<TranscriptButton lecture={L} compact />
                </div>
                {L.iloIds.length > 0 && <div class="small lec-time"><Icon name="clock" size={13} /> {timeText(r)}</div>}
                {L.iloIds.length > 0 && <a class="small" href={`#/m/${moduleId}/l/${L.id}/page`}>Lecture on one page</a>}
                {L.iloIds.length > 0 && mi !== undefined && mi >= 0 && <RewardLine moduleIndex={mi} lectureIndex={withIlos.indexOf(L.id)} done={r.st.done} />}
              </div>
              {L.iloIds.length > 0 ? (
                <button class={'btn sm' + (isNext || (r.st.done && r.st.due) ? ' primary' : '')} onClick={() => go(path)}>{label}</button>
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
  if (r.st.done) return r.mins.recap ? `recap ≈ ${fmtMin(r.mins.recap)}` : `≈ ${fmtMin(r.mins.total)} in total · nothing due`;
  if (r.st.started) return `≈ ${fmtMin(r.mins.left)} left of ≈ ${fmtMin(r.mins.total)}`;
  return `≈ ${fmtMin(r.mins.total)}`;
}

/** What finishing this lecture adds to the reef. */
function RewardLine({ moduleIndex, lectureIndex, done }: { moduleIndex: number; lectureIndex: number; done: boolean }) {
  if (lectureIndex < 0) return null;
  const rw = lectureReward(moduleIndex, lectureIndex);
  const what = `${rw.n} ${rw.school.name.toLowerCase()}${rw.special ? ` + ${rw.special.name.toLowerCase()}` : ''}`;
  return <div class="small lec-reward">{done ? `🐠 Added to your reef: ${what}` : `🎁 Finish to add ${what} to your reef`}</div>;
}
