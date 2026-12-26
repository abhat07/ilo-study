/**
 * Your valley. Every reward is saved once, with the animal or landmark it brought, the first time it is earned. Loading
 * only counts what is saved, so nothing you did earlier can turn into a different animal later. Synced records:
 *   valley:start            {at}            when the valley first opened; streaks, levels, essays and so on count from here
 *   valley:lec:<lectureId>  {at, id, how}   a lecture reached 100%, now or in the days of the reef
 *   valley:pick:<level>     {at, id, how}   what you chose at that level-up
 *   valley:got:<event>      {at, id, how}   a streak, target, night, essay, module, season or XP reward (xp:<n>, the nth 500 XP),
 *                                           or an MCQ paper's (paper:<paper id>, and paper:<paper id>:2 for the second one 100% brings)
 * `id` is a species, or `landmark:<id>`, or empty while the reward waits for room; `upd` is when it was let in after waiting, at most one a day,
 * so that the rewards saved up can't take a whole batch of new kinds at once. "Start again" removes records from before the reset, like everything else that
 * came from answering; the next load then writes a new start.
 */
import { byModule, db, ensureModules, notifyChange, sortedModules } from '../db';
import { ESSAY_PASS, essayRecs, essayXp, hash, loadEssays, loadTries, type EssayState } from '../engine/essay';
import { computeGame, loadGame, REST_PREFIX, xpForAttempt, type GameState } from '../engine/game';
import { dayKey, midnight, type RestChoice } from '../engine/streak';
import { DONE_PREFIX, doneDays, TARGET_XP, targetStreak } from '../plan/target';
import { examDate, uploadsComplete } from '../plan/store';
import { latestScores } from '../learn/progress';
import { reviewable } from '../learn/points';
import { fieldNotes, nightAnswers, weatherFrom, type FieldNote, type Weather } from './extras';
import { PAPER_SIZE, papers, tierOf, todaysPapers } from '../engine/daily';
import { LANDMARKS, READY, type Landmark, type Ready } from './ready';
import { seasonStatus, type SeasonStatus } from './seasons';
import { SPECIES_BY_ID, type Species } from './species';

export const START_KEY = 'valley:start';
export const LEC_PREFIX = 'valley:lec:';
export const PICK_PREFIX = 'valley:pick:';
export const GOT_PREFIX = 'valley:got:';
/** Lectures finished before the valley replaced the reef. Still read, never written. */
const REEF_LEC = 'reef:lec:';
export const STREAKS = [3, 7, 14, 30, 60, 100], TARGETS = [3, 7, 14, 21], NIGHTS = [20, 60, 120, 200, 300];
/** XP earned since the valley opened that brings one animal. */
export const XP_STEP = 500;

export interface Rec { at: number; id: string; how: string; upd?: number }
/** Something earned that may not be saved yet. `place`: a landmark, unless you already have it; then an animal. */
export interface Due { key: string; how: string; at?: number; module?: Ready['module']; rare?: boolean; place?: string; only?: string; /** another of a kind you have, if there is room */ again?: boolean; /** the nth 500 XP: see xpPick */ xp?: number }

/** `key` is where the choice is saved */
export interface PaperChoice { key: string; tier: number; pct: number }
export const paperHow = (pct: number) => `${pct}% in MCQ practice`;

export interface Animal extends Species { group: string; room: number; herd?: string }
export interface Owned { animal: Animal; count: number; how: string[] }
export interface ValleyState {
  owned: Owned[];
  places: { place: Landmark; how: string }[];
  /** level-ups whose choice hasn't been made yet, and that have something to choose from */
  pending: number[];
  /** MCQ papers whose reward is yours to choose, oldest first */
  choices: PaperChoice[];
  /** rewards earned that there is no room for yet, choices included */
  waiting: number;
  creatures: number;
  /** XP still to earn before the next animal; nothing once the valley is full */
  toNext?: number;
  game: GameState;
  season: SeasonStatus;
  weather: Weather;
  notes: FieldNote[];
  /** the last three arrivals, newest first */
  recent: { key: string; name: string; id: string; how: string; at: number }[];
  /** what valley/next.ts needs to say how close each reward is */
  toward: { saved: Set<string>; streak: number; target: number; targetToday: boolean; nights: number; essays: EssayState; essaysPassed: number; /** today's MCQ papers you could still finish */ papers: { id: string; moduleId: string; short: string }[]; xp: number; perAnswer: number };
}

