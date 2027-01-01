/**
 * Past papers, kept per module and synced (kv `paper:<moduleId>:<id>`, figures as `paperfig:<paperId>:<ref>`).
 *
 * What a paper is used for (the content of future papers can be quite different, so the STYLE of assessment is
 * what matters):
 *  - its style guide (written once by the write-ahead computer, style only, never topics) steers every new
 *    lesson and review question for the module;
 *  - it is kept unseen for a mock. Only when you tap "I've sat it" do its multiple-choice questions join mixed
 *    review (tagged with the year) and its ILOs show an "examined <year>" tag (information only, no extra weight);
 *  - its essays and mark schemes are kept for essay practice later.
 */
import { byModule, db, kvGet, notifyChange } from '../db';
import type { Item } from '../types';
import { newCard } from '../engine/scheduler';
import { readPaperDocx, type PaperEssay, type PaperMcq } from './parse';

export const PAPER_PREFIX = 'paper:';
export const FIG_PREFIX = 'paperfig:';

export interface PaperRec {
  /** when it was added (never changes: sync keeps the earliest) */
  at: number;
  /** last change */
  upd: number;
  id: string;
  moduleId: string;
  fileName: string;
  title: string;
  year: number | null;
  mcqs: PaperMcq[];
  essays: PaperEssay[];
  text: string;
  /** figure refs that could be shown (others, e.g. TIFF, couldn't be converted) */
  figs: string[];
  /** when you said you'd sat it (its questions and tags are hidden until then) */
  sat?: number;
  removed?: boolean;
  /** written by the computer: how this paper assesses knowledge (style only) */
  guide?: string;
  /** written by the computer: question ref ("Q5", "E2") -> ILO ids */
  iloMap?: Record<string, string[]>;
}
export interface FigRec { at: number; upd: number; data: string }

export const paperLabel = (p: Pick<PaperRec, 'title' | 'year'>, short: string) => `${short} ${p.year ?? p.title}`;

export async function papersFor(moduleId: string): Promise<PaperRec[]> {
  const rows = await (await db()).getAll('kv', IDBKeyRange.bound(`${PAPER_PREFIX}${moduleId}:`, `${PAPER_PREFIX}${moduleId}:￿`));
  return (rows as PaperRec[]).filter((p) => p && !p.removed).sort((a, b) => (a.year ?? 0) - (b.year ?? 0) || a.at - b.at);
}

export async function allPapers(): Promise<PaperRec[]> {
  const rows = await (await db()).getAll('kv', IDBKeyRange.bound(PAPER_PREFIX, PAPER_PREFIX + '￿'));
  return (rows as PaperRec[]).filter((p) => p && !p.removed);
}

export async function savePaper(p: PaperRec): Promise<void> {
  await (await db()).put('kv', { ...p, upd: Date.now() }, `${PAPER_PREFIX}${p.moduleId}:${p.id}`);
  notifyChange();
}

export const figureOf = (paperId: string, ref: string) => kvGet<FigRec | undefined>(`${FIG_PREFIX}${paperId}:${ref}`, undefined);

/** A figure from the .docx as a small JPEG (null if the browser can't read the format, e.g. TIFF). */
async function shrink(data: Uint8Array, path: string): Promise<string | null> {
  try {
    const type = /\.png$/i.test(path) ? 'image/png' : /\.jpe?g$/i.test(path) ? 'image/jpeg' : /\.gif$/i.test(path) ? 'image/gif' : /\.bmp$/i.test(path) ? 'image/bmp' : '';
    if (!type) return null;
    const bmp = await createImageBitmap(new Blob([data as BlobPart], { type }));
    const scale = Math.min(1, 900 / bmp.width);
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.72);
  } catch {
    return null;
  }
}

