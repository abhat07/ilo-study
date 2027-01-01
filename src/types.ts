import type { Card } from 'ts-fsrs';

/** Where a passage lives in the original material. */
export type Locator =
  | { kind: 'slide'; slide: number }
  | { kind: 'page'; page: number }
  | { kind: 'time'; start: number; end: number } // seconds into the recording
  | { kind: 'section'; section: number };

export interface Module {
  id: string; // e.g. LIFE50016
  short: string; // e.g. AMB
  name: string;
  createdAt: number;
  /** last change to this record (sync: newest wins) */
  updatedAt?: number;
  /** when the ILO list was last confirmed (sync: newest list wins as a whole) */
  ilosAt?: number;
  /** none = no ILOs yet; pending = parsed, awaiting the student's confirmation; confirmed = content can be generated */
  iloStatus: 'none' | 'pending' | 'confirmed';
}

export interface SourceFile {
  id: string;
  moduleId: string;
  name: string;
  /** Original folder location for uploads made with the whole-folder picker. */
  relPath?: string;
  kind: 'pdf' | 'pptx' | 'docx' | 'transcript' | 'text';
  size: number;
  hash: string; // sha-256 of bytes
  uploadedAt: number;
  /** true when this file was found to hold the module's ILO list */
  hasIlos: boolean;
  /** Latest version of a file with this name is active; older versions are kept as history. */
  /** active = in use; superseded = replaced by a newer upload; removed = deleted by you (passages and questions retired, answers kept) */
  status: 'active' | 'superseded' | 'removed';
  removedAt?: number;
  version: number;
  chunkCount: number;
  ocrCount: number;
  blob?: Blob; // original bytes, kept so the slide can be shown again
}

export interface Chunk {
  id: string; // `${fileName}|${locatorKey}` - stable across re-uploads of the same file name
  moduleId: string;
  fileId: string;
  fileName: string;
  locator: Locator;
  text: string;
  hash: string; // hash of normalised text
  ocr: boolean; // contains OCR'd text
  iloIds: string[];
  mappedBy: 'ai' | 'lexical' | 'none';
  status: 'active' | 'changed' | 'removed';
  updatedAt: number;
}

export interface Ilo {
  id: string; // e.g. AMB-07
  moduleId: string;
  text: string;
  lecture: string; // free text grouping label, e.g. "L3 PCR" (may be empty)
  order: number;
  sourceChunkId?: string;
}

/** multi = select all that apply (exam Section 1 style); number = a calculation, checked on the device */
export type ItemType = 'mcq' | 'cloze' | 'short' | 'order' | 'multi' | 'number';

/** Data shown with a question: a table, or a simple chart drawn from it (first column = x, the rest = series). */
export interface QData {
  kind: 'table' | 'line' | 'bar' | 'scatter';
  title: string;
  /** made-up (but realistic) numbers, not results from the lecture */
  hypothetical: boolean;
  xLabel: string;
  yLabel: string;
  columns: string[];
  rows: string[][];
}

export interface RubricPoint {
  point: string;
  marks: number;
}

export interface SourceRef {
  chunkId: string;
  fileName: string;
  locator: Locator;
  quote: string; // verbatim text from the passage the item is built on
  chunkHash: string; // hash of the passage when the item was generated
}

