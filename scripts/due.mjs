/**
 * Which run the schedule should start now, if any. It is asked every half hour while the Mac is awake. With the lid closed the Mac
 * only wakes for a minute at a time, and a run started then stalls, so nothing starts unless the screen is on too.
 * state: when each kind of run last finished, when one was last tried, and whether every lesson is ready.
 */
const HOUR = 3_600_000;
/** the study day starts at 04:00 */
const day = (t) => new Date(t - 4 * HOUR).toDateString();

export function dueRun({ now, awake, state: { full = 0, lessons = 0, tried = 0, lessonsDone = false } = {} }) {
  if (!awake || now - tried < 2 * HOUR) return null; // a run cut short or out of allowance is tried again later
  if (day(full) !== day(now)) return 'full'; // once a day: the next lessons, then the question jobs
  return !lessonsDone && now - Math.max(full, lessons) >= 6 * HOUR ? 'lessons' : null; // and the next lessons again, until all are ready
}
