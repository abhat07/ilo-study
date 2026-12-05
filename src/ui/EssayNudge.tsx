/**
 * From 22 Dec (about three weeks before the January exams): a reminder to start essay practice. Essays are two
 * thirds of the marks and the skill needs several attempts, so it shouldn't be left to the last week.
 * Dismissing it hides it on this device.
 */
import { useState } from 'preact/hooks';

export const ESSAY_FROM = new Date(2026, 11, 22).getTime();
export const ESSAY_UNTIL = new Date(2027, 0, 15).getTime();
const KEY = 'ilo.essayNudgeHidden';

export const showEssayNudge = (now = Date.now(), hidden = false) => !hidden && now >= ESSAY_FROM && now < ESSAY_UNTIL;

export function EssayNudge() {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } });
  if (!showEssayNudge(Date.now(), hidden)) return null;
  const hide = () => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode */ } setHidden(true); };
  return (
    <div class="card essay-nudge">
      <h2>📝 Time to start essay practice</h2>
      <p class="small">
        Sections 2 and 3 are two thirds of your marks, and essay skill takes several attempts, so start now rather than
        in the last week. Plan answers to the weighting of each part, cite your evidence cards, explain equations in
        words, sketch the key diagram and link across lectures and modules. Essay practice in the app (questions in your
        papers' style, marked part by part) isn't built yet: ask Claude Code to build it.
      </p>
      <button class="btn ghost sm" onClick={hide}>Hide this</button>
    </div>
  );
}
