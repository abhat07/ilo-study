/**
 * Pure merge of two snapshots of the learning data (this device + the synced copy).
 *
 * Rules, chosen so nothing you did on any device is lost:
 *  - attempts, spend, events, disputes, genlog: append-only → union by id (an answer marked again: its newest mark wins)
 *  - sessions: keep the version with more answers (then the one that has ended)
 *  - modules: a confirmed module beats an unconfirmed one (a new device's blank modules must never undo ILOs
 *    confirmed elsewhere), otherwise newest update wins; each module's ILO list is taken as a whole from whichever
 *    device confirmed it most recently (so deleting an ILO on one device propagates)
 *  - files: union; removed > superseded > active (a removal or newer upload on any device wins)
 *  - chunks (passages): newest update wins
 *  - items (questions): union; most severe status wins (retired > flagged > active); the FSRS
 *    schedule and seen-count are rebuilt from the merged answers when neither side has them all;
 *    duplicate questions generated on two devices for the same passage are retired if unanswered
 *  - kv: only cached explanations, the progress-reset time, reef and valley records, rest-day choices, plan: settings, the write-ahead computer's report and core-concept picks, lecture predictions, simple lesson lines and morning briefings are synced
 *  - progress reset ("Start again"): the latest reset time wins; answers, sessions and disputes from before
 *    it are dropped and lesson reading progress recorded before it is cleared, on both sides, before merging
 *  - images (slide pictures, metadata only): union; removed wins; uploaded/pruned flags are kept once set
 */
import type { Attempt, Chunk, Dispute, GenLog, Ilo, IngestEvent, Item, LearnPoint, LearnSection, Lecture, Module, SessionRecord, SlideImage, SourceFile, SpendRecord } from '../types';
import { ALL_STORES } from '../db';
import { replayCard } from '../engine/scheduler';
import { NOT_POOL } from '../engine/generate';
import { historyOf, isProgressKey, isSyncedGameKey, RESET_KEY } from './reset';
import { capPoints, sharePointCards } from '../learn/points';
import { REPEAT_REASON } from '../learn/repeats';
import { settleFolds } from '../learn/fold';
import { readToOf } from '../learn/progress';
import { examsFrom } from '../plan/store';
import type { DailyPaper } from '../engine/daily';

export type SyncFile = Omit<SourceFile, 'blob'>;
export type SyncImage = Omit<SlideImage, 'blob'>;

export interface Snapshot {
  app: 'ilo-study';
  v: 1;
  at: number;
  stores: {
    modules: Module[];
    files: SyncFile[];
    chunks: Chunk[];
    ilos: Ilo[];
    items: Item[];
    attempts: Attempt[];
    disputes: Dispute[];
    sessions: SessionRecord[];
    spend: SpendRecord[];
    genlog: GenLog[];
    events: IngestEvent[];
    kv: { key: string; value: unknown }[];
    lectures: Lecture[];
    sections: LearnSection[];
    images: SyncImage[];
  };
}

export function emptySnapshot(): Snapshot {
  return {
    app: 'ilo-study', v: 1, at: 0,
    stores: { modules: [], files: [], chunks: [], ilos: [], items: [], attempts: [], disputes: [], sessions: [], spend: [], genlog: [], events: [], kv: [], lectures: [], sections: [], images: [] },
  };
}

// These stores were added after the original sync format and are already optional in merge/apply.
const OPTIONAL_STORES = new Set(['lectures', 'sections', 'images']);
// Only the key of each store is required: JSON drops undefined fields, so optional fields are legitimately absent.
const KEY_FIELD: Record<string, string> = { genlog: 'cacheKey', kv: 'key' };
const ARRAY_FIELDS = ['iloIds', 'options', 'distractorWhy', 'acceptedAnswers', 'steps', 'rubric', 'attemptIds', 'rejectReasons', 'fileIds', 'points', 'chunkIds', 'itemIds'];

