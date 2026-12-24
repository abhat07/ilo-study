/** What the valley has to tell you today, most pressing first. `short` fits on Home; `text` is the full line. */
import { DAILY_GOAL, REPAIR_GOAL } from '../engine/streak';
import { WEATHER } from './extras';
import { daysUntil } from './seasons';
import { animalFor, type ValleyState } from './state';

export interface Notice { short: string; text: string; /** needs something from you, so Home shows it too */ urgent?: boolean }
const s = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const answers = (n: number) => `${n} answer${n === 1 ? '' : 's'}`;

export function noticesFor(v: Pick<ValleyState, 'game' | 'weather' | 'season' | 'owned' | 'toNext'>, now = Date.now()): Notice[] {
  const out: Notice[] = [], si = v.game.streakInfo, { weather: w, season } = v;
  if (si.repair) {
    const left = si.repair.need - si.repair.done;
    if (left > 0) out.push({ urgent: true, short: `Save your ${si.repair.saved}-day streak: ${answers(left)} to go today`, text: `Your ${si.repair.saved}-day streak broke. Answer ${REPAIR_GOAL} questions today to save it (${si.repair.done} done).` });
  }
  if (w.level) {
    const why = [w.due > 10 && `${w.due} reviews are overdue`, w.missed && `you missed ${s(w.missed, 'day')}`].filter(Boolean).join(' and ');
    const cure = w.due > 10 ? 'Clear the reviews and the sky clears' : 'Answer anything today and the sky clears';
    out.push({ urgent: w.level >= 2 || w.missed > 0, short: `${WEATHER[w.level]} over the valley${w.due > 10 ? `: ${w.due} reviews are overdue` : '. One answer today clears it'}`, text: `${WEATHER[w.level]} over the valley: ${why}. ${cure}. Your animals are safe.` });
  }
  const taken = new Set(v.owned.filter((o) => o.count >= o.animal.room).map((o) => o.animal.id)); // no room for another of these
  for (const ev of season.active) {
    const p = season.progress.find((x) => x.ev.id === ev.id), left = daysUntil(ev.to, now) + 1, can = !p?.earned && (p?.goalDays ?? 0) + left >= ev.need, who = ev.visitor && !taken.has(ev.visitor) ? animalFor(ev.visitor)?.name : undefined;
    if (can && ev.visitor) taken.add(ev.visitor); // the event that began first brings it, and a later one another animal
    const done = p?.goalDays ?? 0;
    const offer = p?.earned ? ' You earned its reward.' : !can ? '' // too late to earn it, so don't offer it
      : ` Reach your daily goal of ${answers(DAILY_GOAL)} on ${s(ev.need, 'day')} (${done} so far, ${s(left, 'day')} left) and ${v.toNext === undefined ? 'you earn a reward, kept until there is room' : `${who ? `a ${who}` : 'an animal'} arrives`}.`;
    out.push({ short: ev.name, text: `${ev.name}: ${ev.desc}${offer}` });
  }
  const next = season.next;
  if (!season.active.length && next && daysUntil(next.from, now) <= 7) { const n = daysUntil(next.from, now); out.push({ short: next.name, text: `${n === 1 ? 'Tomorrow' : `In ${n} days`}: ${next.name}. ${next.desc}` }); }
  return out;
}
