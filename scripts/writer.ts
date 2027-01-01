/**
 * One write-ahead run (started by scripts/write-ahead.mjs): pull the synced data into a throwaway database,
 * write the essays, practice and review questions still needed (and, with setupJobs, whole lessons) with the app's own code (only the AI call goes to
 * Claude Code instead of the API), and sync after each lecture so nothing is lost if the run is cut short.
 */
import { REVIEWS_IN_ANKI } from '../src/anki';
import { byModule, db, kvSet } from '../src/db';
import { AiUnavailableError, RefusedError, StuckError, setBackend } from '../src/ai/client';
import { syncOnce } from '../src/sync/sync';
import type { Remote } from '../src/sync/remote';
import { buildLectures } from '../src/learn/lectures';
import { sectionsToWrite, writeLecture } from '../src/learn/sections';
import { lowLectures, topUpPool } from '../src/engine/generate';
import { addRun, describeRun, essayBatch, ESSAYS_PER_RUN, WRITER_KEY, type WriterReport } from '../src/learn/writer';
import { predictionFor, writePrediction } from '../src/learn/predict';
import { needsSimple, simpleFor, writeSimple } from '../src/learn/simple';
import { sectionsOf } from '../src/learn/lectures';
import { covered } from '../src/learn/progress';
import type { Lecture } from '../src/types';
import { papersFor } from '../src/papers/store';
import { writeGuide } from '../src/papers/guide';
import { addContext, needsContext } from '../src/learn/context';
import { writeEvidence } from '../src/learn/evidence';
import { writeLinks } from '../src/learn/crosslinks';
import { dropDrawings, rewordDrawingQuestions } from '../src/learn/diagrams';
import { foldRepeats } from '../src/learn/dedupe';
import { foldNext, pickNext, simplerLine } from '../src/learn/fold';
import { clearGaps, due, listGaps, noteGap, tidyGaps, waiting, type GapJob } from '../src/learn/gaps';
import { askAround, type Send } from './claudeCode';
import { scenesLeft, scenesNext } from '../src/scenes/write';
import { hideRepeats } from '../src/learn/repeats';
import { groupPoints, joinSubtopics } from '../src/learn/points';
import { auditQuestions, auditRubrics } from '../src/learn/audit';
import { markCore } from '../src/learn/core';
import { writeMissing, writeSiblings, writeVariants } from '../src/learn/variants';
import { checkKeys } from '../src/learn/keys';
import { evenOptions } from '../src/learn/lengths';
import { repairOptions } from '../src/learn/repairOptions';
import { writeHints } from '../src/learn/hints';
import { daysToExam } from '../src/plan/deadline';
import { examDate } from '../src/plan/store';
import { writeExamStock } from '../src/learn/examStock';
import { essaysToWrite, writeEssay } from '../src/learn/essays';

/**
 * Jobs the student dropped on 30 Dec 2026, as both modules are fully written: lessons, past-paper guides, predictions, simple
 * lines, context questions, evidence cards, core concepts and links between modules. Turn on for a new module (tests do).
 */
export const setupJobs = { on: false };
/** Older sections given context questions per run (spreads the subscription use over a few runs). */
const CONTEXT_PER_RUN = 12;
/** Lectures given evidence cards per run. */
const EVIDENCE_PER_RUN = 6;
/** Lesson sections given simple lines and key-term meanings per run. */
const SIMPLE_PER_RUN = 20;
/** Hints written for up to three batches per module each run. */
const HINT_BATCHES = 3;
/** batches of the answer and reason check per module per run (25 questions each) */
const KEY_BATCHES = 8;
/** Lectures per module whose repeated steps are merged each run: two modules make 6 a day, ahead of the 3 or 4 the student studies. */
export const FOLDS_PER_RUN = 3;
/** Lectures per module given 3D scenes each run. Stops by itself once every unread lecture has them. */
export const SCENES_PER_RUN = 3;
/** Requests with no reply (15 minutes each) before the run gives up: one is skipped, several mean something is wrong. */
const MAX_STUCK = 3;

export interface RunOptions {
  remote: Remote;
  backend: Send;
  device: string;
  /** only these modules (id or name, any case); all when empty */
  modules?: string[];
  log?: (m: string) => void;
  /** only ready the next lessons (merge repeated steps, choose 3D scenes); leave the question jobs to the other run */
  lessonsOnly?: boolean;
}

