/**
 * Lesson progress (pure functions).
 *
 * A section is taught in small steps: read one point, answer its question(s), answer a link-back question
 * tying it to the step before, then move on. Each subtopic asks one written question here; its others are first asked in
 * review (lessonSections). It is complete when every step has been read and every question it asks has scored 50% or had
 * its one more try. Once a lecture reaches 100% it switches to spaced recap (FSRS) and stays
 * finished: a later miss (essay, review, recap) is rescheduled by FSRS, it doesn't reopen the lecture.
 */
import { db, notifyChange } from '../db';
import type { Attempt, Item, LearnPoint, LearnSection, Lecture } from '../types';
import { isDue, retrievability } from '../engine/scheduler';
import { sectionsOf } from './lectures';
import { dueKeys, groupOf, movedLinkBack, stepKey } from './points';
import { REVIEWS_IN_ANKI } from '../anki';

export const CORRECT = 0.7;
const EXPLAIN_SHARE = 0.1;

/** Done with for this lesson: half right or better, or already re-asked once in the same session. One under 70% returns through FSRS reviews in a day or two. */
const settled = (l?: { score: number; retry?: boolean }) => !!l && (l.score >= 0.5 || !!l.retry);

/** The latest answer per question; `once` = some answer to it was settled, so a finished lecture stays finished. */
export type Latest = Map<string, { score: number; at: number; retry?: boolean; once?: boolean }>;

export function latestScores(attempts: Attempt[]): Latest {
  const m: Latest = new Map();
  for (const a of attempts) {
    if (a.elaboration) continue;
    const cur = m.get(a.itemId);
    const mine = { score: a.disputed ? 1 : a.score, at: a.at, retry: a.retry };
    const once = !!cur?.once || settled(mine) || !!a.extra; // (first met in review: a miss there doesn't reopen its lesson)
    m.set(a.itemId, { ...(!cur || a.at > cur.at ? mine : cur), once });
  }
  return m;
}

export function liveItems(section: LearnSection, items: Map<string, Item>): Item[] {
  return section.itemIds.map((id) => items.get(id)).filter((i): i is Item => !!i && i.status === 'active' && !movedLinkBack(i));
}

const QUICK: Item['type'][] = ['cloze', 'mcq', 'multi', 'order'];
/** Answered in seconds and marked on the device: what lessons ask between steps, and review asks where a topic has one. */
export const isQuick = (i: Pick<Item, 'type'>) => QUICK.includes(i.type);

/** Written questions in a lesson: one closes a section, in at most this many of a lecture's sections. */
export const LESSON_WRITTEN = 4;
/** Lectures begun before 1 Jan 2027 keep a written question per subtopic, or a finished one could reopen. */
const OLD_RULE = new Set([1, 2, 3, 4].flatMap((n) => [`LIFE50011-L${n}`, `LIFE50016-L${n}`]));
export const closesWithWritten = (s: Pick<LearnSection, 'lectureId'>) => !OLD_RULE.has(s.lectureId);

/**
 * The written question that closes each section: one linking the whole section, else one on a subtopic with no quick question,
 * then the most examinable and the longest. `asked`: in the lesson; the other sections' are the first new ones in review.
 * Never by what's been answered (one answered and since retired still counts), so a finished lecture stays finished.
 */