/** Check untrusted sync data before merge code can read or write any of its records. */
export function validateSnapshot(value: unknown): asserts value is Snapshot {
  const fail = (detail: string): never => { throw new Error(`Invalid sync snapshot: ${detail}.`); };
  if (!value || typeof value !== 'object') fail('snapshot is not an object');
  const s = value as Partial<Snapshot>;
  if (s.app !== 'ilo-study') fail('app name is missing or incorrect');
  if (!Number.isFinite(s.v) || !Number.isFinite(s.at) || !s.stores || typeof s.stores !== 'object') fail('header or stores are malformed');
  const stores = s.stores as Record<string, unknown>;
  for (const name of ALL_STORES) {
    const rows = stores[name];
    if (rows === undefined && OPTIONAL_STORES.has(name)) continue;
    if (!Array.isArray(rows)) fail(`store “${name}” is missing or is not a list`);
    const records = rows as unknown[];
    for (let i = 0; i < records.length; i++) {
      const row = records[i] as Record<string, unknown>;
      if (!row || typeof row !== 'object' || Array.isArray(row)) fail(`store “${name}” record ${i + 1} is not an object`);
      const key = KEY_FIELD[name] ?? 'id';
      if (typeof row[key] !== 'string') fail(`store “${name}” record ${i + 1} has no valid “${key}”`);
      for (const field of ARRAY_FIELDS) {
        if (row[field] !== undefined && !Array.isArray(row[field])) fail(`store “${name}” record ${i + 1} has an invalid “${field}”`);
      }
    }
  }
}

/** How far a module is set up: confirmed ILOs > ILOs found but not confirmed > nothing. Nothing ever un-confirms one. */
export const moduleRank = (m: Pick<Module, 'iloStatus'>) => (m.iloStatus === 'confirmed' ? 2 : m.iloStatus === 'pending' ? 1 : 0);

function unionBy<T>(a: T[], b: T[], key: (x: T) => string, pick: (x: T, y: T) => T = (x) => x): T[] {
  const m = new Map<string, T>();
  for (const x of a) m.set(key(x), x);
  for (const y of b) {
    const k = key(y);
    const x = m.get(k);
    m.set(k, x === undefined ? y : pick(x, y));
  }
  return [...m.values()];
}

const SEVERITY: Record<Item['status'], number> = { active: 0, exam: 0, flagged: 1, retired: 2 };

const resetOf = (s: Snapshot['stores']) => Number(s.kv.find((k) => k.key === RESET_KEY)?.value ?? 0);

/** Remove progress from before a reset (see sync/reset.ts). */
function scrub(s: Snapshot['stores'], R: number): Snapshot['stores'] {
  if (!R) return s;
  return {
    ...s,
    attempts: s.attempts.filter((t) => t.at >= R),
    sessions: s.sessions.filter((x) => x.startedAt >= R),
    disputes: s.disputes.filter((x) => x.at >= R),
    // reef and valley records come from answering, so they go too (rest-day choices are settings and stay)
    kv: s.kv.filter((k) => !isProgressKey(k.key) || Number((k.value as { at?: number } | null)?.at ?? 0) >= R),
    sections: s.sections.map((x) => {
      if (x.updatedAt >= R || (!x.seenAt && !x.readTo)) return x;
      const { seenAt, readTo, ...rest } = x;
      void seenAt;
      void readTo;
      return rest;
    }),
  };
}

/**
 * Two copies of a lesson section: the newer one wins, but reading progress is kept from both, and (for the same
 * version of the lesson) questions added on one device, e.g. context questions from the computer, are kept too, so
 * reading a step on the phone can't drop them.
 */
export function mergeSection(x: LearnSection, y: LearnSection): LearnSection {
  // a written lesson beats an empty one, even one you've clicked past (its "seen" isn't progress in the real lesson)
  if (!x.points.length !== !y.points.length) return x.points.length ? x : y;
  const base = y.updatedAt > x.updatedAt || (!!y.seenAt && !x.seenAt) ? y : x;
  const other = base === x ? y : x;
  const readTo = Math.max(x.readTo ?? 0, y.readTo ?? 0);
  const same = (x.v ?? 1) === (y.v ?? 1);
  const itemIds = same ? [...base.itemIds, ...other.itemIds.filter((id) => !base.itemIds.includes(id))] : base.itemIds;
  const context = same ? Math.max(x.context ?? 0, y.context ?? 0) : base.context ?? 0;
  return { ...base, ...mergeRepeats(x, y, base), itemIds, seenAt: x.seenAt ?? y.seenAt, ...(readTo ? { readTo } : {}), ...(context ? { context } : {}) };
}

/**
 * Hidden and merged repeats (learn/repeats.ts, learn/fold.ts) come from the side checked last, whichever side is newer
 * otherwise. A step the other side has read stays shown, in the words it was read in, and when both have the same check a
 * step is hidden or merged only if both agree. (settleFolds then brings back any step whose merge was undone.)
 */
