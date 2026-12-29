import { isDemo } from './mode';

export const REVIEWS_IN_ANKI = false;
export const ANKI_PATH = 'sync/anki.json';
export const ANKI_STATUS_EVENT = 'anki-status-change';
const POLL_INTERVAL = 10_000;
const POLL_LIMIT = 4 * 60_000;
export const ankiDayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export interface AnkiFile {
  v: 1;
  at: number;
  /** when Anki itself was last read: `days` is only complete up to here */
  readAt?: number;
  ok: boolean;
  problem: string | null;
  days: Record<string, Record<string, number>>;
  due: Record<string, number>;
  lectures: Record<string, { state: 'writing' | 'pending' | 'sent'; cards: number; at: number }>;
}
const CACHE = 'ilo-anki-status-v1';
export interface AnkiPollState { lectureId?: string; active: boolean; failed: boolean; writing: boolean }
let pollTimer: ReturnType<typeof setTimeout> | undefined;
let pollDeadline: ReturnType<typeof setTimeout> | undefined;
let pollGeneration = 0;
let pollState: AnkiPollState = { active: false, failed: false, writing: false };
const finishRequests = new Set<string>();
export function ankiPollState(lectureId?: string): AnkiPollState {
  return lectureId && pollState.lectureId !== lectureId ? { active: false, failed: false, writing: false } : pollState;
}
function emitStatus() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ANKI_STATUS_EVENT));
}
const valid = (x: unknown): x is AnkiFile => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const a = x as AnkiFile;
  const record = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
  return a.v === 1 && Number.isFinite(a.at) && (a.readAt === undefined || Number.isFinite(a.readAt)) && typeof a.ok === 'boolean' && (a.problem === null || typeof a.problem === 'string')
    && record(a.days) && Object.values(a.days).every((m) => record(m) && Object.values(m).every((n) => Number.isFinite(n) && n >= 0))
    && record(a.due) && Object.values(a.due).every((n) => Number.isFinite(n) && n >= 0)
    && record(a.lectures) && Object.values(a.lectures).every((l) => record(l) && ['writing', 'pending', 'sent'].includes(l.state) && Number.isFinite(l.cards) && Number.isFinite(l.at));
};
export function ankiStatus(): AnkiFile | null {
  if (isDemo()) return null;
  try { const x = JSON.parse(localStorage.getItem(CACHE) ?? 'null'); return valid(x) ? x : null; } catch { return null; }
}
export async function refreshAnkiStatus(): Promise<AnkiFile | null> {
  if (isDemo()) return null;
  try {
    const { githubRemote } = await import('./sync/sync');
    const file = await githubRemote()?.get(ANKI_PATH);
    if (!file) return ankiStatus();
    const data = JSON.parse(new TextDecoder().decode(file.bytes));
    const old = ankiStatus();
    if (valid(data) && (!old || data.at >= old.at)) localStorage.setItem(CACHE, JSON.stringify(data));
  } catch { /* a stale status is safer than losing the last good copy or failing sync */ }
  emitStatus();
  return ankiStatus();
}
export function pollForAnkiReply(lectureId: string | undefined, clickedAt: number, refresh = refreshAnkiStatus): void {
  if (isDemo()) return;
  if (pollTimer) clearTimeout(pollTimer);
  if (pollDeadline) clearTimeout(pollDeadline);
  const generation = ++pollGeneration;
  const startedAt = Date.now();
  pollState = { lectureId, active: true, failed: false, writing: false };
  emitStatus();
  pollDeadline = setTimeout(() => {
    if (generation !== pollGeneration) return;
    pollState = { lectureId, active: false, failed: !pollState.writing, writing: false };
    pollTimer = undefined;
    pollDeadline = undefined;
    emitStatus();
  }, POLL_LIMIT);
  const tick = async () => {
    if (generation !== pollGeneration) return;
    if (!pollState.active || Date.now() - startedAt >= POLL_LIMIT) {
      pollState = { lectureId, active: false, failed: !pollState.writing, writing: false };
      pollTimer = undefined;
      if (pollDeadline) clearTimeout(pollDeadline);
      pollDeadline = undefined;
      emitStatus();
      return;
    }
    const file = await refresh();
    if (generation !== pollGeneration) return;
    const lecture = lectureId ? file?.lectures[lectureId] : undefined;
    const newer = !!file && file.at > clickedAt;
    const complete = lectureId
      ? lecture?.state === 'sent' || (newer && file?.ok === false)
      : newer;
    if (newer && lecture?.state === 'writing') pollState = { lectureId, active: true, failed: false, writing: true };
    if (complete) {
      pollState = { lectureId, active: false, failed: false, writing: false };
      pollTimer = undefined;
      if (pollDeadline) clearTimeout(pollDeadline);
      pollDeadline = undefined;
      emitStatus();
      return;
    }
    if (Date.now() - startedAt >= POLL_LIMIT) {
      pollState = { lectureId, active: false, failed: !pollState.writing, writing: false };
      pollTimer = undefined;
      emitStatus();
      return;
    }
    emitStatus();
    pollTimer = setTimeout(() => { void tick(); }, POLL_INTERVAL);
  };
  pollTimer = setTimeout(() => { void tick(); }, POLL_INTERVAL);
}
export function finishLectureToAnki(lectureId: string, launch = openHelper): void {
  if (!REVIEWS_IN_ANKI || isDemo() || finishRequests.has(lectureId)) return;
  finishRequests.add(lectureId);
  launch('finish', lectureId);
}
export function openHelper(reason: 'finish' | 'send' | 'refresh' | 'upload' | 'open', lectureId?: string): void {
  if (isDemo()) return;
  const clickedAt = Date.now();
  pollForAnkiReply(lectureId, clickedAt);
  const q = new URLSearchParams({ reason });
  if (lectureId) q.set('lecture', lectureId);
  location.href = `ilo-anki://run?${q}`;
  void import('./sync/sync').then(({ syncNow }) => syncNow(`Anki ${reason}`)).catch(() => {});
}