export const ANIMALS: Animal[] = READY.map((r) => ({ ...SPECIES_BY_ID.get(r.id)!, group: r.group, room: r.room, herd: r.herd }));
const BY_ID = new Map(ANIMALS.map((a) => [a.id, a]));
const MODULE = new Map(READY.map((r) => [r.id, r.module]));
const PLACE = 'landmark:';
export const landmarkFor = (id: string) => LANDMARKS.find((l) => PLACE + l.id === id);
export const animalFor = (id: string) => BY_ID.get(id);

/** Which animals a module's lectures bring. Same keys as the module colours (ui/fun.tsx), plus the real module codes. */
export function homeOf(short: string, id = ''): Ready['module'] | undefined {
  if (short.toUpperCase().includes('GEN') || id.includes('LIFE50011')) return 'GEN';
  if (short.toUpperCase().includes('AMB') || id.includes('LIFE50016')) return 'AMB';
  return undefined;
}

const turned = <T>(list: T[], seed: string): T[] => { const k = list.length ? hash(seed) % list.length : 0; return [...list.slice(k), ...list.slice(0, k)]; };

/** Those the world has room for, best first: a new animal (of the wanted rarity if there is one), then one more of a kind you have. The module's own come before the other's. */
export function ranked(seed: string, have: Map<string, number>, o: { module?: Ready['module']; rare?: boolean } = {}): Animal[] {
  const n = (a: Animal) => have.get(a.id) ?? 0;
  const rank = (a: Animal) => (!n(a) ? (o.rare === undefined || o.rare === (a.rarity === 'rare') ? 0 : 1) : 2) + (o.module && MODULE.get(a.id) !== o.module ? 3 : 0);
  return turned(ANIMALS.filter((a) => n(a) < a.room), seed).sort((a, b) => rank(a) - rank(b));
}

/**
 * What the nth 500 XP brings: a new kind when n is odd (Genetics and AMB in turn), one more for a herd you have when it is
 * even, and the other of the two when there is none. Nothing once every kind is here and every herd is full: `pick` then fills any other room.
 */
export function xpPick(n: number, have: Map<string, number>): string | undefined {
  const count = (a: Animal) => have.get(a.id) ?? 0, list = turned(ANIMALS, `xp:${n}`), turn = Math.floor(n / 2) % 2 ? 'AMB' : 'GEN';
  const fresh = list.filter((a) => !count(a)), kind = fresh.find((a) => MODULE.get(a.id) === turn) ?? fresh[0];
  const herd = list.filter((a) => a.herd && count(a) && count(a) < a.room).sort((a, b) => count(a) / a.room - count(b) / b.room)[0]; // the emptiest first, so they grow together
  return (n % 2 ? kind ?? herd : herd ?? kind)?.id;
}

/** Kinds you have with room for another, the emptiest herds first. */
const more = (seed: string, have: Map<string, number>) => { const n = (a: Animal) => have.get(a.id) ?? 0; return turned(ANIMALS.filter((a) => n(a) && n(a) < a.room), seed).sort((a, b) => n(a) / a.room - n(b) / b.room); };
const anyNew = (have: Map<string, number>) => ANIMALS.some((a) => !have.get(a.id));

/** The three an MCQ paper offers: at 70% more of what you have, above that new kinds, one of them rare. Filled up with whatever has room. */
export function paperOffers(c: Pick<PaperChoice, 'key' | 'tier'>, have: Map<string, number>): Animal[] {
  const all = ranked(c.key, have), fresh = all.filter((a) => !have.get(a.id));
  const best = c.tier === 70 ? more(c.key, have) : [...fresh.filter((a) => a.rarity === 'rare').slice(0, 1), ...fresh.filter((a) => a.rarity !== 'rare')];
  return [...new Set([...best, ...all])].slice(0, 3);
}

