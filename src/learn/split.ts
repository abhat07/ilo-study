/**
 * Transcripts that hold two lectures (one recording of a double session). Free, on-device checks find the
 * likely change of lecture; nothing is split until you approve the point (or pick another) in the app.
 *
 * Checks at each gap between passages: a long pause in the recording, words that open a lecture ("welcome
 * back", "in today's lecture") or close one ("see you next time", "take a break"), and how much the topic
 * words change. Points near the middle get a small bonus, since the two lectures are usually similar lengths.
 *
 * Splitting turns the transcript into two transcript files named for the two lectures, uploaded the normal
 * way, then removes the original. Its questions move to the part that holds their quote (see relinkSplit).
 */
import { byModule, db, notifyChange } from '../db';
import { ingestFiles, mapModule, removeFile, type IngestResult } from '../ingest/pipeline';
import { tokens } from '../ingest/lexical';
import { quoteInPassage } from '../ingest/text';
import type { Chunk, Lecture } from '../types';
import { buildLectures, lectureNumbers, lectureNumbersForUpload } from './lectures';
import { isTranscript, redoUnstartedSections } from './sections';

export const SPLIT_PREFIX = 'split:';

/** A possible split: the second lecture starts at passage `index`. */
export interface Candidate {
  index: number;
  score: number;
  reasons: string[];
}

export interface SplitProposal {
  fileId: string;
  moduleId: string;
  fileName: string;
  /** suggested point (passage index where the second lecture starts) */
  index: number;
  /** lecture numbers for the two parts */
  lectures: [number, number];
  /** true when the checks found a clear break; false for a best guess (e.g. a file named "Lectures 7-8") */
  detected: boolean;
}