export function closingQuestions(sections: LearnSection[], items: Map<string, Item>): Map<string, { item: Item; asked: boolean }> {
  const marks = (i: Item) => (i.rubric ?? []).reduce((n, r) => n + r.marks, 0);
  const out = new Map<string, { item: Item; asked: boolean }>(), byLecture = new Map<string, { item: Item; s: LearnSection }[]>();
  for (const s of sections) {
    if (!closesWithWritten(s)) continue;
    const mine = s.itemIds.map((id) => items.get(id)).filter((i): i is Item => !!i && !movedLinkBack(i));
    const quick = new Set(mine.filter((i) => isQuick(i) && i.status === 'active').map(groupOf)), place = askOrder(s);
    const rank = (i: Item) => ((i.pointIndex ?? -1) < 0 ? 0 : (quick.has(groupOf(i)) ? 3 : 1) + Number(i.kind === 'link'));
    const item = mine.filter((i) => i.type === 'short' && (i.status === 'active' || (i.status === 'retired' && i.seenCount > 0)))
      .sort((a, b) => rank(a) - rank(b) || (place.get(a.id) ?? place.size) - (place.get(b.id) ?? place.size) || marks(b) - marks(a) || b.level - a.level || (a.id < b.id ? -1 : 1))[0];
    if (item) byLecture.set(s.lectureId, [...(byLecture.get(s.lectureId) ?? []), { item, s }]);
  }
  for (const list of byLecture.values()) {
    list.sort((a, b) => Number(!!b.s.repeats?.ask) - Number(!!a.s.repeats?.ask) /* (not a leftover section whose ILO has moved to another lecture) */ || marks(b.item) - marks(a.item) || shownSteps(b.s).length - shownSteps(a.s).length || (a.s.id < b.s.id ? -1 : 1));
    list.forEach(({ item, s }, n) => out.set(s.id, { item, asked: n < LESSON_WRITTEN }));
  }
  return out;
}
/** Subtopics whose answered written question was replaced by a new version (learn/variants.ts), which only review asks. */
const replacedGroups = (items: Map<string, Item>) =>
  new Set([...items.values()].filter((i) => i.type === 'short' && i.seenCount > 0 && i.cacheKey.startsWith('variant|')).map(groupOf));

/**
 * Fast pass: the same sections, asking only their quick questions. A subtopic with none keeps one written question, as
 * only subtopics you've answered come back in review: the one you've already answered, so a finished lecture stays finished, and
 * none once that has been replaced by a new version (as in lessonSections). It uses synced data only, so every device agrees.
 * For reading progress only: never save what this returns, or the held-back questions would leave the lesson.
 */
export function fastSections(sections: LearnSection[], items: Map<string, Item>): LearnSection[] {
  const step = (i: Item) => ((i.pointIndex ?? -1) >= 0 ? i.pointIndex! : Infinity);
  const plain = (i: Item) => i.type === 'short' && i.kind !== 'link';
  const replaced = replacedGroups(items);
  return sections.map((s) => {
    const live = liveItems(s, items);
    const keep = new Set(live.filter((i) => QUICK.includes(i.type)).map((i) => i.id));
    const covered = new Set([...replaced, ...live.filter((i) => keep.has(i.id)).map(groupOf)]);
    const byStep = [...live].sort((a, b) => Number(b.seenCount > 0) - Number(a.seenCount > 0) || Number(plain(b)) - Number(plain(a)) || (step(a) === step(b) ? 0 : step(a) - step(b)) || (a.id < b.id ? -1 : 1));
    for (const i of byStep) {
      const g = groupOf(i);
      // (a question not matched to a step yet isn't a subtopic: joinSubtopics gives it one)
      if (!g?.startsWith('sg_') || covered.has(g)) continue;
      covered.add(g);
      keep.add(i.id);
    }
    return { ...s, itemIds: s.itemIds.filter((id) => keep.has(id)) };
  });
}

/**
 * What a lesson asks: its quick questions, and a written one to close a section (closingQuestions). Pass all of a lecture's
 * sections, as only some get one. The written and calculation questions left out are asked in review.
 * In a lecture begun under the old rule, everything but the extra written questions. Each subtopic keeps one: one you've already answered (so a
 * finished lecture stays finished if its question is retired), else the most examinable once a merged lecture's have been
 * ordered (`repeats.ask`), else the most demanding that isn't a link-back; none once the
 * answered one has been replaced by a new version (learn/variants.ts), which is asked in review only. The others
 * are first asked in review (points.ts reviewable). For reading progress only: never save what this returns, or the
 * held-back questions would leave the lesson. `fast`: the fast pass lesson instead.
 */