export interface Item {
  id: string;
  moduleId: string;
  iloIds: string[];
  type: ItemType;
  level: 1 | 2 | 3; // 1 recall, 2 explain, 3 apply/transfer
  transfer: boolean;
  prompt: string;
  options: string[]; // mcq
  correctIndex: number; // mcq
  /** multi: every correct option */
  correctIndices?: number[];
  /** number: how far from the answer still counts as right (absolute) */
  tolerance?: number;
  /** data or a graph to read before answering */
  data?: QData;
  /** a real past-paper question: which paper, its label ("GEN 2025 Q4") and its figures */
  paper?: { id: string; label: string; figs: string[] };
  /** an evidence card: a key experiment to cite in essays */
  evidence?: boolean;
  /** a question linking two modules: their short names, e.g. ["AMB", "GEN"] */
  crossLink?: string[];
  /** lesson sections you must have started before this is asked in mixed review */
  needs?: string[];
  /** Feedback-only model diagram; never part of the question or its marking. */
  diagram?: { ask: string; model: Visual; svg?: string };
  /** repeats of this question (same marking points, only the wording differed) folded into it: their answers count as its history */
  mergedFrom?: string[];
  /** the write-ahead computer has checked this question for repeats on its ILO */
  dupChecked?: boolean;
  /** the point it tests, shared with other questions on it: they share one review schedule and take turns (learn/points.ts) */
  point?: string;
  /** the write-ahead computer has grouped this question's ILO by point */
  pointChecked?: boolean;
  /** on a core concept (a big idea an essay could be built on): reviewed more often, more and deeper extra questions (learn/core.ts) */
  core?: boolean;
  /** a data or context question: when the computer last tried writing its replacement with fresh data (learn/variants.ts) */
  variantAt?: number;
  /** the write-ahead computer has checked it stands on its own (no lecture-only wording or missing context) */
  qualityChecked?: boolean;
  /** choice questions: the fingerprint of the question, key and reasons the write-ahead computer last checked (learn/keys.ts) */
  keyChecked?: string;
  /** the write-ahead computer has checked that each marking point is asked for */
  rubricChecked?: boolean;
  /** the write-ahead computer has checked that this question can be answered in words without drawing */
  drawingFree?: boolean;
  /** when its content was last changed after it was written (sync keeps the newer content; answers and schedule merge separately) */
  editedAt?: number;
  /** older questions only: a "consider..." line, no longer written or shown because it gave the marking points away */
  guide?: string;
  /** a nudge written ahead by the write-ahead computer, shown on request before answering ('' = tried, none usable) */
  hint?: string;
  distractorWhy: string[]; // mcq: why each option is right/wrong
  answer: string; // model answer / cloze answer
  acceptedAnswers: string[]; // cloze alternatives
  steps: string[]; // order: correct order
  explanation: string;
  rubric: RubricPoint[]; // short
  elaborationPrompt: string; // "why does this happen?"
  elaborationAnswer: string;
  beyondMaterials: string; // optional extra context, clearly labelled, never graded
  source: SourceRef;
  cacheKey: string;
  model: string;
  createdAt: number;
  /** active = can be served; flagged = source changed or disputed, held back; retired = superseded; exam = only for MCQ practice (learn/examStock.ts) */
  status: 'active' | 'flagged' | 'retired' | 'exam';
  flagReason?: string;
  card: Card; // FSRS state
  seenCount: number;
  /** lesson questions: which lecture/section/point they test; 'link' questions connect to earlier points */
  lectureId?: string;
  sectionId?: string;
  kind?: 'point' | 'link';
  pointIndex?: number;
}

export type Confidence = 1 | 2 | 3 | 4; // guessing, unsure, fairly sure, certain

/** One marking point. `credit`, `line` (what you read) and `note` are only on marks made since 30 Dec 2026. */
export interface MarkPoint { point: string; awarded: boolean; reasoning: string; credit?: 'full' | 'half' | 'none'; line?: string; note?: string }

export interface MarkDetail {
  by: 'auto' | 'ai' | 'self';
  score: number; // 0..1
  points?: MarkPoint[];
  reasoning?: string;
  confidence?: 'low' | 'medium' | 'high';
  feedback?: string;
  /** every point made but not yet a first: what would make it one (before 30 Dec 2026, every gap to a first) */
  firstGaps?: string[];
  /** AI-marked written answers under 100%: a line or two on the mix-up or gap this answer shows */
  tip?: string;
  /** marks got and available, for the verdict line of AI-marked written answers */
  marks?: { got: number; of: number };
  /** one-sentence version saved before firstGaps existed */
  nextLevel?: string;
  /** 3+ mark written answers: a model answer that would earn 100% (shown instead of the stored one) */
  modelAnswer?: string;
  /** a stronger marker's check changed the mark: why */
  changeReason?: string;
  /** 3+ mark written answers: the exam mark shown to you (100% only for a first-class answer). `score` stays the
   * knowledge score that drives review, XP and mastery, so making every point still counts as right. */
  exam?: { cls: 'first' | '2:1' | '2:2' | 'third' | 'fail'; pct: number };
}

export interface Attempt {
  id: string;
  itemId: string;
  moduleId: string;
  iloIds: string[];
  sessionId: string;
  at: number;
  confidence: Confidence;
  response: string;
  score: number; // 0..1
  firstExposure: boolean; // first time this student saw this item
  transfer: boolean;
  level: 1 | 2 | 3;
  durationMs: number;
  mark: MarkDetail;
  disputed?: boolean;
  /** when it was last marked again: the newest mark wins in a sync */
  markedAt?: number;
  /** the score it had before it was marked again */
  firstScore?: number;
  /** self-explanation prompt answered after the main question; logged, not used for mastery */
  elaboration?: boolean;
  /** the help chat was used before answering: counts as weaker evidence and a shorter review interval */
  hinted?: boolean;
  /** the same-session re-ask of a miss: counted as an answer, but it doesn't move the FSRS schedule (replayCard skips it) */
  retry?: boolean;
  /** answered since the four confidence buttons went (30 Dec 2026): `confidence` is 3 for Submit and 2 for "I guessed", not a rating you gave */
  unrated?: boolean;
  /** first met in a module review, not its lesson */
  extra?: boolean;
  /** answered in MCQ practice (or Quick, before it): earns no XP, and its confidence was assumed, not given */
  quick?: boolean;
}

