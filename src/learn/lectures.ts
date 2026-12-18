/**
 * Group a module's material into lectures, free and on-device:
 *  - files by the lecture number(s) in their name ("Lecture_07_Sequencing.pdf", "Transcript_Lectures_07-08.txt")
 *  - each ILO to the lecture whose passages were matched to it most often
 * Your manual edits (userEdited) are kept when lectures are rebuilt.
 */
import { byModule, db, notifyChange } from '../db';
import type { Chunk, Ilo, LearnSection, Lecture, SourceFile } from '../types';
import { tokens } from '../ingest/lexical';

/** A lecture's lesson sections. One whose ILO was removed or now belongs to another lecture is left out. */
export const sectionsOf = (lecture: Pick<Lecture, 'id' | 'iloIds'>, sections: LearnSection[]): LearnSection[] =>
  sections.filter((s) => s.lectureId === lecture.id && lecture.iloIds.includes(s.iloId)).sort((a, b) => a.order - b.order);

/** Lecture numbers named in a file name. "Lectures_07-08" → [7, 8]; "ILO_list_Lectures_1-9" → [1..9]. */
export function lectureNumbers(name: string): number[] {
  const base = name.replace(/\.[^.]+$/, '');
  const m = base.match(/(?:lectures?|lect|^L|[\s_-]L)[\s_.-]*0*(\d{1,2})(?:\s*(?:-|–|_|to|and|&)\s*(?:L(?:ecture)?\s*)?0*(\d{1,2}))?(?!\d)/i);
  if (m) {
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (b >= a && b - a < 20) return Array.from({ length: b - a + 1 }, (_, i) => a + i);
    return [a];
  }
  const lead = base.match(/^0*(\d{1,2})[\s._-]/); // "7. Sequencing_26_Canvas", "08_Mutation…"
  if (lead) return [Number(lead[1])];
  const cbg = base.match(/^[A-Z]{2,5}[._]?0*(\d{1,2})\b/); // "CBG.17 Mendelian Genetics"
  return cbg ? [Number(cbg[1])] : [];
}

/** Folder names in webkitRelativePath take precedence over a file's own name. */
export function lectureNumbersFor(relPath: string | undefined, name: string): number[] {
  if (relPath) {
    const parts = relPath.split(/[\\/]/).filter(Boolean);
    // Skip the module directory and filename; inspect nested folders from nearest to farthest.
    for (const folder of parts.slice(1, -1).reverse()) {
      if (/^L\s*0*\d{1,2}(?:\s*[-–]\s*0*\d{1,2})?(?:\b|\s)/i.test(folder)) {
        const nums = lectureNumbers(folder);
        // A split file ("transcript L9" inside "L09-10") keeps its own number when it sits inside the folder's range.
        const own = lectureNumbers(name);
        if (nums.length && own.length && own.every((n) => nums.includes(n))) return own;
        if (nums.length) return nums;
      }
    }
  }
  return lectureNumbers(name);
}

export function isModuleWideFile(name: string, relPath?: string): boolean {
  if (/module[\s_-]*wide|overarching|\baims?\b/i.test(name)) return true;
  const rootFile = !!relPath && relPath.split(/[\\/]/).filter(Boolean).length === 2;
  if (rootFile && /ilo|learning[\s_-]*outcome|objective/i.test(name)) return true;
  // Preserve legacy files such as ILO_list_Lectures_1-9.
  return /ilo|learning[\s_-]*outcome|objective/i.test(name) && lectureNumbers(name).length > 3;
}

function isWorkshop(name: string, relPath?: string): boolean {
  return /workshop/i.test(name) || !!relPath?.split(/[\\/]/).slice(1, -1).some((p) => /workshop/i.test(p));
}

export function lectureNumbersForUpload(relPath: string | undefined, name: string): number[] {
  // Multi-lecture workshops belong in Other material so they do not masquerade as module-wide ILOs.
  if (isWorkshop(name, relPath) && lectureNumbersFor(relPath, name).length > 3) return [0];
  return lectureNumbersFor(relPath, name);
}