export function lessonSections(sections: LearnSection[], items: Map<string, Item>, fast = false): LearnSection[] {
  if (fast) return fastSections(sections, items).map((s) => trimMerged(s, items));
  const replaced = replacedGroups(items), closing = closingQuestions(sections, items);
  return sections.map((s) => {
    if (closesWithWritten(s)) {
      const quick = new Set(liveItems(s, items).filter(isQuick).map((i) => i.id)), last = closing.get(s.id);
      const trimmed = trimMerged({ ...s, itemIds: s.itemIds.filter((id) => quick.has(id)) }, items);
      return last?.asked && last.item.status === 'active' ? { ...trimmed, itemIds: [...trimmed.itemIds, last.item.id] } : trimmed;
    }
    const place = askOrder(s), unplaced = place.size + 1;
    const rank = (i: Item) => (i.seenCount > 0 ? 1e6 : 0) + (unplaced - (place.get(i.id) ?? unplaced)) * 100 + (i.kind === 'link' ? 0 : 10) + i.level;
    const best = new Map<string, Item>(), written = liveItems(s, items).filter((i) => i.type === 'short' && groupOf(i));
    for (const i of written) {
      const b = best.get(groupOf(i)!);
      if (!b || rank(i) > rank(b) || (rank(i) === rank(b) && i.id < b.id)) best.set(groupOf(i)!, i);
    }
    const held = new Set(written.filter((i) => replaced.has(groupOf(i)) || best.get(groupOf(i)!) !== i).map((i) => i.id));
    return trimMerged(held.size ? { ...s, itemIds: s.itemIds.filter((id) => !held.has(id)) } : s, items);
  });
}

/** A merged lecture's questions by exam value: id -> its place, 0 first (empty until chosen). */
const askOrder = (s: LearnSection) => new Map(s.repeats?.ask?.map((id, n) => [id, n]));

/**
 * Fewer steps after merging (learn/fold.ts), so proportionally fewer questions: a subtopic (or the end of the section) with half its
 * steps left adds half its questions to what the section asks. Answered ones stay, every subtopic keeps one (it brings the
 * others into review), then the most examinable (`repeats.ask`, chosen by the write-ahead computer), then one per step shown, then
 * the next most examinable (until it has chosen: a quick question where a merged step used to be). The rest are first asked in review.
 */
function trimMerged(s: LearnSection, items: Map<string, Item>): LearnSection {
  if (!s.points.some(isFolded)) return s;
  const live = liveItems(s, items), step = (i: Item) => i.pointIndex ?? -1;
  const group = (i: Item) => (step(i) >= 0 ? groupOf(i)! : 'end');
  const place = askOrder(s);
  const value = (i: Item) => place.get(i.id) ?? place.size + (step(i) >= 0 && isFolded(s.points[step(i)]) && QUICK.includes(i.type) ? 0 : 1);
  // (never by what's been answered, or the choice would shift during the lesson)
  const best = [...live].sort((a, b) => value(a) - value(b) || Number(a.kind === 'link') - Number(b.kind === 'link') || (a.id < b.id ? -1 : 1));

  let room = 0;
  for (const g of new Set(live.map(group))) {
    const steps = s.points.filter((p, k) => (!p.repeatOf || isFolded(p)) && (g === 'end' || groupOf({ id: '', sectionId: s.id, pointIndex: k }) === g));
    const shown = steps.filter((p) => !p.repeatOf).length;
    const n = live.filter((i) => group(i) === g).length;
    room += Math.min(n, Math.max(1, g === 'end' ? 0 : shown, Math.ceil((n * shown) / (steps.length || 1))));
  }
  const onShown = (i: Item) => step(i) >= 0 && !s.points[step(i)].repeatOf;
  const firstOf = <K,>(xs: Item[], key: (i: Item) => K) => { const had = new Set<K>(); return xs.filter((i) => !had.has(key(i)) && had.add(key(i))); };
  const order = [
    ...firstOf(place.size ? best : [...best.filter(onShown), ...best], group),
    ...(place.size ? best.slice(0, Math.ceil(room / 2)) : []), // a small step may then wait for review
    ...firstOf(best.filter(onShown), step),
    ...best,
  ];
  const keep = new Set(live.filter((i) => i.seenCount > 0).map((i) => i.id)), groups = new Set(live.filter((i) => keep.has(i.id)).map(group));
  for (const i of order) if (keep.size < room || !groups.has(group(i))) { keep.add(i.id); groups.add(group(i)); }
  return keep.size < live.length ? { ...s, itemIds: s.itemIds.filter((id) => keep.has(id)) } : s;
}