export interface Dispute {
  id: string;
  attemptId: string;
  itemId: string;
  moduleId: string;
  at: number;
  reason: string;
  originalScore: number;
  status: 'open' | 'accepted';
}

export interface SessionRecord {
  id: string;
  moduleId: string;
  startedAt: number;
  endedAt?: number;
  attemptIds: string[];
  masteryBefore: Record<string, number>;
  masteryAfter?: Record<string, number>;
}

export interface SpendRecord {
  id: string;
  at: number;
  month: string; // YYYY-MM
  model: string;
  purpose: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costGBP: number;
}

/** Records every generation request so the same passage+ILO is never paid for twice, even when it yielded nothing usable. */
export interface GenLog {
  cacheKey: string;
  moduleId: string;
  at: number;
  accepted: number;
  rejected: number;
  rejectReasons: string[];
}

export interface IngestEvent {
  id: string;
  moduleId: string;
  at: number;
  fileName: string;
  summary: string;
}

/** A lecture: its files (slides, transcript) and the ILOs it teaches. Built automatically, editable. */
export interface Lecture {
  id: string;
  moduleId: string;
  number: number; // 0 = material not tied to a numbered lecture
  title: string;
  fileIds: string[];
  iloIds: string[];
  updatedAt: number;
  /** true once you rename or reassign things, so automatic rebuilding leaves your choices alone */
  userEdited?: boolean;
}

/** One verified statement in a lesson explanation. */
export interface LearnPoint {
  text: string;
  quote: string; // verbatim from the passage
  chunkId: string;
  label?: string; // 1-4 word step heading, e.g. "Denaturation"
  visualItem?: number; // which item of the section's diagram this step is (-1/undefined: none)
  stressed?: boolean; // the lecturer stressed this (e.g. "this comes up in the exam")
  repeatOf?: string; // the key of an earlier step in this lecture that already teaches all of it: skipped in the lesson (learn/repeats.ts). "fold:" + key: its facts were moved into that step (learn/fold.ts), and it is shown again if that step loses them
  /** this step also teaches the steps in `from`: its own wording before that, and where their facts come from */
  merged?: { was: string; from: string[]; sources: { chunkId: string; quote: string }[] };
}

export interface Visual {
  kind: 'process' | 'cycle' | 'compare' | 'parts' | 'none';
  title: string;
  /** compare: column headings; others: unused */
  columns: string[];
  items: { label: string; detail: string }[];
}

/** One ILO's lesson inside a lecture: explanation + visual + its questions. */
export interface LearnSection {
  id: string;
  moduleId: string;
  lectureId: string;
  iloId: string;
  order: number;
  title: string;
  intro: string;
  points: LearnPoint[];
  visual: Visual;
  chunkIds: string[];
  itemIds: string[];
  seenAt?: number; // every step read
  readTo?: number; // steps read so far (step-by-step lessons)
  v?: number; // 2 = step-by-step format with link-back questions; 3 = built from slides + transcript + module-wide ILOs
  aims?: string[]; // module-wide ILOs (e.g. AMB-M2) this section feeds into
  /** when its exam-style context questions were written (sections written before they existed get them later) */
  context?: number;
  /** when the computer checked this lecture for repeated steps, and which version of the lecture it saw */
  repeats?: { at: number; sig: string; /** its repeated steps have been merged too (learn/fold.ts) */ folded?: true; /** then: its questions, most examinable first (learn/fold.ts pickNext) */ ask?: string[] };
  updatedAt: number;
}

/** A picture from a PowerPoint slide, shrunk for display. Blob is local; other devices fetch it on demand. */
export interface SlideImage {
  id: string;
  moduleId: string;
  fileId: string;
  chunkId: string;
  slide: number;
  hash: string; // sha-256 of the shrunk JPEG: also its name in the sync repo (img/<hash>.jpg)
  w: number;
  h: number;
  status: 'active' | 'removed';
  uploaded?: boolean; // in the sync repo
  pruned?: boolean; // deleted from the sync repo after removal
  updatedAt: number;
  blob?: Blob;
}
