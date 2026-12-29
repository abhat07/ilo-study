/**
 * Once every module is fully uploaded and every lecture learnt, only reviews are left: a reminder to build exam-style
 * essay practice next. Dismissing it hides it on this device.
 */
import { useState } from 'preact/hooks';
import { nextLecture, type LectureRow } from '../learn/overview';
import { Icon } from './Icon';
import { REVIEWS_IN_ANKI } from '../anki';

const KEY = 'ilo.essayNudgeHidden';

/** True when there is at least one module, each has "all lectures uploaded" ticked, and none has a lecture left to learn. */
export const essayReady = (mods: { complete: boolean; lectures: LectureRow[] }[]) =>
  mods.length > 0 && mods.every((m) => m.complete && m.lectures.some((r) => r.lecture.iloIds.length) && !nextLecture(m.lectures));

export function EssayNudge({ ready }: { ready: boolean }) {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } });
  if (!ready || hidden) return null;
  const hide = () => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode */ } setHidden(true); };
  return (
    <div class="card essay-nudge">
      <h2><Icon name="pen" /> Every lecture is learnt: build essay practice next</h2>
      <p class="small">
        {REVIEWS_IN_ANKI ? 'Only Anki reviews and exam-style essay practice are left now.' : 'Only reviews are left now, so this is the time for exam-style essay practice.'} Ask Claude Code to build it:
        choose 1 of 2 questions, sub-parts weighted like your papers, and each part marked against its own marking points.
      </p>
      <button class="btn ghost sm" onClick={hide}>Hide this</button>
    </div>
  );
}