export interface SectionState {
  frac: number; // 0..1
  done: boolean;
  correct: number;
  total: number;
}

/** Hidden because its facts were moved into another step (learn/fold.ts), not because that one taught them already. */
export const FOLD = 'fold:';
export const isFolded = (p: LearnPoint) => !!p.repeatOf?.startsWith(FOLD);

/** The steps a lesson shows, with their stored positions: all but those an earlier step already teaches (learn/repeats.ts). */
export const shownSteps = (section: LearnSection) => section.points.map((p, k) => ({ p, k })).filter(({ p }) => !p.repeatOf);

const STOP_WORDS = new Set(['that', 'this', 'with', 'from', 'what', 'which', 'when', 'where', 'their', 'there', 'they', 'have', 'been', 'were', 'will', 'would', 'into', 'about', 'than', 'then', 'also', 'only', 'some', 'each', 'does', 'just', 'most', 'more', 'your']);
const wordsOf = (t: string) => new Set((t.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !STOP_WORDS.has(w)));

/**
 * The lesson step a question is about: its own step (or the step a merged or folded one repeats), else the step in its
 * section that shares the most words with the question (topic questions have no step). Null when nothing fits.
 */
export function stepForQuestion(sections: LearnSection[], it: Item): { secId: string; k: number } | null {
  const sec = sections.find((s) => s.id === it.sectionId);
  if (!sec) return null;
  const k = it.pointIndex ?? -1;
  const repeat = k >= 0 ? sec.points[k]?.repeatOf : undefined;
  if (k >= 0 && sec.points[k] && !repeat) return { secId: sec.id, k };
  if (repeat) {
    // a merged step is not shown: go to the step it repeats (folded steps name the step they were moved into)
    const key = repeat.replace(/^fold:/, '');
    for (const s of sections) for (let j = 0; j < s.points.length; j++) if (stepKey(s.id, j) === key) return { secId: s.id, k: j };
    return { secId: sec.id, k };
  }
  const q = wordsOf(it.prompt);
  let best: { secId: string; k: number } | null = null, bestN = 0;
  for (const { k: j, p } of shownSteps(sec)) {
    const n = [...wordsOf(p.text)].filter((w) => q.has(w)).length;
    if (n > bestN) { bestN = n; best = { secId: sec.id, k: j }; } // strictly more: ties keep the earlier step
  }
  return best;
}

/**
 * How many steps of a section have been read (older sections only recorded "read it all"). Once you've started,
 * hidden repeats straight after the last step you read count as passed.
 */
export function readToOf(section: LearnSection): number {
  const n = section.points.length;
  let r = Math.min(n, Math.max(section.readTo ?? 0, section.seenAt ? n : 0));
  while (r > 0 && r < n && section.points[r].repeatOf) r++;
  return r;
}

/** Every step read: the write-ahead computer's lesson jobs leave these sections as you learned them (its question and review jobs don't). */
export const covered = (secs: LearnSection[]) => secs.length > 0 && secs.every((s) => readToOf(s) >= s.points.length);