/** Read and store a .docx past paper. Its questions stay hidden until you mark it as sat. */
export async function addPaper(moduleId: string, file: File): Promise<PaperRec> {
  if (!/\.docx$/i.test(file.name)) throw new Error('Past papers need to be Word files (.docx) with the answers highlighted.');
  const { paper, media } = await readPaperDocx(await file.arrayBuffer());
  if (!paper.mcqs.length && !paper.essays.length) throw new Error('No questions found. Is this a past paper with numbered questions?');
  const now = Date.now();
  const id = `p${now.toString(36)}`;
  const d = await db();
  const wanted = new Set([...paper.mcqs.flatMap((m) => m.figures), ...paper.essays.flatMap((e) => e.figures)]);
  const figs: string[] = [];
  for (const ref of wanted) {
    const m = media.get(ref);
    const data = m && (await shrink(m.data, m.path));
    if (!data) continue;
    figs.push(ref);
    await d.put('kv', { at: now, upd: now, data } satisfies FigRec, `${FIG_PREFIX}${id}:${ref}`);
  }
  const rec: PaperRec = { at: now, upd: now, id, moduleId, fileName: file.name, title: paper.title, year: paper.year, mcqs: paper.mcqs, essays: paper.essays, text: paper.text, figs };
  await savePaper(rec);
  return rec;
}

/** Each multiple-choice question of a paper as a review question (ids are fixed, so every device makes the same ones). */
export function paperItems(p: PaperRec, short: string): Item[] {
  const label = paperLabel(p, short);
  return p.mcqs.filter((m) => m.correct.length && m.options.length >= 2).map((m) => ({
    id: `pp_${p.id}_${m.n}`,
    moduleId: p.moduleId,
    iloIds: p.iloMap?.[`Q${m.n}`] ?? [],
    type: m.correct.length === 1 ? 'mcq' : 'multi',
    level: 2,
    transfer: false,
    prompt: m.prompt,
    options: m.options,
    correctIndex: m.correct[0],
    ...(m.correct.length > 1 ? { correctIndices: m.correct } : {}),
    distractorWhy: [],
    answer: '',
    acceptedAnswers: [],
    steps: [],
    explanation: `The answer from the ${label} mark scheme.`,
    rubric: [],
    elaborationPrompt: '',
    elaborationAnswer: '',
    beyondMaterials: '',
    source: { chunkId: '', fileName: `${label} past paper`, locator: { kind: 'section', section: 1 }, quote: '', chunkHash: '' },
    cacheKey: `paper|${p.id}|${m.n}`,
    model: 'past paper',
    createdAt: Date.now(),
    status: 'active',
    card: newCard(),
    seenCount: 0,
    paper: { id: p.id, label: `${label} Q${m.n}`, figs: m.figures.filter((f) => p.figs.includes(f)) },
  }));
}

/** You've sat this paper: its multiple-choice questions join mixed review and its ILO tags appear. */
export async function markSat(p: PaperRec, short: string): Promise<number> {
  const d = await db();
  const items = paperItems(p, short);
  for (const it of items) if (!(await d.get('items', it.id))) await d.put('items', it);
  await savePaper({ ...p, sat: Date.now() });
  return items.length;
}

/** Remove a paper (and any of its questions in review). */
export async function removePaper(p: PaperRec): Promise<void> {
  const d = await db();
  for (const it of await byModule('items', p.moduleId)) if (it.paper?.id === p.id && it.status === 'active') await d.put('items', { ...it, status: 'retired', editedAt: Date.now() });
  await savePaper({ ...p, removed: true });
}

/** ILOs examined in papers you've sat: ILO id -> years (shown as a tag only). */
export async function examinedTags(moduleId: string): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>();
  for (const p of await papersFor(moduleId)) {
    if (!p.sat || !p.iloMap || !p.year) continue;
    for (const ids of Object.values(p.iloMap)) for (const id of ids) out.set(id, [...new Set([...(out.get(id) ?? []), p.year])].sort());
  }
  return out;
}

/** The module's exam style guide, from all its papers (style only, so mock papers can be used too). */
export async function styleGuide(moduleId: string): Promise<string> {
  const guide = (await papersFor(moduleId)).filter((p) => p.guide).map((p) => p.guide!.trim()).join('\n\n');
  // guides saved before this line was added may say diagrams earn marks
  return guide && `${guide}\n\nThe student only types answers: ignore anything above about drawing or including diagrams.`;
}