/** The three things offered at a level-up. Every fourth one offers landmarks you don't have, made up to three with animals. */
export function offersFor(level: number, have: Map<string, number>): (Animal | Landmark)[] {
  const places = level % 4 === 2 ? turned(LANDMARKS.filter((l) => !have.has(PLACE + l.id)), `landmark:${level}`) : [];
  return [...places, ...ranked(`pick:${level}`, have)].slice(0, 3);
}
export const offerId = (o: Animal | Landmark) => ('group' in o ? o.id : PLACE + o.id);

/** What a reward brings now, or nothing if the world has no room for it. */
export function pick(e: Due, have: Map<string, number>): string | undefined {
  if (e.place && !have.has(PLACE + e.place)) return PLACE + e.place;
  if (e.only && (have.get(e.only) ?? 0) < (BY_ID.get(e.only)?.room ?? 0)) return e.only;
  if (e.again && more(e.key, have).length) return more(e.key, have)[0].id;
  return (e.xp && xpPick(e.xp, have)) || ranked(e.key, have, e)[0]?.id;
}

type Kv = [string, Rec][];
async function kvPrefix<T>(prefix: string): Promise<[string, T][]> {
  const d = await db();
  const keys = (await d.getAllKeys('kv')).map(String).filter((k) => k.startsWith(prefix));
  const vals = await Promise.all(keys.map((k) => d.get('kv', k)));
  return keys.map((k, i) => [k, vals[i] as T] as [string, T]).filter(([, v]) => v != null);
}
const tally = (recs: Kv) => { const m = new Map<string, number>(); for (const [k, v] of recs) if (k !== START_KEY) m.set(v.id, (m.get(v.id) ?? 0) + 1); return m; };
const dayOf = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };

/**
 * Save what is due and not saved yet. Everything is checked again inside one transaction, because several screens can get
 * here at once. Returns the new records.
 */
async function save(due: Due[], now: number): Promise<Kv> {
  const store = (await db()).transaction('kv', 'readwrite').objectStore('kv');
  const recs: Kv = [];
  for (const k of await store.getAllKeys()) if (String(k).startsWith('valley:')) recs.push([String(k), (await store.get(k)) as Rec]);
  const had = new Set(recs.map(([k]) => k)), have = tally(recs), out: Kv = [];
  if (!had.has(START_KEY)) await store.put({ at: now }, START_KEY);
  for (const e of due) {
    if (had.has(e.key)) continue;
    const id = pick(e, have) ?? '', rec: Rec = { at: e.at ?? now, id, how: e.how }; // no room: saved as earned, and it waits
    await store.put(rec, e.key);
    have.set(id, (have.get(id) ?? 0) + 1);
    had.add(e.key);
    out.push([e.key, rec]);
  }
  const waits = recs.filter(([, r]) => r.id === '').sort(([a, x], [b, y]) => x.at - y.at || (a < b ? -1 : 1))[0];
  const next = waits && !recs.some(([, r]) => r.upd && dayKey(r.upd) === dayKey(now)) && ranked(waits[0], have)[0];
  if (next) {
    const rec: Rec = { ...waits[1], id: next.id, upd: now }; // sync keeps the later `upd` of two copies
    await store.put(rec, waits[0]);
    out.push([waits[0], rec]);
  }
  await store.transaction.done;
  if (out.length) { notifyChange(); announce(out); }
  return out;
}

const nameOf = (id: string) => landmarkFor(id)?.name ?? animalFor(id)?.name ?? '';
/** One message for each arrival, or a single one when several come together. */
export function newsFor(recs: Kv): string[] {
  const seen = recs.filter(([, r]) => nameOf(r.id)), waits = recs.filter(([, r]) => r.id === '').length;
  const held = waits ? [`Your valley is full, so ${waits === 1 ? 'this reward is' : `${waits} rewards are`} waiting for room`] : [];
  const animals = seen.filter(([, r]) => animalFor(r.id)), lectures = animals.every(([k]) => k.startsWith(LEC_PREFIX));
  if (animals.length > 2) return [`<b>${animals.length} animals</b> have arrived in your valley${lectures ? " for the lectures you've finished" : ''}`,
    ...seen.filter(([, r]) => landmarkFor(r.id)).map(([, r]) => `New landmark: <b>${nameOf(r.id)}</b>`), ...held];
  return [...seen.map(([, r]) => (landmarkFor(r.id) ? `New landmark: <b>${nameOf(r.id)}</b>` : `New in your valley: <b>${nameOf(r.id)}</b>`)), ...held];
}
function announce(recs: Kv) {
  const news = newsFor(recs);
  if (news.length && typeof CustomEvent !== 'undefined') globalThis.dispatchEvent?.(new CustomEvent('valley-news', { detail: news }));
}