/** Mark a section read up to step `k` (one with no steps: seen). Always edits the stored section: the lesson's own copy may be trimmed (lessonSections). */
export async function markRead(sectionId: string, k: number): Promise<void> {
  const d = await db();
  const cur = await d.get('sections', sectionId);
  if (!cur) return;
  const n = cur.points.length;
  const readTo = readToOf({ ...cur, readTo: Math.max(readToOf(cur), k + 1) }); // also passes hidden repeats that follow
  await d.put('sections', { ...cur, readTo, seenAt: readTo >= n ? cur.seenAt ?? Date.now() : cur.seenAt, updatedAt: Date.now() });
  notifyChange();
}

export function sectionState(section: LearnSection, items: Map<string, Item>, latest: Latest): SectionState {
  const live = liveItems(section, items);
  const n = section.points.length;
  const read = n ? readToOf(section) / n : section.seenAt ? 1 : 0;
  const correct = live.filter((i) => settled(latest.get(i.id))).length;
  const total = live.length;
  const frac = EXPLAIN_SHARE * read + (1 - EXPLAIN_SHARE) * (total ? correct / total : read);
  return { frac, done: read >= 1 && correct === total, correct, total };
}

export interface LectureState {
  frac: number;
  done: boolean;
  started: boolean;
  sections: number; // generated so far
  expected: number; // one per ILO
  currentSectionId?: string;
  due: number; // recap questions due now
}

export function lectureState(lecture: Lecture, sections: LearnSection[], items: Map<string, Item>, latest: Latest, now = new Date()): LectureState {
  const mine = sectionsOf(lecture, sections);
  const expected = Math.max(lecture.iloIds.length, mine.length, 1);
  let sum = 0;
  let current: string | undefined;
  let started = false;
  for (const s of mine) {
    const st = sectionState(s, items, latest);
    sum += st.frac;
    if (st.frac > 0) started = true;
    if (!st.done && !current) current = s.id;
  }
  const frac = sum / expected;
  // finished = every step read and every question settled at some point
  const finished = mine.every((s) => liveItems(s, items).every((i) => latest.get(i.id)?.once)
    && (s.points.length ? readToOf(s) >= s.points.length : !!s.seenAt));
  const done = mine.length >= lecture.iloIds.length && mine.length > 0 && (!current || finished);
  const due = done
    ? dueKeys(mine.flatMap((s) => liveItems(s, items)), now).size
    : 0;
  return { frac: done ? 1 : Math.min(frac, 0.99), done, started, sections: mine.length, expected, currentSectionId: done ? undefined : current, due };
}

export type LessonStep = { kind: 'read'; index: number } | { kind: 'item'; item: Item; review: boolean } | null;

/**
 * The next step inside a section, taught one point at a time:
 *   read step k → its own questions → its link-back question → (a wrong answer from earlier, retried) → read step k+1 …
 * then end-of-section questions (the written one last), then anything still wrong, once more (a question missed twice is left to the FSRS reviews from tomorrow). Every 5th question in a
 * row from this section is a spaced review from an earlier section or the previous lecture.
 */