export async function run({ remote, backend, device, modules = [], log: print = console.log, lessonsOnly = false }: RunOptions): Promise<WriterReport> {
  // what this run did, for the app's log of today's runs (not the "writing…" lines: the finished work is counted at the end)
  const did: string[] = [];
  const log = (m: string) => { print(m); if (!m.endsWith('…')) did.push(m); };
  let stuck = 0;
  const gaveUp = () => new Error(`${stuck} requests got no reply in time.`);
  setBackend((call) => {
    if (stuck >= MAX_STUCK) return Promise.reject(gaveUp()); // whichever job is running, even one that carries on after an error
    return askAround(backend)(call).catch((e) => {
      if (e instanceof StuckError) {
        print(`No reply in time: ${call.purpose}.`);
        if (++stuck >= MAX_STUCK) throw gaveUp();
      }
      throw e;
    });
  });
  /**
   * A step every model declines (a safety filter on legitimate biology) or never answers is skipped; the rest of the run carries on.
   * A declined one is listed until it is done: under `gap`'s job and lecture, else under its own name (every run asks for those again).
   */
  const unlessDeclined = async <T>(what: string, f: () => Promise<T>, skipped: T, gap?: { job: GapJob; id: () => string; what: string }): Promise<T> => {
    try {
      const r = await f();
      if (!gap) await clearGaps('step', [what]);
      else if (r) await clearGaps(gap.job, [gap.id()]);
      return r;
    } catch (e) {
      if (!(e instanceof RefusedError || e instanceof StuckError)) throw e;
      if (e instanceof RefusedError) await (gap ? noteGap(gap.job, gap.id(), `${gap.what} for ${gap.id()}`) : noteGap('step', what, `Not done: ${what}`));
      log(`Skipped ${what}: ${e instanceof StuckError ? 'no reply in time' : 'the model declined it'}.`);
      return skipped;
    }
  };
  log('Fetching your synced data…');
  await syncOnce(remote, device);
  await tidyGaps();
  const gapsBefore = await listGaps();
  await repairOptions(); // before the checks below, which would retire them
  const d = await db();
  const want = modules.map((m) => m.toLowerCase());
  const all = (await d.getAll('modules')).filter((m) => !want.length || want.includes(m.id.toLowerCase()) || want.includes(m.name.toLowerCase()));
  if (want.length && !all.length) throw new Error(`No module called ${modules.join(', ')}.`);
  // the next exam's module first, so a run cut short has done what's needed soonest; nothing once the exam has come
  const left = new Map<string, number>();
  for (const m of all) left.set(m.id, daysToExam(await examDate(m.id)));
  const mods = all.filter((m) => left.get(m.id)! > 0).sort((a, b) => (left.get(a.id)! < left.get(b.id)! ? -1 : left.get(a.id)! > left.get(b.id)! ? 1 : 0));

  const report: WriterReport = { upd: 0, device, lectures: 0, sections: 0, questions: 0, predictions: 0, essays: 0, simple: 0, papers: 0, context: 0, evidence: 0, links: 0, exam: 0 };
  let essaysLeft = ESSAYS_PER_RUN;
  let contextLeft = CONTEXT_PER_RUN;
  let evidenceLeft = EVIDENCE_PER_RUN;
  let simpleLeft = SIMPLE_PER_RUN;
  try {
    // first, so a run cut short has still readied the next lessons: steps on one idea become one step, the next lecture you'll study first
    const merging = new Set(mods), tried = await waiting('merge');
    const last = (s: Set<string>) => () => [...s].at(-1)!; // the lecture a job was on
    for (let i = 0; i < FOLDS_PER_RUN; i++) for (const mod of merging) {
      const f = await unlessDeclined<Awaited<ReturnType<typeof foldNext>> | 'skipped'>(`merging repeated steps for ${mod.name}`, () => foldNext(mod.id, tried), 'skipped', { job: 'merge', id: last(tried), what: 'Repeated steps not merged' }).catch((e) => {
        if (e instanceof AiUnavailableError) throw e; // the usage limit
        log(`${mod.name}: repeated steps not merged: ${(e as Error).message}`); // the other jobs still run
        return 'skipped' as const;
      });
      if (f === 'skipped') continue;
      if (!f) { merging.delete(mod); continue; }
      log(`${mod.name} · Lecture ${f.lecture.number}: ${f.merges ? `${f.steps + f.merges} steps on the same ideas merged into ${f.merges}` : 'no steps to merge'}`);
      await syncOnce(remote, device);
    }
    // merged steps whose "Simpler" lines failed last time
    for (const id of await due('simple')) {
      const s = await d.get('sections', id);
      if (!s || covered([s]) || !needsSimple(s, await simpleFor(s))) await clearGaps('simple', [id]);
      else if (await simplerLine(s)) log(`"Simpler" lines written for "${s.title}"`);
    }
    // the lesson then asks fewer questions: choose the most examinable ones
    const picked = await waiting('pick');
    for (const mod of mods) for (let more = true; more;) {
      const l = await unlessDeclined<Lecture | null | 'skipped'>(`choosing questions for ${mod.name}`, () => pickNext(mod.id, picked), 'skipped', { job: 'pick', id: last(picked), what: 'Most examinable questions not chosen' }).catch((e) => {
        if (e instanceof AiUnavailableError) throw e; // the usage limit
        log(`${mod.name}: questions not chosen: ${(e as Error).message}`);
        return 'skipped' as const;
      });
      if (l && l !== 'skipped') { log(`${mod.name} · Lecture ${l.number}: most examinable questions chosen`); await syncOnce(remote, device); }
      more = !!l;
    }
    // then a 3D scene for each step that suits one, in its final wording
    const drawing = new Set(mods), seen = await waiting('scenes');
    for (let i = 0; i < SCENES_PER_RUN; i++) for (const mod of drawing) {
      const s = await unlessDeclined<Awaited<ReturnType<typeof scenesNext>> | 'skipped'>(`3D scenes for ${mod.name}`, () => scenesNext(mod.id, seen), 'skipped', { job: 'scenes', id: last(seen), what: 'No 3D scenes' }).catch((e) => {
        if (e instanceof AiUnavailableError) throw e; // the usage limit
        log(`${mod.name}: 3D scenes not made: ${(e as Error).message}`);
        return 'skipped' as const;
      });
      if (s === 'skipped') continue;
      if (!s) { drawing.delete(mod); continue; }
      log(`${mod.name} · Lecture ${s.lecture.number}: 3D scenes for ${s.scenes} of ${s.steps} steps`);
      await syncOnce(remote, device);
    }
    let left3D = 0;
    for (const mod of mods) left3D += await scenesLeft(mod.id);
    report.lessonsDone = !merging.size && !left3D;
    for (const mod of lessonsOnly ? [] : mods) {
      const lectures = await buildLectures(mod.id); // the jobs below read these
      if (setupJobs.on) {
        // past papers: read once for the module's exam style guide (and which ILOs they examine)
        for (const p of (await papersFor(mod.id)).filter((x) => !x.guide)) {
          log(`${mod.name}: reading past paper ${p.title}…`);
          await writeGuide(p);
          report.papers!++;
          await syncOnce(remote, device);
        }
        for (const L of lectures.filter((l) => l.iloIds.length)) {
          const todo = (await sectionsToWrite(L)).length;
          if (!todo) continue;
          log(`${mod.name} · Lecture ${L.number}: writing ${todo} lesson section${todo === 1 ? '' : 's'}…`);
          const failed: string[] = [];
          const error = await writeLecture(L, (id, why) => { failed.push(id); log(`${mod.name} · Lecture ${L.number}: ${id} not written: ${why}`); });
          const still = await sectionsToWrite(L), written = todo - still.length;
          await clearGaps('lesson', L.iloIds.filter((id) => !still.includes(id)));
          if (!error) for (const id of failed) await noteGap('lesson', id, `Lesson section not written for ${id}`);
          report.sections += written;
          if (written) report.lectures++;
          if (error) throw new Error(error);
          await syncOnce(remote, device);
        }
      }
      // from every module, so that one module's new essays can't keep a missed one elsewhere waiting
      const wait = await waiting('essay');
      for (const { lecture, n } of essayBatch((await essaysToWrite(mods.map((m) => m.id))).filter((x) => !wait.has(x.lecture.id)), essaysLeft)) {
        const name = mods.find((m) => m.id === lecture.moduleId)!.name;
        essaysLeft--;
        log(`${name} · Lecture ${lecture.number}: writing lecture essay…`);
        const wrote = await unlessDeclined(`lecture essay for ${name} · Lecture ${lecture.number}`, () => writeEssay(lecture, n), false, { job: 'essay', id: () => lecture.id, what: 'No lecture essay' });
        if (wrote) { report.essays!++; log(`${name} · Lecture ${lecture.number}: lecture essay written`); }
        else log(`${name} · Lecture ${lecture.number}: lecture essay not written`);
        await syncOnce(remote, device);
      }
      // MCQ practice: a small stock of unseen exam-style questions on what you've already learned
      const mcqs = await unlessDeclined(`MCQ practice questions for ${mod.name}`, () => writeExamStock(mod.id), 0);
      if (mcqs) { report.exam! += mcqs; await syncOnce(remote, device); }
      if (setupJobs.on) {
        // "predict before you learn" questions, for every lecture that has material and none yet
        for (const L of (await byModule('lectures', mod.id)).filter((l) => l.iloIds.length)) {
          if (await predictionFor(L.id)) continue;
          if (await unlessDeclined(`predictions for ${mod.name} · Lecture ${L.number}`, () => writePrediction(L), false)) report.predictions!++;
        }
        // a plain-language line and key-term meanings for each lesson step, unfinished sections first
        const lectureRows = (await buildLectures(mod.id)).filter((l) => l.iloIds.length);
        const lectureOrder = new Map(lectureRows.map((l) => [l.id, l]));
        const modSections = await byModule('sections', mod.id);
        const currentIds = new Set(lectureRows.flatMap((l) => sectionsOf(l, modSections).map((s) => s.id)));
        const needingSimple = [] as typeof modSections;
        for (const s of modSections) if (currentIds.has(s.id) && needsSimple(s, await simpleFor(s))) needingSimple.push(s);
        const simpleTodo = needingSimple.sort((a, b) => {
          const x = lectureOrder.get(a.lectureId)!, y = lectureOrder.get(b.lectureId)!;
          return Number(!!a.seenAt) - Number(!!b.seenAt) || x.number - y.number || a.order - b.order;
        }).slice(0, simpleLeft);
        simpleLeft -= simpleTodo.length;
        let simpleWritten = 0;
        for (const s of simpleTodo) {
          const L = lectureOrder.get(s.lectureId)!;
          log(`${mod.name} · Lecture ${L.number}: writing simple explanations for "${s.title}"…`);
          if (await unlessDeclined(`simple explanations for ${s.title}`, () => writeSimple(s), false)) { report.simple!++; simpleWritten++; }
        }
        if (simpleWritten) await syncOnce(remote, device);
        // lessons written before exam-style questions: add context questions (into the lesson if unstarted)
        const old = (await byModule('sections', mod.id)).filter(needsContext).sort((a, b) => a.lectureId.localeCompare(b.lectureId) || a.order - b.order);
        for (const s of old.slice(0, contextLeft)) {
          log(`${mod.name}: context questions for "${s.title}"…`);
          report.questions += await unlessDeclined(`context questions for "${s.title}"`, () => addContext(s), 0);
          report.context!++;
          contextLeft--;
        }
        if (old.length) await syncOnce(remote, device);
        // evidence cards: the key experiments of each lecture with a written lesson
        const lessoned = new Set((await byModule('sections', mod.id)).filter((s) => s.points.length).map((s) => s.lectureId));
        let ev = 0;
        for (const L of (await byModule('lectures', mod.id)).filter((l) => lessoned.has(l.id)).sort((a, b) => a.number - b.number)) {
          if (evidenceLeft <= 0) break;
          const n = await unlessDeclined(`evidence cards for ${mod.name} · Lecture ${L.number}`, () => writeEvidence(L), null);
          if (n === null) continue;
          log(`${mod.name} · Lecture ${L.number}: ${n} evidence card${n === 1 ? '' : 's'}`);
          report.evidence! += n;
          report.questions += n;
          evidenceLeft--;
          ev++;
        }
        if (ev) await syncOnce(remote, device);
      }
      // older questions that lean on the lecture's words or miss context: rewritten to stand alone, or retired
      let fixed = 0, batches = 0;
      for (; batches < 5; batches++) {
        const n = await unlessDeclined(`question check for ${mod.name}`, () => auditQuestions(mod.id), null);
        if (n === null) break;
        fixed += n;
      }
      if (batches) {
        if (fixed) log(`${mod.name}: quality check fixed or retired ${fixed} question${fixed === 1 ? '' : 's'} that needed the lecture to answer`);
        await syncOnce(remote, device);
      }
      let rubricChanges = 0, rubricBatches = 0;
      for (; rubricBatches < 2; rubricBatches++) {
        const n = await unlessDeclined(`marking point check for ${mod.name}`, () => auditRubrics(mod.id), null);
        if (n === null) break;
        rubricChanges += n;
      }
      if (rubricChanges) log(`${mod.name}: marking points corrected on ${rubricChanges} question${rubricChanges === 1 ? '' : 's'}`);
      if (rubricBatches) await syncOnce(remote, device);
      const drawings = await dropDrawings(mod.id);
      if (drawings) {
        log(`${mod.name}: removed drawing tasks from ${drawings} question${drawings === 1 ? '' : 's'}`);
        await syncOnce(remote, device);
      }
      let reworded = 0, drawingBatches = 0;
      for (; drawingBatches < 3; drawingBatches++) {
        const n = await unlessDeclined(`written wording for drawing questions in ${mod.name}`, () => rewordDrawingQuestions(mod.id), null);
        if (n === null || n === 0) break;
        reworded += n;
      }
      if (drawingBatches) {
        if (reworded) log(`${mod.name}: rewrote or retired ${reworded} question${reworded === 1 ? '' : 's'} that relied on drawing`);
        await syncOnce(remote, device);
      }
      // questions that only reword another on the same ILO: fold them into one (a few ILOs a run)
      let reps = 0, checked = 0;
      for (; checked < 8; checked++) {
        const n = await unlessDeclined(`repeat check for ${mod.name}`, () => foldRepeats(mod.id), null);
        if (n === null) break;
        reps += n;
      }
      if (checked) {
        if (reps) log(`${mod.name}: folded ${reps} repeat question${reps === 1 ? '' : 's'} into the ones they repeat`);
        await syncOnce(remote, device);
      }
      // one lecture a run, earliest first: steps and questions that repeat what the lecture already taught are hidden
      const rep = await unlessDeclined(`repeated steps check for ${mod.name}`, () => hideRepeats(mod.id), null);
      if (rep) {
        log(!rep.steps && !rep.questions ? `${mod.name} · Lecture ${rep.lecture.number}: checked for repeats, none found` : `${mod.name} · Lecture ${rep.lecture.number}: ${rep.steps} repeated step${rep.steps === 1 ? '' : 's'} and ${rep.questions} repeated question${rep.questions === 1 ? '' : 's'} hidden`);
        await syncOnce(remote, device);
      }
      // every question joins a subtopic of its ILO, which decides the written questions a lesson asks (free)
      const folded = await joinSubtopics(mod.id);
      if (folded) log(`${mod.name}: ${folded} question${folded === 1 ? '' : 's'} joined a subtopic of their ILO`);
      // only ILO's own reviews used these
      if (!REVIEWS_IN_ANKI) {
        // data and context questions you got right: a new version with fresh data or scenario replaces each
        const fresh = await unlessDeclined(`new versions of data questions for ${mod.name}`, () => writeVariants(mod.id, 10), 0);
        if (fresh) {
          log(`${mod.name}: ${fresh} data or context question${fresh === 1 ? '' : 's'} you got right now come back with fresh data`);
          await syncOnce(remote, device);
        }
        // lesson steps you missed that have only one question: a second one, so the next review needn't repeat it
        const second = await unlessDeclined(`second questions for missed steps in ${mod.name}`, () => writeSiblings(mod.id, 10), 0);
        if (second) {
          log(`${mod.name}: ${second} missed step${second === 1 ? '' : 's'} now ha${second === 1 ? 's' : 've'} a second question`);
          report.questions += second;
          await syncOnce(remote, device);
        }
        // subtopics with no written question: one each, as written answers set the review dates
        const written = await unlessDeclined(`written questions for ${mod.name}`, () => writeMissing(mod.id), 0);
        if (written) {
          log(`${mod.name}: ${written} subtopic${written === 1 ? '' : 's'} given a written question`);
          report.questions += written;
          await syncOnce(remote, device);
        }
        // questions on the same point: one review schedule, taking turns (a few ILOs a run)
        let grouped = 0, ilos = 0;
        for (; ilos < 8; ilos++) {
          const n = await unlessDeclined(`grouping questions for ${mod.name}`, () => groupPoints(mod.id), null);
          if (n === null) break;
          grouped += n;
        }
        if (ilos) {
          if (grouped) log(`${mod.name}: ${grouped} questions grouped by the point they test (${ilos} ILO${ilos === 1 ? '' : 's'})`);
          await syncOnce(remote, device);
        }
        // big essay-worthy ideas: reviewed more often, more and deeper extras
        const cored = setupJobs.on ? await unlessDeclined(`core concepts for ${mod.name}`, () => markCore(mod.id), 0) : 0;
        if (cored) {
          log(`${mod.name}: ${cored} question${cored === 1 ? '' : 's'} changed core-concept status`);
          await syncOnce(remote, device);
        }
      }
      // multiple choice with options of uneven length: retired, then the options rewritten to a similar length (a few batches a run)
      let even = 0, touched = false;
      for (let k = 0; k < 6; k++) {
        const n = await unlessDeclined(`option lengths for ${mod.name}`, () => evenOptions(mod.id), null);
        if (n === null) break;
        touched = true;
        even += n;
        if (!n) break;
      }
      if (touched) {
        if (even) log(`${mod.name}: ${even} multiple-choice question${even === 1 ? '' : 's'} given options of similar length`);
        await syncOnce(remote, device);
      }
      // choice questions: the marked answer read again without seeing it, and each reason checked against its option
      let keysChecked = 0;
      const triedKeys = new Set<string>();
      for (let k = 0; k < KEY_BATCHES; k++) {
        const r = await unlessDeclined(`answer check for ${mod.name}`, () => checkKeys(mod.id, triedKeys), null);
        if (!r) break;
        for (const id of r.attempted) triedKeys.add(id);
        if (!r.checked) continue; // a declined batch must not block the rest of the bank
        keysChecked += r.checked;
        for (const i of r.retired) log(`${mod.name}: retired, its marked answer looks wrong: "${i.prompt}"`);
        if (r.reasons) log(`${mod.name}: reasons corrected on ${r.reasons} choice question${r.reasons === 1 ? '' : 's'}`);
        await syncOnce(remote, device);
      }
      if (keysChecked) log(`${mod.name}: answers and reasons checked on ${keysChecked} choice question${keysChecked === 1 ? '' : 's'}`);
      // a lecture whose questions you've nearly all seen: a few more on its ILOs
      for (const L of REVIEWS_IN_ANKI ? [] : await lowLectures(mod.id)) {
        const n = await unlessDeclined(`review questions for ${mod.name} · Lecture ${L.number}`, () => topUpPool(mod.id, 1, L.iloIds), 0);
        if (n) log(`${mod.name} · Lecture ${L.number}: ${n} more review question${n === 1 ? '' : 's'}`);
        report.questions += n;
      }
    }
    // questions linking two modules (when there's enough new material)
    if (setupJobs.on && !lessonsOnly) for (let i = 0; i < mods.length; i++) for (let j = i + 1; j < mods.length; j++) {
      const n = await unlessDeclined(`links between ${mods[i].name} and ${mods[j].name}`, () => writeLinks(mods[i], mods[j]), 0);
      if (n) {
        log(`${mods[i].short} ↔ ${mods[j].short}: ${n} link question${n === 1 ? '' : 's'}`);
        report.links! += n;
        report.questions += n;
        await syncOnce(remote, device);
      }
    }
    for (const mod of lessonsOnly ? [] : mods) {
      let written = 0, batches = 0;
      for (; batches < HINT_BATCHES; batches++) {
        const n = await unlessDeclined(`question hints for ${mod.name}`, () => writeHints(mod.id), null);
        if (n === null) break;
        written += n;
      }
      if (batches) {
        if (written) log(`${mod.name}: hints written for ${written} question${written === 1 ? '' : 's'}`);
        await syncOnce(remote, device);
      }
    }
  } catch (e) {
    report.error = (e as Error).message;
  }
  const fresh = Object.entries(await listGaps()).filter(([k]) => !gapsBefore[k]).map(([, g]) => g.what);
  report.newGaps = fresh.length;
  for (const g of fresh) log(`Declined by every model, will be tried again: ${g}`);
  const wrote = describeRun(report);
  await addRun({ at: Date.now(), lines: [...(wrote === 'nothing new' ? [] : [`Wrote ${wrote}`]), ...did], ...(report.error ? { error: report.error } : {}) });
  // the last run that wrote something
  if (report.sections || report.questions || report.predictions || report.essays || report.simple || report.papers || report.context || report.exam || report.error) {
    report.upd = Date.now();
    await kvSet(WRITER_KEY, report);
  }
  await syncOnce(remote, device);
  log(`Done: ${describeRun(report)}${report.error ? `. Stopped early: ${report.error}` : ''}.`);
  return report;
}