function mergeRepeats(x: LearnSection, y: LearnSection, base: LearnSection): Partial<LearnSection> {
  const first = (p: LearnPoint) => p.merged?.was ?? p.text;
  if ((!x.repeats && !y.repeats) || x.points.length !== y.points.length || x.points.some((p, k) => first(p) !== first(y.points[k]))) return {};
  const [last, other] = (y.repeats?.at ?? 0) > (x.repeats?.at ?? 0) ? [y, x] : [x, y];
  const tie = last.repeats!.at === other.repeats?.at;
  const read = readToOf(other);
  const hidden = (k: number) => last.points[k].repeatOf && (other.points[k].repeatOf || (!tie && k >= read));
  const wording = (k: number) => {
    const l = last.points[k], o = other.points[k];
    return l.text === o.text ? base.points[k] : (tie ? !o.merged : k < read) ? o : l;
  };
  return {
    repeats: last.repeats,
    points: base.points.map((_, k) => {
      const { repeatOf: _r, ...p } = wording(k);
      return hidden(k) ? { ...p, repeatOf: last.points[k].repeatOf } : p;
    }),
  };
}

type KvRow = { key: string; value: unknown };
/**
 * The same key written differently on two devices (e.g. today's target set on both before they synced).
 * Every device must pick the same one, or each would keep uploading its own: the first one written wins
 * (earliest `at`), an edit of it (later `upd`) beats the original, and otherwise the text decides.
 */
export function kvWinner(x: KvRow, y: KvRow): KvRow {
  const t = (r: KvRow) => (r.value ?? {}) as { at?: number; upd?: number };
  const [a, b] = [t(x), t(y)];
  if (x.key.startsWith('anki:send:') && (a.at ?? 0) !== (b.at ?? 0)) return (a.at ?? 0) > (b.at ?? 0) ? x : y;
  const winner = (a.at ?? 0) !== (b.at ?? 0) ? ((a.at ?? 0) < (b.at ?? 0) ? x : y)
    : (a.upd ?? 0) !== (b.upd ?? 0) ? ((a.upd ?? 0) > (b.upd ?? 0) ? x : y)
      : JSON.stringify(x.value) >= JSON.stringify(y.value) ? x : y;
  if (!x.key.startsWith('mcq:')) return winner;
  const p = x.value as DailyPaper | undefined, q = y.value as DailyPaper | undefined;
  if (!p || !q || !Array.isArray(p.ids) || !Array.isArray(q.ids) || !p.ans || !q.ans || JSON.stringify(p.ids) !== JSON.stringify(q.ids)) return winner;
  // A finished paper and its marks must survive a later save from a stale device.
  if (!!p.done !== !!q.done) return p.done ? x : y;
  if (p.done && q.done) return winner;
  const base = winner.value as DailyPaper, checked = p.ids.filter((id) => p.checked?.includes(id) || q.checked?.includes(id));
  if (!checked.length) return winner;
  const ans = { ...base.ans };
  for (const id of checked) {
    // Two devices may have checked different answers. Choose consistently even after another merge.
    const source = p.checked?.includes(id) && q.checked?.includes(id)
      ? (JSON.stringify(p.ans[id] ?? '') >= JSON.stringify(q.ans[id] ?? '') ? p : q)
      : p.checked?.includes(id) ? p : q;
    if (source.ans[id] !== undefined) ans[id] = source.ans[id];
  }
  return { ...winner, value: { ...base, ans, checked } };
}

/** Does this copy of an answer replace the other? The newest mark wins; on the same mark, a dispute not settled yet does.
 *  (Answers marked again before `markedAt` existed only have disputed: false, which beats a copy never marked again.) */
export function newerMark(a: Attempt, than: Attempt): boolean {
  const state = (t: Attempt) => (t.disputed ? 2 : t.disputed === false ? 1 : 0);
  return ((a.markedAt ?? 0) - (than.markedAt ?? 0) || state(a) - state(than)) > 0;
}

const DUP_REASON = 'Duplicate generated on another device';