export function nextLessonStep(opts: {
  section: LearnSection;
  items: Map<string, Item>;
  latest: Latest;
  askedThisSitting: string[];
  reviewPool: Item[];
  now?: Date;
}): LessonStep {
  const { section, items, latest, askedThisSitting } = opts;
  const n = section.points.length;
  const readTo = readToOf(section);
  if (n === 0) return section.seenAt ? null : { kind: 'read', index: 0 };
  if (readTo === 0) return { kind: 'read', index: shownSteps(section)[0]?.k ?? 0 };
  const live = liveItems(section, items);
  const last = askedThisSitting[askedThisSitting.length - 1];
  const unanswered = live.filter((i) => !latest.has(i.id));
  const wrong = live.filter((i) => latest.has(i.id) && !settled(latest.get(i.id)));

  const sinceReview = (() => {
    let k = 0;
    for (let j = askedThisSitting.length - 1; j >= 0; j--) {
      if (!live.some((i) => i.id === askedThisSitting[j])) break;
      k++;
    }
    return k;
  })();
  const review = (): LessonStep => {
    if (REVIEWS_IN_ANKI || sinceReview < 5 || !opts.reviewPool.length) return null;
    const now = opts.now ?? new Date();
    const asked = new Set(askedThisSitting);
    const pool = opts.reviewPool.filter((i) => i.status === 'active' && !asked.has(i.id));
    pool.sort((a, b) => Number(isDue(b.card, now)) - Number(isDue(a.card, now)) || retrievability(a.card, now) - retrievability(b.card, now));
    return pool[0] ? { kind: 'item', item: pool[0], review: true } : null;
  };

  // questions on the steps read so far: the step's own questions first, then its link-back
  const atSteps = unanswered
    .filter((i) => (i.pointIndex ?? -1) >= 0 && (i.pointIndex ?? 0) < readTo && !(i.type === 'short' && closesWithWritten(section)))
    .sort((a, b) => (a.pointIndex ?? 0) - (b.pointIndex ?? 0) || Number(a.kind === 'link') - Number(b.kind === 'link'));
  if (atSteps.length) return review() ?? { kind: 'item', item: atSteps[0], review: false };
  if (readTo < n) {
    // before the next step, retry something you got wrong a little while ago
    const recent = new Set(askedThisSitting.slice(-2));
    // one retry per miss (under 50%): a missed retry isn't asked again here (the end of the section re-asks it once)
    const retry = wrong.filter((i) => !recent.has(i.id) && latest.get(i.id)!.score < 0.5 && !latest.get(i.id)!.retry).sort((a, b) => latest.get(a.id)!.at - latest.get(b.id)!.at)[0];
    if (retry) return { kind: 'item', item: retry, review: false };
    return { kind: 'read', index: readTo };
  }
  const ordered = [
    ...unanswered.sort((a, b) => (closesWithWritten(section) ? Number(a.type === 'short') - Number(b.type === 'short') : 0) || (a.pointIndex ?? 99) - (b.pointIndex ?? 99)),
    ...wrong.sort((a, b) => latest.get(a.id)!.at - latest.get(b.id)!.at),
  ];
  if (!ordered.length) return null;
  const r = review();
  if (r) return r;
  return { kind: 'item', item: ordered.find((i) => i.id !== last) ?? ordered[0], review: false };
}

// ---------------- time estimates ----------------

export type Pace = Record<Item['type'], number>; // seconds per question, including reading the feedback
export const DEFAULT_PACE: Pace = { cloze: 30, mcq: 35, order: 50, short: 100, multi: 60, number: 120 };
const READ_WPM = 180;
const UNWRITTEN_ILO_SECS = 9 * 60; // a section not written yet

/** Your own pace: the median time you take per question type (after 5 answers of that type). */
export function paceFrom(attempts: Attempt[], items: Map<string, Item>): Pace {
  const by = new Map<string, number[]>();
  for (const a of attempts) {
    const it = items.get(a.itemId);
    if (a.elaboration || !it || !(a.durationMs > 0)) continue;
    by.set(it.type, [...(by.get(it.type) ?? []), a.durationMs / 1000]);
  }
  const out = { ...DEFAULT_PACE };
  for (const t of Object.keys(out) as Item['type'][]) {
    const xs = (by.get(t) ?? []).sort((x, y) => x - y);
    if (xs.length >= 5) out[t] = Math.round(Math.min(300, Math.max(8, xs[Math.floor(xs.length / 2)])) + 12);
  }
  return out;
}

const pointSecs = (text: string) => 8 + (text.split(/\s+/).length / READ_WPM) * 60;

/** Seconds a whole written section takes at your pace: its steps plus its questions (with the usual allowance for repeats). */
const sectionSecs = (s: LearnSection, items: Map<string, Item>, pace: Pace) =>
  shownSteps(s).reduce((t, { p }) => t + pointSecs(p.text), 0) + liveItems(s, items).reduce((t, it) => t + (pace[it.type] ?? 40) * 1.15, 0);

/**
 * Estimated minutes for a lecture's lesson: in total, and what is left (unread steps, unanswered or wrong questions).
 * `all`: the module's sections, so a lecture with nothing written yet is estimated from your pace on the others.
 */