const OPEN = /\b(welcome back|welcome to (?:the |this |today'?s )?(?:second |next )?(?:lecture|session|part)|(?:this|today'?s|the) (?:second|next) lecture|in (?:this|today'?s) lecture|lecture (?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d{1,2})\b|good (?:morning|afternoon)|let'?s (?:get started|make a start|start again|begin)|(?:okay|ok|right),? (?:so )?(?:let'?s|we'?ll) (?:start|begin|carry on|continue|get going)|part two|second half)/i;
const CLOSE = /\b(that'?s (?:it|all) for (?:today|now|this (?:lecture|part|session|half))|see you (?:next|after|in|on|later)|(?:take|have) a (?:quick |short |little |\d+[- ]minute |five[- ]minute |ten[- ]minute )?break|(?:five|ten|5|10)[- ]minute break|we'?ll (?:stop|break|leave it) (?:there|here)|thanks? (?:you )?(?:very much|everyone|all)|any questions)/i;

const startOf = (c: Pick<Chunk, 'locator'>) => (c.locator.kind === 'time' ? c.locator.start : c.locator.kind === 'section' ? c.locator.section : 0);
const endOf = (c: Pick<Chunk, 'locator'>) => (c.locator.kind === 'time' ? c.locator.end : startOf(c));

function cosine(a: string[], b: string[]): number {
  const fa = new Map<string, number>(), fb = new Map<string, number>();
  for (const w of a) fa.set(w, (fa.get(w) ?? 0) + 1);
  for (const w of b) fb.set(w, (fb.get(w) ?? 0) + 1);
  let dot = 0, na = 0, nb = 0;
  for (const [w, x] of fa) { na += x * x; dot += x * (fb.get(w) ?? 0); }
  for (const x of fb.values()) nb += x * x;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Score every gap between passages (in transcript order). Best first. Fewer than 6 passages: none. */
export function detectBreaks(chunks: Pick<Chunk, 'text' | 'locator'>[]): Candidate[] {
  const n = chunks.length;
  if (n < 6) return [];
  const toks = chunks.map((c) => tokens(c.text));
  const W = 3;
  const lo = Math.max(1, Math.floor(n * 0.15)), hi = Math.min(n - 1, Math.ceil(n * 0.85));
  const shift: number[] = [];
  for (let i = lo; i <= hi; i++) shift.push(1 - cosine(toks.slice(Math.max(0, i - W), i).flat(), toks.slice(i, i + W).flat()));
  const mean = shift.reduce((s, x) => s + x, 0) / shift.length;
  const sd = Math.sqrt(shift.reduce((s, x) => s + (x - mean) ** 2, 0) / shift.length) || 1;
  const out: Candidate[] = [];
  for (let i = lo; i <= hi; i++) {
    const reasons: string[] = [];
    let score = 0;
    const prev = chunks[i - 1], cur = chunks[i];
    if (cur.locator.kind === 'time') {
      const gap = startOf(cur) - endOf(prev);
      if (gap >= 90) { score += Math.min(gap / 60, 15); reasons.push(`${Math.round(gap / 60)}-minute pause in the recording`); }
    }
    const open = cur.text.slice(0, 300).match(OPEN);
    if (open) { score += 6; reasons.push(`starts with “${open[0]}”`); }
    const close = prev.text.slice(-300).match(CLOSE);
    if (close) { score += 4; reasons.push(`the part before ends with “${close[0]}”`); }
    const z = (shift[i - lo] - mean) / sd;
    if (z > 0) score += Math.min(z, 3) * 2;
    if (z > 1.5) reasons.push('the topic changes');
    score += 2 * (1 - Math.abs(i / n - 0.5) * 2);
    out.push({ index: i, score, reasons });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** A score this high means a real break (a long pause or lecture-opening words near the middle), not a guess. */
export const DETECTED = 7;

/** Passages of a transcript file, in recording order. */
export async function transcriptChunks(fileId: string): Promise<Chunk[]> {
  const cs = (await (await db()).getAllFromIndex('chunks', 'byFile', fileId)).filter((c) => c.status === 'active');
  return cs.sort((a, b) => startOf(a) - startOf(b));
}

/**
 * Look for two lectures in a transcript and, if found (or `force`), save a proposal for you to approve.
 * Files named for two lectures ("Lectures 7-8") always get one. Returns the proposal, or null.
 */
export async function proposeSplit(fileId: string, force = false): Promise<SplitProposal | null> {
  const d = await db();
  const f = await d.get('files', fileId);
  if (!f || f.status !== 'active') return null;
  const best = detectBreaks(await transcriptChunks(fileId))[0];
  if (!best) return null;
  const nums = lectureNumbers(f.name);
  const named = nums.length === 2;
  const detected = best.score >= DETECTED;
  if (!force && !detected && !named) return null;
  const first = nums[0] || (await lectureOf(f.moduleId, fileId))?.number || 1;
  const p: SplitProposal = { fileId, moduleId: f.moduleId, fileName: f.name, index: best.index, lectures: [first, named ? nums[1] : first + 1], detected };
  await d.put('kv', p, SPLIT_PREFIX + fileId);
  notifyChange();
  return p;
}

async function lectureOf(moduleId: string, fileId: string): Promise<Lecture | undefined> {
  return (await byModule('lectures', moduleId)).find((l) => l.fileIds.includes(fileId) && l.number);
}

/** A folder upload that already ties this transcript to one lecture ("L13 …/transcript L13.srt") is already split. */
export const alreadyOneLecture = (f: { name: string; relPath?: string }): boolean =>
  !!f.relPath && lectureNumbersForUpload(f.relPath, f.name).length === 1;

/** After an upload: check each new transcript for two lectures. Returns how many proposals were made. */
export async function checkNewTranscripts(moduleId: string, results: IngestResult[]): Promise<number> {
  const added = new Set(results.filter((r) => r.outcome === 'added' || r.outcome === 'updated').map((r) => r.fileName));
  if (!added.size) return 0;
  const files = (await byModule('files', moduleId)).filter((f) => f.status === 'active' && added.has(f.name));
  let n = 0;
  for (const f of files) {
    if (!isTranscript(f) || lectureNumbers(f.name).length > 3 || alreadyOneLecture(f)) continue;
    if (await proposeSplit(f.id)) n++;
  }
  return n;
}

/** Proposals waiting for your answer in this module. */
export async function pendingSplits(moduleId: string): Promise<SplitProposal[]> {
  const d = await db();
  const keys = (await d.getAllKeys('kv')).map(String).filter((k) => k.startsWith(SPLIT_PREFIX));
  const out: SplitProposal[] = [];
  for (const k of keys) {
    const p = (await d.get('kv', k)) as SplitProposal | undefined;
    if (p?.moduleId === moduleId && (await d.get('files', p.fileId))?.status === 'active') out.push(p);
  }
  return out;
}

/** "Not two lectures": forget the proposal. */
export async function dismissSplit(fileId: string): Promise<void> {
  await (await db()).delete('kv', SPLIT_PREFIX + fileId);
  notifyChange();
}

const vttTime = (s: number) => {
  const ms = Math.round(s * 1000);
  const p = (x: number, w = 2) => String(x).padStart(w, '0');
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`;
};

/** A part of the transcript as a file the normal upload reads back into the same passages (times kept). */
export function partFile(chunks: Pick<Chunk, 'text' | 'locator'>[], name: string): File {
  const timed = chunks[0]?.locator.kind === 'time';
  const text = timed
    ? 'WEBVTT\n\n' + chunks.map((c) => `${vttTime(startOf(c))} --> ${vttTime(endOf(c))}\n${c.text}`).join('\n\n') + '\n'
    : chunks.map((c) => c.text).join('\n\n') + '\n';
  return new File([text], `${name}.${timed ? 'vtt' : 'txt'}`, { type: 'text/plain' });
}

/**
 * Split the transcript at passage `index`: the first part goes to lecture `a`, the rest to lecture `b`.
 * The original is removed only after both parts are in.
 */
export async function applySplit(fileId: string, index: number, a: number, b: number, progress: (m: string) => void = () => {}): Promise<string> {
  const d = await db();
  const f = await d.get('files', fileId);
  if (!f) throw new Error('That transcript is no longer there.');
  const chunks = await transcriptChunks(fileId);
  if (index < 1 || index >= chunks.length) throw new Error('Pick a point inside the transcript.');
  if (!(a >= 1 && b >= 1 && a !== b)) throw new Error('Give the two parts two different lecture numbers.');
  // the title without numbers or "transcript"/"lecture", so the new names only carry the lecture number
  const rest = f.name.replace(/\.[^.]+$/, '').replace(/[\d_]+/g, ' ').replace(/\b(L|transcripts?|lectures?|lect|part|first|second)\b/gi, ' ').replace(/[()\s.\-–]+/g, ' ').trim();
  const name = (n: number, part: string) => `L${n} transcript${rest ? ` - ${rest}` : ''} (${part} part)`;
  progress('Reading the two parts…');
  const { results } = await ingestFiles(f.moduleId, [partFile(chunks.slice(0, index), name(a, 'first')), partFile(chunks.slice(index), name(b, 'second'))], progress);
  const bad = results.find((r) => !['added', 'updated', 'duplicate'].includes(r.outcome));
  if (bad) throw new Error(`Couldn't split it (${bad.detail}). The transcript is unchanged.`);
  await removeFile(fileId);
  await d.delete('kv', SPLIT_PREFIX + fileId);
  progress('Matching both parts to the ILOs…');
  await mapModule(f.moduleId, progress).catch(() => null);
  await buildLectures(f.moduleId);
  await relinkSplit();
  // lessons you haven't started in either lecture are rewritten with their own half of the recording
  await redoUnstartedSections(f.moduleId, `${f.moduleId}-L${a}`);
  await redoUnstartedSections(f.moduleId, `${f.moduleId}-L${b}`);
  notifyChange();
  return `✂️ Split: the first part is now Lecture ${a}'s transcript, the second part Lecture ${b}'s.`;
}

const PART = /\((first|second) part\)\.(vtt|txt)$/;

/**
 * Splitting a transcript removes the original file, but its words live on in the two parts: point lesson steps and
 * questions at the part that holds their quote, and bring back questions retired with the original. Questions whose
 * ILO or lesson is gone stay retired. Run after a split and on start (splits made before this existed).
 */
export async function relinkSplit(): Promise<number> {
  const d = await db();
  const [chunks, files, lectures, ilos] = await Promise.all([d.getAll('chunks'), d.getAll('files'), d.getAll('lectures'), d.getAll('ilos')]);
  const live = new Set(files.filter((f) => f.status === 'active' && PART.test(f.name)).map((f) => f.id));
  const parts = chunks.filter((c) => c.status === 'active' && live.has(c.fileId));
  if (!parts.length) return 0;
  const gone = new Set(chunks.filter((c) => c.status === 'removed').map((c) => c.id));
  const known = new Set(ilos.map((i) => i.id));
  const home = (moduleId: string, quote: string) => parts.find((c) => c.moduleId === moduleId && quoteInPassage(quote, c.text));
  const now = Date.now();
  let n = 0;
  const tx = d.transaction(['items', 'sections'], 'readwrite');
  const shown = new Set<string>(); // questions of lessons you can still open
  for (const s of await tx.objectStore('sections').getAll()) {
    if (!lectures.find((l) => l.id === s.lectureId)?.iloIds.includes(s.iloId)) continue;
    s.itemIds.forEach((id) => shown.add(id));
    let moved = false;
    const points = s.points.map((p) => {
      const c = gone.has(p.chunkId) ? home(s.moduleId, p.quote) : undefined;
      if (c) moved = true;
      return c ? { ...p, chunkId: c.id } : p;
    });
    if (moved) await tx.objectStore('sections').put({ ...s, points, chunkIds: [...new Set(points.map((p) => p.chunkId))], updatedAt: now });
  }
  for (const it of await tx.objectStore('items').getAll()) {
    const lost = it.status === 'retired' && !!it.flagReason?.startsWith('File removed');
    if ((!lost && it.status !== 'active') || !gone.has(it.source.chunkId) || !it.iloIds.some((id) => known.has(id))) continue;
    if (it.sectionId && !shown.has(it.id)) continue;
    const c = home(it.moduleId, it.source.quote);
    if (!c) continue;
    const { flagReason, ...rest } = it;
    void flagReason;
    await tx.objectStore('items').put({ ...rest, status: 'active', source: { ...it.source, chunkId: c.id, fileName: c.fileName, locator: c.locator, chunkHash: c.hash }, editedAt: now });
    n++;
  }
  await tx.done;
  if (n) notifyChange();
  return n;
}

/** The "✂️" button on a lecture: propose a split of its transcript(s), even without a clear break. */
export async function proposeForLecture(lecture: Lecture): Promise<number> {
  const files = (await byModule('files', lecture.moduleId)).filter((f) => f.status === 'active' && lecture.fileIds.includes(f.id) && isTranscript(f));
  let n = 0;
  for (const f of files) if (await proposeSplit(f.id, true)) n++;
  return n;
}
