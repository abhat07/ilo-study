/** Every valley reward still to earn, closest first. Worked out from the same rules that save them (state.ts); nothing here is stored. */
import { ensureModules } from '../db';
import { DAILY_GOAL } from '../engine/streak';
import { lectureOverview, nextLecture, type LectureRow } from '../learn/overview';
import { fmtMin } from '../learn/progress';
import { uploadsComplete } from '../plan/store';
import { animalFor, countsOf, homeOf, landmarkFor, LEC_PREFIX, loadValley, offersFor, pick, STREAKS, TARGETS, NIGHTS, XP_STEP, type Due, type ValleyState } from './state';
import { daysUntil, type SeasonEvent } from './seasons';
import { QUICK_STEP } from '../engine/quick';

export interface NextReward { key: string; what: string; animal?: string; need: string; note: string; progress?: number; days: number; minutes: number; /** `days`: fewest days until it can be earned (0: today); `minutes`: rough work, only for the order */ path?: string }
export type NextModule = { m: { id: string; short: string; name: string }; lectures: LectureRow[]; complete: boolean };
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** What it would bring now. Only the kind is promised, because another reward can arrive first. */
const nameFor = (v: ValleyState, key: string, opts: Partial<Due>) => {
  const id = pick({ key, how: '', ...opts }, countsOf(v));
  if (!id) return 'Kept until there is room';
  if (id.startsWith('landmark:')) return landmarkFor(id)!.name;
  const a = animalFor(id);
  if (!a) return 'Kept until there is room';
  return a.rarity === 'rare' && !v.owned.some((o) => o.animal.id === id) ? 'Rare animal' : v.owned.some((o) => o.animal.id === id) ? 'Another animal' : 'New animal';
};