export function lectureMinutes(lecture: Lecture, sections: LearnSection[], items: Map<string, Item>, latest: Latest, pace: Pace = DEFAULT_PACE, all: LearnSection[] = sections): { total: number; left: number; recap: number } {
  const mine = sectionsOf(lecture, sections);
  let total = 0, left = 0, recap = 0;
  const now = new Date();
  for (const s of mine) {
    const readTo = readToOf(s);
    shownSteps(s).forEach(({ p, k }) => {
      const t = pointSecs(p.text);
      total += t;
      if (k >= readTo) left += t;
    });
    for (const it of liveItems(s, items)) {
      const t = pace[it.type] ?? 40;
      const sc = latest.get(it.id)?.score;
      total += t * 1.15; // includes the usual allowance for repeats
      if (sc === undefined) left += t * 1.15; // allowance for repeats
      else if (!settled(latest.get(it.id))) left += t;
      if (it.seenCount > 0 && isDue(it.card, now)) recap += t;
    }
  }
  // sections not written yet: like this lecture's written ones on average, else the module's, else a default
  const written = all.filter((s) => s.points.length);
  const perSection = mine.length ? total / mine.length
    : written.length ? written.reduce((t, s) => t + sectionSecs(s, items, pace), 0) / written.length
    : UNWRITTEN_ILO_SECS;
  const missing = Math.max(0, lecture.iloIds.length - mine.length) * perSection;
  const T = Math.ceil((total + missing) / 60);
  return { total: T, left: Math.min(T, Math.ceil((left + missing) / 60)), recap: Math.ceil(recap / 60) };
}

export function fmtMin(m: number): string {
  if (m < 60) return `${Math.max(1, m)} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/**
 * What to ask next inside a section: unanswered questions in teaching order, then link questions, then
 * anything you got wrong (re-asked once, then left to the FSRS reviews). Every 4th question is a spaced review from earlier.
 */
export function nextLessonItem(opts: {
  section: LearnSection;
  items: Map<string, Item>;
  latest: Latest;
  askedThisSitting: string[];
  reviewPool: Item[]; // completed earlier sections of this lecture + previous lectures
  now?: Date;
}): { item: Item; review: boolean } | null {
  const { section, items, latest, askedThisSitting } = opts;
  const live = liveItems(section, items);
  const last = askedThisSitting[askedThisSitting.length - 1];
  const pending = live.filter((i) => !settled(latest.get(i.id)));
  if (!pending.length) return null;
  const sinceReview = (() => {
    let n = 0;
    for (let k = askedThisSitting.length - 1; k >= 0; k--) {
      if (!live.some((i) => i.id === askedThisSitting[k])) break;
      n++;
    }
    return n;
  })();
  if (!REVIEWS_IN_ANKI && sinceReview >= 4 && opts.reviewPool.length) {
    const now = opts.now ?? new Date();
    const asked = new Set(askedThisSitting);
    const pool = opts.reviewPool.filter((i) => i.status === 'active' && !asked.has(i.id));
    pool.sort((a, b) => Number(isDue(b.card, now)) - Number(isDue(a.card, now)) || retrievability(a.card, now) - retrievability(b.card, now));
    if (pool[0]) return { item: pool[0], review: true };
  }
  const unanswered = pending.filter((i) => !latest.has(i.id));
  const ordered = [
    ...unanswered.filter((i) => i.kind !== 'link').sort((a, b) => (a.pointIndex ?? 0) - (b.pointIndex ?? 0)),
    ...unanswered.filter((i) => i.kind === 'link'),
    ...pending.filter((i) => latest.has(i.id)).sort((a, b) => latest.get(a.id)!.at - latest.get(b.id)!.at),
  ];
  // don't ask the exact same question twice in a row if there is anything else
  const pick = ordered.find((i) => i.id !== last) ?? ordered[0];
  return { item: pick, review: false };
}