type LecIn = { lectureId: string; moduleId: string; index: number; at?: number };
const forLecture = (l: LecIn, mods: { id: string; short: string }[]): Due[] => {
  const m = mods.find((x) => x.id === l.moduleId);
  return m ? [{ key: LEC_PREFIX + l.lectureId, how: `Finished a ${m.short} lecture`, at: l.at, module: homeOf(m.short, m.id), rare: l.index % 3 === 2 }] : [];
};

/** Lectures that have just reached 100% (every third one brings a rarer animal). */
export async function recordFinishedLectures(moduleId: string, rows: { lecture: { id: string; iloIds: string[] }; st: { done: boolean } }[]): Promise<void> {
  const d = await db(), done: LecIn[] = [];
  const list = rows.filter((r) => r.lecture.iloIds.length);
  for (const [index, r] of list.entries()) if (r.st.done && !(await d.get('kv', LEC_PREFIX + r.lecture.id))) done.push({ lectureId: r.lecture.id, moduleId, index });
  if (!done.length) return;
  const mods = await sortedModules();
  // lectures finished in the days of the reef keep their own date and come first
  await save([...(await reefLectures(mods)), ...done.flatMap((l) => forLecture(l, mods))], Date.now());
}
async function reefLectures(mods: { id: string; short: string }[]): Promise<Due[]> {
  const old = await kvPrefix<{ at: number; moduleId: string; index: number }>(REEF_LEC);
  return old.sort(([a, x], [b, y]) => x.at - y.at || (a < b ? -1 : 1)).flatMap(([k, v]) => forLecture({ lectureId: k.slice(REEF_LEC.length), moduleId: v.moduleId, index: v.index, at: v.at }, mods));
}

/** Everything earned and saved so far, oldest first. */
export async function savedRewards(): Promise<Kv> {
  return (await kvPrefix<Rec>('valley:')).filter(([k]) => k !== START_KEY).sort(([a, x], [b, y]) => x.at - y.at || (a < b ? -1 : 1));
}