export function nextRewards(v: ValleyState, mods: NextModule[], now = Date.now()): NextReward[] {
  const out: NextReward[] = [], saved = v.toward.saved, answers = (xp: number) => Math.ceil(xp / Math.max(1, v.toward.perAnswer)), reward = (key: string, opts: Partial<Due>) => nameFor(v, key, opts);
  const both = (a: string, b?: string | false) => (b && b !== a ? `${a} and ${b}` : a);
  const add = (r: NextReward) => { if (!saved.has(r.key)) out.push(r); };
  if (v.toNext !== undefined) {
    const key = `valley:got:xp:${v.toward.xp}`, n = answers(v.toNext);
    const id = pick({ key, how: '', xp: v.toward.xp }, countsOf(v)); const a = id ? animalFor(id) : undefined;
    add({ key, what: a?.name ?? reward(key, { xp: v.toward.xp }), ...(a ? { animal: a.id } : {}), need: `Earn ${v.toNext} more XP`, note: `About ${plural(n, 'answer')}`, progress: (XP_STEP - v.toNext) / XP_STEP, days: 0, minutes: n });
  }
  const quick = v.quick % QUICK_STEP, quickKey = `valley:got:quick:${Math.floor(v.quick / QUICK_STEP) + 1}`;
  if (v.toNext !== undefined) add({ key: quickKey, what: reward(quickKey, {}), need: `Get ${plural(QUICK_STEP - quick, 'more Quick question')} right`, note: `${quick} of ${QUICK_STEP}`, progress: quick / QUICK_STEP, days: 0, minutes: Math.ceil((QUICK_STEP - quick) / 3), path: '#/quick' });
  const level = v.game.level.level + 1, offers = offersFor(level, countsOf(v));
  if (offers.length) add({ key: `valley:pick:${level}`, what: offers.length < 3 ? 'Your choice' : 'Your choice of three', need: `Reach level ${level}`, note: `${Math.max(0, v.game.level.next - v.game.xp)} XP to go`, progress: v.game.level.progress, days: 0, minutes: answers(Math.max(0, v.game.level.next - v.game.xp)) });
  for (const mod of mods) {
    const eligible = mod.lectures.filter((r) => r.lecture.iloIds.length), row = nextLecture(eligible.filter((r) => !saved.has(LEC_PREFIX + r.lecture.id)));
    if (row) {
      const index = eligible.indexOf(row), number = row.lecture.number;
      const opts = { module: homeOf(mod.m.short, mod.m.id), rare: index % 3 === 2 };
      add({ key: `${LEC_PREFIX}${row.lecture.id}`, what: reward(`${LEC_PREFIX}${row.lecture.id}`, opts), need: number ? `Finish ${mod.m.short} lecture ${number}` : `Finish ${row.lecture.title}`, note: fmtMin(row.mins.left), progress: row.st.frac, days: 0, minutes: row.mins.left, path: `#/m/${mod.m.id}/l/${row.lecture.id}` });
    }
    if (mod.complete) {
      const done = eligible.filter((r) => saved.has(LEC_PREFIX + r.lecture.id)).length;
      if (done < eligible.length) add({ key: `valley:got:module:${mod.m.id}`, what: reward(`valley:got:module:${mod.m.id}`, { place: 'waterfall' }), need: `Finish every ${mod.m.short} lecture`, note: `${done} of ${eligible.length}`, progress: eligible.length ? done / eligible.length : 0, days: 0, minutes: eligible.filter((r) => !saved.has(LEC_PREFIX + r.lecture.id)).reduce((s, r) => s + r.mins.left, 0) });
    }
  }
  const firstBosses = mods.flatMap((m) => m.lectures.filter((r) => r.st.done && !v.toward.bosses.has(r.lecture.id) && !saved.has(`valley:got:boss:${r.lecture.id}`)).map((r) => ({ m: m.m, l: r.lecture })));
  const rematch = v.toward.rematch && mods.flatMap((m) => m.lectures.filter((r) => r.lecture.id === v.toward.rematch).map((r) => ({ m: m.m, l: r.lecture })))[0];
  const bossCount = firstBosses.length + (rematch ? 1 : 0);
  const bossRow = ({ m, l }: { m: NextModule['m']; l: LectureRow['lecture'] }, isRematch = false) => {
    const key = `valley:got:boss:${l.id}`;
    return { key, what: both(reward(key, { rare: true }), (isRematch || !rematch) && !saved.has('valley:got:bosses:1') && reward('valley:got:bosses:1', { place: 'fossil-cliff' })), need: `${isRematch ? 'Rematch: beat' : 'Beat'} the ${m.short} lecture ${l.number} boss`, note: isRematch ? 'Today’s rematch' : '5 questions, all right', days: 0, minutes: 10, path: `#/m/${m.id}/l/${l.id}/boss` };
  };
  if (rematch) out.push(bossRow(rematch, true));
  if (firstBosses.length) add(bossRow(firstBosses[0]));
  const left = 5 - v.toward.bossesWon;
  if (bossCount && left > 0) add({ key: 'valley:got:bosses:5', what: reward('valley:got:bosses:5', {}), need: `Beat ${left} more ${left === 1 ? 'boss' : 'bosses'}`, note: `${v.toward.bossesWon} of 5`, progress: v.toward.bossesWon / 5, days: bossCount >= left ? 0 : 1, minutes: left * 10 });
  const streaks = [...STREAKS, 10, 21].sort((a, b) => a - b).filter((n) => !saved.has(`valley:got:streak:${n}`));
  for (const n of streaks.slice(0, 1)) { const left = n - v.toward.streak; if (left >= 1) add({ key: `valley:got:streak:${n}`, what: reward(`valley:got:streak:${n}`, n === 10 ? { place: 'nesting-ground' } : {}), need: left === 1 && !v.game.streakInfo.studiedToday ? 'Answer a question today' : `Study ${plural(left, 'more day')} in a row`, note: `${n}-day streak`, progress: v.toward.streak / n, days: Math.max(0, left - (v.game.streakInfo.studiedToday ? 0 : 1)), minutes: 1 }); }
  const target = TARGETS.find((n) => !saved.has(`valley:got:target:${n}`));
  if (target) { const left = target - v.toward.target; if (left >= 1) add({ key: `valley:got:target:${target}`, what: both(reward(`valley:got:target:${target}`, {}), target === 7 && !saved.has('valley:got:target-week') && reward('valley:got:target-week', { place: 'fern-marsh' })), need: left === 1 && !v.toward.targetToday ? 'Hit today’s target' : `Hit your daily target ${plural(left, 'more day')} in a row`, note: `${target} days in a row`, progress: v.toward.target / target, days: Math.max(0, left - (v.toward.targetToday ? 0 : 1)), minutes: 120 }); }
  const night = NIGHTS.find((n) => !saved.has(`valley:got:night:${n}`));
  if (night) { const left = night - v.toward.nights; if (left > 0) add({ key: `valley:got:night:${night}`, what: reward(`valley:got:night:${night}`, {}), need: `Give ${plural(left, 'more answer')} after dark`, note: `${v.toward.nights} of ${night}`, progress: v.toward.nights / night, days: 0, minutes: left }); }
  const season = (ev: SeasonEvent, more: number, rest: Pick<NextReward, 'note' | 'progress' | 'days'>) => add({ key: `valley:got:season:${ev.id}`, what: reward(`valley:got:season:${ev.id}`, { only: ev.visitor }), need: `${ev.name}: answer ${DAILY_GOAL} questions on ${plural(more, rest.progress ? 'more day' : 'day')}`, minutes: 20, ...rest });
  for (const p of v.season.progress) {
    if (!p.can || !v.season.active.includes(p.ev)) continue;
    const more = p.ev.need - p.goalDays, after = daysUntil(p.ev.to, now); // p.left is one more than the days after today while today can still count
    season(p.ev, more, { note: after ? `${plural(after + 1, 'day')} left` : 'Last day', progress: p.goalDays / p.ev.need, days: more - (p.left > after ? 1 : 0) });
  }
  const next = v.season.next, wait = next ? daysUntil(next.from, now) : 99;
  if (next && wait <= 7) season(next, next.need, { note: wait === 1 ? 'Starts tomorrow' : `Starts in ${wait} days`, days: wait + next.need - 1 });
  return out.sort((a, b) => Number(b.key === `valley:got:boss:${v.toward.rematch}`) - Number(a.key === `valley:got:boss:${v.toward.rematch}`) || a.days - b.days || a.minutes - b.minutes);
}

export async function loadNext(): Promise<{ state: ValleyState; next: NextReward[] }> {
  const modules = await ensureModules(), mods: NextModule[] = [];
  for (const m of modules) {
    let lectures: LectureRow[] = [], complete = false;
    try { lectures = await lectureOverview(m.id); complete = await uploadsComplete(m.id); } catch (e) { console.warn(e); }
    mods.push({ m: { id: m.id, short: m.short, name: m.name }, lectures, complete });
  }
  const state = await loadValley();
  try { return { state, next: nextRewards(state, mods) }; } catch (e) { console.warn(e); return { state, next: [] }; }
}