export function mergeSnapshots(a: Snapshot, b: Snapshot): Snapshot {
  // snapshots written before lectures existed lack these stores
  const A0 = { ...emptySnapshot().stores, ...a.stores }, B0 = { ...emptySnapshot().stores, ...b.stores };
  const R = Math.max(resetOf(A0), resetOf(B0));
  const A = scrub(A0, R), B = scrub(B0, R);

  const modules = unionBy(A.modules, B.modules, (m) => m.id, (x, y) =>
    moduleRank(y) !== moduleRank(x) ? (moduleRank(y) > moduleRank(x) ? y : x) : (y.updatedAt ?? y.createdAt) > (x.updatedAt ?? x.createdAt) ? y : x);

  // ILO lists: per module, whole list from the side that confirmed most recently
  const ilosAtA = new Map(A.modules.map((m) => [m.id, m.ilosAt ?? 0]));
  const ilosAtB = new Map(B.modules.map((m) => [m.id, m.ilosAt ?? 0]));
  const moduleIds = new Set([...A.ilos, ...B.ilos].map((i) => i.moduleId));
  const ilos: Ilo[] = [];
  for (const mid of moduleIds) {
    const ta = ilosAtA.get(mid) ?? 0, tb = ilosAtB.get(mid) ?? 0;
    const la = A.ilos.filter((i) => i.moduleId === mid), lb = B.ilos.filter((i) => i.moduleId === mid);
    if (ta > tb) ilos.push(...la);
    else if (tb > ta) ilos.push(...lb);
    else ilos.push(...unionBy(la, lb, (i) => i.id));
  }

  const FILE_SEV = { active: 0, superseded: 1, removed: 2 } as const;
  const files = unionBy(A.files, B.files, (f) => f.id, (x, y) => (FILE_SEV[y.status] > FILE_SEV[x.status] ? y : x));
  const chunks = unionBy(A.chunks, B.chunks, (c) => c.id, (x, y) => (y.updatedAt > x.updatedAt ? y : x));
  const attempts = unionBy(A.attempts, B.attempts, (t) => t.id, (x, y) => (newerMark(y, x) ? y : x));
  const disputes = unionBy(A.disputes, B.disputes, (d) => d.id, (x, y) => (y.status === 'accepted' ? y : x));
  const sessions = unionBy(A.sessions, B.sessions, (s) => s.id, (x, y) =>
    y.attemptIds.length > x.attemptIds.length || (y.attemptIds.length === x.attemptIds.length && !!y.endedAt && !x.endedAt) ? y : x,
  );
  const spend = unionBy(A.spend, B.spend, (s) => s.id);
  const genlog = unionBy(A.genlog, B.genlog, (g) => g.cacheKey, (x, y) => (y.accepted > x.accepted ? y : x));
  const events = unionBy(A.events, B.events, (e) => e.id);
  const synced = (k: { key: string }) => k.key.startsWith('explain:') || k.key.startsWith('anki:send:') || isSyncedGameKey(k.key);
  const kv = unionBy(A.kv.filter(synced), B.kv.filter(synced), (k) => k.key, kvWinner);
  if (R) kv.push({ key: RESET_KEY, value: R });

  // Items: union, strictest status, then make the schedule consistent with the merged answers.
  const answersByItem = new Map<string, Attempt[]>();
  for (const t of attempts) {
    if (t.elaboration) continue;
    if (!answersByItem.has(t.itemId)) answersByItem.set(t.itemId, []);
    answersByItem.get(t.itemId)!.push(t);
  }
  let items = unionBy(A.items, B.items, (i) => i.id, (x, y) => {
    // content from the newer edit (e.g. the write-ahead computer's fixes); answers and schedule from the side with more answers
    // (same number: the later review, as answering one question moves the schedule of every question on its point)
    const reviewed = (i: Item) => +new Date(i.card.last_review ?? 0);
    const answered = (y.seenCount - x.seenCount || reviewed(y) - reviewed(x)) > 0 ? y : x;
    const base = { ...((y.editedAt ?? 0) > (x.editedAt ?? 0) ? y : x), card: answered.card, seenCount: answered.seenCount };
    // status: the newer edit's (so a repair or rewrite can bring a question back); the stricter one when neither is newer
    const status = (y.editedAt ?? 0) !== (x.editedAt ?? 0) ? ((y.editedAt ?? 0) > (x.editedAt ?? 0) ? y : x) : SEVERITY[y.status] > SEVERITY[x.status] ? y : x;
    const mergedFrom = [...new Set([...(x.mergedFrom ?? []), ...(y.mergedFrom ?? [])])];
    return { ...base, status: status.status, flagReason: status.flagReason ?? base.flagReason, ...(mergedFrom.length ? { mergedFrom } : {}) };
  });
  items = items.map((it) => {
    const hist = historyOf(it, answersByItem);
    if (hist.length === it.seenCount) return it; // one side already had every answer
    return { ...it, seenCount: hist.length, card: replayCard(hist, it.createdAt, !!it.core) };
  });
  // questions on one point keep one schedule, and no review lands after the exam
  items = capPoints(sharePointCards(items, answersByItem), examsFrom(kv));

  // Same passage + ILO + level generated on two devices: retire the unanswered duplicates.
  const byKey = new Map<string, Item[]>();
  for (const it of items) {
    // only review-pool questions (passage + ILO + level); lesson, context, evidence, link and past-paper ones have their own keys
    if (NOT_POOL.test(it.cacheKey)) continue;
    if (!byKey.has(it.cacheKey)) byKey.set(it.cacheKey, []);
    byKey.get(it.cacheKey)!.push(it);
  }
  const retire = new Set<string>();
  for (const group of byKey.values()) {
    const batches = new Map<number, Item[]>();
    for (const it of group) {
      const k = Math.round(it.createdAt / 60_000); // items from one generation call share a timestamp
      if (!batches.has(k)) batches.set(k, []);
      batches.get(k)!.push(it);
    }
    if (batches.size < 2) continue;
    const ranked = [...batches.values()].sort(
      (p, q) => q.reduce((s, i) => s + i.seenCount, 0) - p.reduce((s, i) => s + i.seenCount, 0) || p[0].createdAt - q[0].createdAt,
    );
    for (const batch of ranked.slice(1)) for (const it of batch) if (it.seenCount === 0 && it.status === 'active') retire.add(it.id);
  }
  items = items.map((it) => (retire.has(it.id) ? { ...it, status: 'retired' as const, flagReason: DUP_REASON } : it));
  // repair: lesson questions the duplicate check used to retire by mistake (a rewritten lesson reused the old keys)
  const liveIlos = new Set(ilos.map((i) => i.id));
  const sections = settleFolds(unionBy(A.sections, B.sections, (s) => s.id, mergeSection));
  const inLesson = new Set(sections.filter((s) => liveIlos.has(s.iloId)).flatMap((s) => s.itemIds));
  items = items.map((it) =>
    it.status === 'retired' && it.flagReason === DUP_REASON && inLesson.has(it.id) && it.iloIds.every((i) => liveIlos.has(i))
      ? { ...it, status: 'active' as const, flagReason: undefined, editedAt: Date.now() }
      : it,
  );
  // a question you answered on one device while the computer was hiding it as a repeat stays in your reviews
  items = items.map((it) => (it.status === 'retired' && it.flagReason === REPEAT_REASON && it.seenCount > 0
    ? { ...it, status: 'active' as const, flagReason: undefined, editedAt: Date.now() } : it));

  return {
    app: 'ilo-study', v: 1, at: Math.max(a.at, b.at),
    stores: {
      modules, files, chunks, ilos, items, attempts, disputes, sessions, spend, genlog, events, kv,
      lectures: unionBy(A.lectures, B.lectures, (l) => l.id, (x, y) => (y.updatedAt > x.updatedAt ? y : x)),
      images: unionBy(A.images, B.images, (i) => i.id, (x, y) => ({
        ...(y.updatedAt > x.updatedAt ? y : x),
        status: x.status === 'removed' || y.status === 'removed' ? 'removed' : 'active',
        uploaded: !!(x.uploaded || y.uploaded) || undefined,
        pruned: !!(x.pruned || y.pruned) || undefined,
      })),
      sections,
    },
  };
}

/** Stable string for change detection (sorted records, sorted keys). */
export function canonical(s: Snapshot): string {
  const sortKey = (x: any) => x.id ?? x.cacheKey ?? x.key ?? '';
  const norm = (v: any): any => {
    if (v instanceof Date) return v.toISOString();
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, norm(v[k])]));
    return v;
  };
  const stores: Record<string, unknown> = {};
  for (const [k, rows] of Object.entries(s.stores)) {
    stores[k] = norm([...(rows as any[])].sort((x, y) => String(sortKey(x)).localeCompare(String(sortKey(y)))));
  }
  return JSON.stringify(stores);
}