export async function loadValley(game?: GameState, now = Date.now()): Promise<ValleyState> {
  await ensureModules();
  const d = await db();
  const [mods, attempts, sessions, items, sections, rest, tries, targets, g, saved] = await Promise.all([
    sortedModules(), d.getAll('attempts'), d.getAll('sessions'), d.getAll('items'), d.getAll('sections'), kvPrefix<RestChoice>(REST_PREFIX), loadTries(), doneDays(),
    game ? Promise.resolve(game) : loadGame(), d.get('kv', START_KEY) as Promise<{ at: number } | undefined>,
  ]);
  const start = saved?.at ?? now, day = midnight(start), rests = rest.map(([, v]) => v);
  // everything but lectures counts from the day the valley first opened
  const eXp = essayXp(tries);
  const since = computeGame(attempts.filter((a) => a.at >= day), sessions.filter((s) => s.startedAt >= day), now, rests, [], eXp.filter((e) => e.at >= day)).streakInfo;
  const targetDays = new Set([...targets].filter((k) => dayOf(k) >= day));
  const targetRun = targetStreak(targetDays, now);
  const best = targetRun.best;
  const nights = nightAnswers(attempts.filter((a) => a.at >= start));
  const counted = tries.filter((t) => t.counts && t.at >= start), essayMap = essayRecs(counted), essayState = await loadEssays(now);
  const passed = [...essayMap].filter(([, r]) => r.best >= ESSAY_PASS);
  const exams = (await Promise.all(mods.map(async (m) => ({ short: m.short, date: await examDate(m.id) })))).filter((e) => e.date)
    .map((e) => { const [y, mo, dd] = e.date.split('-').map(Number); return { short: e.short, at: new Date(y, mo - 1, dd).getTime() }; });
  // worked out, not saved: a blank browser that opens the app before its first sync would save level 1
  const before = computeGame(attempts.filter((a) => a.at < start), sessions.filter((s) => s.startedAt < start), start, rests, [...targets].filter((k) => dayOf(k) < day), eXp.filter((e) => e.at < start));
  const early = (await d.get('kv', DONE_PREFIX + dayKey(start)) as { at?: number } | undefined)?.at ?? start; // a target hit on the opening day, but before the opening
  const xp = Math.max(0, g.xp - before.xp - (early < start ? TARGET_XP : 0));
  const season = seasonStatus(now, new Map(since.days.map((x) => [x.date, x.graded])), exams);

  const got = (key: string, how: string, o: Partial<Due> = {}): Due => ({ key: GOT_PREFIX + key, how, ...o });
  // a dispute can lift a 2:1 to a high First: the 2:1's animal then counts as the second one
  const raised = new Set((await savedRewards()).map(([k]) => k));
  const due: Due[] = [
    ...(await reefLectures(mods)),
    ...STREAKS.filter((n) => since.longest >= n).map((n) => got(`streak:${n}`, `${n}-day streak`)),
    ...(since.longest >= 10 ? [got('streak:10', '10-day streak', { place: 'nesting-ground' })] : []),
    ...(since.longest >= 21 ? [got('streak:21', '21-day streak')] : []),
    ...NIGHTS.filter((n) => nights >= n).map((n) => got(`night:${n}`, `${n} answers at night`)),
    ...[...essayMap].flatMap(([id, { best }]) => [
      ...(best >= 60 && best < 70 ? [got(`essay:${id}`, 'A 2:1 in a lecture essay', { rare: false })] : []),
      ...(best >= 70 ? [got(`essay-first:${id}`, 'A First in a lecture essay', { rare: true })] : []),
      ...(best >= 80 && !raised.has(`${GOT_PREFIX}essay:${id}`) ? [got(`essay-top:${id}`, 'A high First in a lecture essay')] : []),
    ]),
    // the keys the first and fifth lecture boss used, so that nobody is paid twice
    ...(passed.length >= 1 ? [got('bosses:1', 'First essay passed', { place: 'fossil-cliff' })] : []),
    ...(passed.length >= 5 ? [got('bosses:5', '5 essays passed')] : []),
    ...TARGETS.filter((n) => best >= n).map((n) => got(`target:${n}`, `${n} days in a row on target`)),
    ...(best >= 7 ? [got('target-week', '7 days in a row on target', { place: 'fern-marsh' })] : []),
    ...season.progress.filter((p) => p.earned).map((p) => got(`season:${p.ev.id}`, `${p.ev.name} ${new Date(p.ev.from).getFullYear()}`, { only: p.ev.visitor })),
    ...Array.from({ length: Math.floor(xp / XP_STEP) }, (_, i) => got(`xp:${i + 1}`, `Every ${XP_STEP} XP`, { xp: i + 1 })),
  ];
  await save(due, now);

  // MCQ papers: 60 and 80% bring one, 70 and 90% a choice, 100% one of each. With no new kind left, 80% is a choice too
  const daily = await papers(), choices: PaperChoice[] = [], had = new Set((await savedRewards()).map(([k]) => k));
  for (const { id, p } of daily.filter((x) => x.p.done && x.p.done >= start).sort((a, b) => a.p.done! - b.p.done!)) {
    const tier = tierOf(p.pct ?? 0), one = got(`paper:${id}`, paperHow(p.pct ?? 0), { again: tier === 60, rare: tier === 100 });
    if (!tier) continue;
    const auto = tier === 60 || tier === 100 || (tier === 80 && (had.has(one.key) || anyNew(tally(await savedRewards()))));
    if (auto && !had.has(one.key)) await save([one], now);
    if (!auto || tier === 100) choices.push({ key: auto ? `${one.key}:2` : one.key, tier, pct: p.pct ?? 0 });
  }

  // a finished module needs its lectures saved first; one finished entirely before the valley opened doesn't count
  const lecs = new Map(await kvPrefix<Rec>(LEC_PREFIX)), finished: Due[] = [];
  for (const m of mods) {
    if (!(await uploadsComplete(m.id))) continue;
    const recs = (await byModule('lectures', m.id)).filter((l) => l.iloIds.length).map((l) => lecs.get(LEC_PREFIX + l.id));
    if (recs.length && recs.every(Boolean) && recs.some((r) => r!.at >= start)) finished.push(got(`module:${m.id}`, `Finished every ${m.short} lecture`, { place: 'waterfall' }));
  }
  if (finished.length) await save(finished, now);

  const recs = await savedRewards();
  const owned = new Map<string, Owned>(), places: ValleyState['places'] = [];
  for (const [, r] of recs) {
    const animal = animalFor(r.id), place = landmarkFor(r.id); // anything a newer version saved is left alone and not shown
    if (place && !places.some((p) => p.place === place)) places.push({ place, how: r.how });
    if (!animal) continue;
    const o = owned.get(r.id);
    if (o) { o.count++; if (!o.how.includes(r.how)) o.how.push(r.how); } else owned.set(r.id, { animal, count: 1, how: [r.how] });
  }
  const picked = new Set(recs.filter(([k]) => k.startsWith(PICK_PREFIX)).map(([k]) => Number(k.slice(PICK_PREFIX.length))));
  const levels: number[] = [];
  for (let l = before.level.level + 1; l <= g.level.level; l++) if (!picked.has(l)) levels.push(l);
  const keys = new Set(recs.map(([k]) => k)), counts = new Map([...owned].map(([id, o]) => [id, o.count]));
  const all = new Map([...counts, ...places.map((p) => [PLACE + p.place.id, 1] as const)]), pending = levels.filter((l) => offersFor(l, all).length);
  const unchosen = choices.filter((c) => !keys.has(c.key)), room = ranked('', counts).length > 0;
  const waiting = recs.filter(([, r]) => r.id === '').length + levels.length - pending.length + (room ? 0 : unchosen.length);
  let n = 1;
  while (keys.has(`${GOT_PREFIX}xp:${n}`)) n++;
  const toNext = room ? Math.max(1, n * XP_STEP - xp) : undefined;
  const recent = recs.filter(([, r]) => nameOf(r.id)).sort(([, a], [, b]) => (b.upd ?? b.at) - (a.upd ?? a.at)).slice(0, 3).map(([key, r]) => ({ key, name: nameOf(r.id), id: r.id, how: r.how, at: r.upd ?? r.at }));
  const graded = attempts.filter((a) => !a.elaboration && !a.quick).sort((a, b) => b.at - a.at).slice(0, 50);
  const perAnswer = graded.length ? graded.reduce((s, a) => s + xpForAttempt(a).total, 0) / graded.length : 15;
  const canAsk = await reviewable();
  return { owned: [...owned.values()], places, pending, choices: room ? unchosen : [], waiting, toNext, creatures: [...owned.values()].reduce((s, o) => s + o.count, 0), game: g, season,
    recent, toward: { saved: keys, streak: since.streak, target: targetRun.streak, targetToday: targetDays.has(dayKey(now)), nights, essays: essayState, essaysPassed: passed.length, papers: (await todaysPapers(now)).filter((x) => !x.p?.done && (x.p || x.ready >= PAPER_SIZE)).map((x) => ({ id: x.id, moduleId: x.m.id, short: x.m.short })), xp: n, perAnswer },
    weather: weatherFrom(items.filter(canAsk), g.streakInfo.studiedToday ? 0 : g.streakInfo.missedInARow, new Date(now)),
    notes: fieldNotes(sections, new Map(items.map((i) => [i.id, i])), attempts, latestScores(attempts)) };
}

/** How many of everything you have, for offersFor. */
export const countsOf = (v: Pick<ValleyState, 'owned' | 'places'>) => new Map([...v.owned.map((o) => [o.animal.id, o.count] as const), ...v.places.map((p) => [PLACE + p.place.id, 1] as const)]);

export const choosePick = (level: number, id: string) => choose(PICK_PREFIX + level, id, `Chosen at level ${level}`);
export const choosePaper = (c: PaperChoice, id: string) => choose(c.key, id, paperHow(c.pct));
async function choose(key: string, id: string, how: string): Promise<void> {
  const tx = (await db()).transaction('kv', 'readwrite');
  const fresh = !(await tx.store.get(key));
  if (fresh) await tx.store.put({ id, at: Date.now(), how } satisfies Rec, key);
  await tx.done;
  if (fresh) notifyChange();
}