/** A readable title from a file name: "Lecture_05_Genomic_libraries.pptx" → "Genomic libraries". */
export function titleFromFile(name: string): string {
  let t = name.replace(/\.[^.]+$/, '');
  t = t
    .replace(/[_]+/g, ' ')
    .replace(/\(\d{4}\)(-\d+)?/g, '')
    .replace(/\b20\d\d[- ]\d\d[- ]\d\d\b/g, '')
    .replace(/\b(transcript|captions?|english|united kingdom|canvas|final|slides?|v\d+)\b/gi, '')
    .replace(/(?:lectures?|lect)[\s.-]*\d{1,2}(\s*[-–]\s*\d{1,2})?/gi, '')
    .replace(/^\s*L\d{1,2}\b/i, '')
    .replace(/^\s*[A-Z]{2,5}[.]?\d{1,2}\b/, '')
    .replace(/^\s*\d{1,2}[\s.-]+/, '')
    .replace(/\b\d{2}\b/g, '')
    .replace(/^[\s\-–.:]+|[\s\-–.:]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

const isModuleWide = (f: SourceFile) => isModuleWideFile(f.name, f.relPath);

export async function buildLectures(moduleId: string): Promise<Lecture[]> {
  const d = await db();
  const [files, chunks, ilos, existing] = await Promise.all([
    byModule('files', moduleId),
    byModule('chunks', moduleId),
    byModule('ilos', moduleId),
    byModule('lectures', moduleId),
  ]);
  const active = files.filter((f) => f.status === 'active');
  const now = Date.now();
  const byId = new Map(existing.map((l) => [l.id, l]));
  const lect = new Map<number, Lecture>();
  const get = (n: number): Lecture => {
    if (!lect.has(n)) {
      const id = `${moduleId}-L${n}`;
      const prev = byId.get(id);
      lect.set(n, prev ? { ...prev, fileIds: prev.userEdited ? [...prev.fileIds] : [], iloIds: prev.userEdited ? [...prev.iloIds] : [] } : {
        id, moduleId, number: n, title: n === 0 ? 'Other material' : '', fileIds: [], iloIds: [], updatedAt: now,
      });
    }
    return lect.get(n)!;
  };
  for (const l of existing) if (l.userEdited) get(l.number);

  // files → lectures (a lecture you edited keeps your file list; a file you placed still joins its other, unedited lectures)
  const placed = new Set(existing.filter((l) => l.userEdited).flatMap((l) => l.fileIds));
  for (const f of active) {
    if (isModuleWide(f)) continue;
    const nums = lectureNumbersForUpload(f.relPath, f.name);
    for (const n of nums.length ? nums : [0]) {
      const L = get(n);
      if (placed.has(f.id) && L.userEdited) continue;
      if (!L.fileIds.includes(f.id)) L.fileIds.push(f.id);
    }
  }
  const fileById = new Map(active.map((f) => [f.id, f]));
  for (const L of lect.values()) {
    L.fileIds = L.fileIds.filter((id) => fileById.has(id));
    if (!L.title) {
      const slides = L.fileIds.map((id) => fileById.get(id)!).filter((f) => f.kind === 'pdf' || f.kind === 'pptx');
      const pick = slides[0] ?? fileById.get(L.fileIds[0]);
      L.title = (pick && titleFromFile(pick.name)) || `Lecture ${L.number}`;
    }
  }

  // ILOs → lectures by where their passages are
  const chunkFileLectures = new Map<string, number[]>();
  for (const L of lect.values()) for (const fid of L.fileIds) chunkFileLectures.set(fid, [...(chunkFileLectures.get(fid) ?? []), L.number]);
  const assignedByYou = new Set(existing.filter((l) => l.userEdited).flatMap((l) => l.iloIds));
  for (const ilo of ilos.sort((a, b) => a.order - b.order)) {
    if (assignedByYou.has(ilo.id)) continue;
    const n = pickLecture(ilo, chunks, chunkFileLectures, lect);
    const L = get(n);
    if (!L.iloIds.includes(ilo.id)) L.iloIds.push(ilo.id);
  }
  // keep ILO order within each lecture
  const iloOrder = new Map(ilos.map((i) => [i.id, i.order]));
  const out = [...lect.values()]
    .filter((L) => L.fileIds.length || L.iloIds.length || L.userEdited)
    .map((L) => ({ ...L, iloIds: L.iloIds.filter((id) => iloOrder.has(id)).sort((a, b) => iloOrder.get(a)! - iloOrder.get(b)!), updatedAt: now }))
    .sort((a, b) => (a.number || 999) - (b.number || 999));

  const changed = out.filter((L) => {
    const prev = byId.get(L.id);
    return !prev || JSON.stringify({ ...prev, updatedAt: 0 }) !== JSON.stringify({ ...L, updatedAt: 0 });
  });
  // A lecture with nothing left is emptied, not deleted: a sync would bring a deleted one back, and a lesson
  // being written for it still needs the record.
  const kept = new Set(out.map((L) => L.id));
  const emptied = existing.filter((l) => !kept.has(l.id) && (l.fileIds.length || l.iloIds.length)).map((l) => ({ ...l, fileIds: [], iloIds: [], updatedAt: now }));
  if (changed.length || emptied.length) {
    const tx = d.transaction('lectures', 'readwrite');
    for (const L of [...changed, ...emptied]) await tx.store.put(L);
    await tx.done;
    notifyChange(); // only when something changed, so screens that rebuild on load don't loop
  }
  return out.map((L) => (changed.includes(L) ? L : byId.get(L.id)!));
}

function pickLecture(ilo: Ilo, chunks: Chunk[], fileLectures: Map<string, number[]>, lect: Map<number, Lecture>): number {
  // 1. an explicit "Lecture N" (or just "N") label
  const typed = (ilo.lecture || '').trim();
  const label = /^\d{1,2}$/.test(typed) ? [Number(typed)] : lectureNumbers(typed);
  if (label.length === 1 && lect.has(label[0])) return label[0];
  // 2. where its matched passages live (transcripts shared by two lectures count half each)
  const score = new Map<number, number>();
  for (const c of chunks) {
    if (c.status !== 'active' || !c.iloIds.includes(ilo.id)) continue;
    const ls = fileLectures.get(c.fileId) ?? [];
    for (const n of ls) score.set(n, (score.get(n) ?? 0) + 1 / ls.length);
  }
  const best = [...score].filter(([n]) => n !== 0).sort((a, b) => b[1] - a[1])[0];
  if (best) return best[0];
  // 3. word overlap with each lecture's title
  const w = new Set(tokens(ilo.text));
  let top = 0, topN = 0;
  for (const L of lect.values()) {
    const s = tokens(L.title).filter((t) => w.has(t)).length;
    if (s > top) { top = s; topN = L.number; }
  }
  return topN;
}

/** Save your manual changes to a lecture (title, files, ILOs). */
export async function saveLecture(l: Lecture): Promise<void> {
  await (await db()).put('lectures', { ...l, userEdited: true, updatedAt: Date.now() });
  notifyChange();
}
