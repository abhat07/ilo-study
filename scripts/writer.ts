/**
 * One write-ahead run (started by scripts/write-ahead.mjs): pull the synced data into a throwaway database,
 * write every lesson and review question still missing with the app's own code (only the AI call goes to
 * Claude Code instead of the API), and sync after each lecture so nothing is lost if the run is cut short.
 */
import { byModule, db, kvSet } from '../src/db';
import { RefusedError, setBackend, type JsonCall } from '../src/ai/client';
import { syncOnce } from '../src/sync/sync';
import type { Remote } from '../src/sync/remote';
import { buildLectures } from '../src/learn/lectures';
import { sectionsToWrite, writeLecture } from '../src/learn/sections';
import { topUpPool } from '../src/engine/generate';
import { describeRun, WRITER_KEY, type WriterReport } from '../src/learn/writer';
import { predictionFor, writePrediction } from '../src/learn/predict';
import { needsSimple, simpleFor, writeSimple } from '../src/learn/simple';
import { sectionsOf } from '../src/learn/lectures';
import { writeBriefing } from '../src/learn/briefing';
import { papersFor } from '../src/papers/store';
import { writeGuide } from '../src/papers/guide';
import { addContext, needsContext } from '../src/learn/context';
import { writeEvidence } from '../src/learn/evidence';
import { writeLinks } from '../src/learn/crosslinks';
import { addDiagrams, drawModels, dropNonDrawings, dropRedundantDrawings } from '../src/learn/diagrams';
import { foldRepeats } from '../src/learn/dedupe';
import { groupPoints, joinSubtopics } from '../src/learn/points';
import { auditQuestions } from '../src/learn/audit';
import { markCore } from '../src/learn/core';
import { writeVariants } from '../src/learn/variants';
import { evenOptions } from '../src/learn/lengths';
import { daysToExam } from '../src/plan/deadline';
import { examDate } from '../src/plan/store';

/** Fewer unseen mixed-review questions than this in a module: write some more. */
const POOL_LOW = 10;
/** Older sections given context questions per run (spreads the subscription use over a few runs). */
const CONTEXT_PER_RUN = 12;
/** Lectures given evidence cards per run. */
const EVIDENCE_PER_RUN = 6;
/** Lesson sections given simple lines and key-term meanings per run. */
const SIMPLE_PER_RUN = 20;

export interface RunOptions {
  remote: Remote;
  backend: (call: JsonCall) => Promise<unknown>;
  device: string;
  /** only these modules (id or name, any case); all when empty */
  modules?: string[];
  log?: (m: string) => void;
}

export async function run({ remote, backend, device, modules = [], log = console.log }: RunOptions): Promise<WriterReport> {
  // the safety filter is hit and miss on ordinary biology: a refused lesson section gets one more try,
  // then the same request goes to Sonnet
  setBackend((call) => {
    const ifRefused = (next: JsonCall) => (e: unknown) => {
      if (!(e instanceof RefusedError) || call.purpose !== 'lesson section') throw e;
      return backend(next);
    };
    return backend(call).catch(ifRefused(call)).catch(ifRefused({ ...call, tier: 'MARK' }));
  });
  /** A step the model declines (a safety filter on legitimate biology) is skipped; the rest of the run carries on. */
  const unlessDeclined = async <T>(what: string, f: () => Promise<T>, skipped: T): Promise<T> => {
    try {
      return await f();
    } catch (e) {
      if (!(e instanceof RefusedError)) throw e;
      log(`Skipped ${what}: the model declined it.`);
      return skipped;
    }
  };
  log('Fetching your synced data…');
  await syncOnce(remote, device);
  const d = await db();
  const want = modules.map((m) => m.toLowerCase());
  const all = (await d.getAll('modules')).filter((m) => !want.length || want.includes(m.id.toLowerCase()) || want.includes(m.name.toLowerCase()));
  if (want.length && !all.length) throw new Error(`No module called ${modules.join(', ')}.`);
  // the next exam's module first, so a run cut short has done what's needed soonest; nothing once the exam has come
  const left = new Map<string, number>();
  for (const m of all) left.set(m.id, daysToExam(await examDate(m.id)));
  const mods = all.filter((m) => left.get(m.id)! > 0).sort((a, b) => (left.get(a.id)! < left.get(b.id)! ? -1 : left.get(a.id)! > left.get(b.id)! ? 1 : 0));

  const report: WriterReport = { upd: 0, device, lectures: 0, sections: 0, questions: 0, predictions: 0, simple: 0, papers: 0, context: 0, evidence: 0, links: 0 };
  let contextLeft = CONTEXT_PER_RUN;
  let evidenceLeft = EVIDENCE_PER_RUN;
  let simpleLeft = SIMPLE_PER_RUN;
  const activeItems = async (moduleId: string) => (await byModule('items', moduleId)).filter((i) => i.status === 'active').length;
  try {
    // first run of the day: the morning briefing
    if (!want.length) {
      report.briefing = await writeBriefing();
      if (report.briefing) log('Wrote this morning’s briefing.');
    }
    for (const mod of mods) {
      // past papers: read once for the module's exam style guide (and which ILOs they examine)
      for (const p of (await papersFor(mod.id)).filter((x) => !x.guide)) {
        log(`${mod.name}: reading past paper ${p.title}…`);
        await writeGuide(p);
        report.papers!++;
        await syncOnce(remote, device);
      }
      for (const L of (await buildLectures(mod.id)).filter((l) => l.iloIds.length)) {
        const todo = (await sectionsToWrite(L)).length;
        if (!todo) continue;
        log(`${mod.name} · Lecture ${L.number}: writing ${todo} lesson section${todo === 1 ? '' : 's'}…`);
        const error = await writeLecture(L, (id, why) => log(`${mod.name} · Lecture ${L.number}: ${id} not written: ${why}`));
        const written = todo - (await sectionsToWrite(L)).length;
        report.sections += written;
        if (written) report.lectures++;
        if (error) throw new Error(error);
        await syncOnce(remote, device);
      }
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
      // lessons written before exam-style questions: add context questions (lesson if unstarted, else review)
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
      // older questions that lean on the lecture's words or miss context: rewritten to stand alone, or retired
      let fixed = 0, batches = 0;
      for (; batches < 5; batches++) {
        const n = await auditQuestions(mod.id);
        if (n === null) break;
        fixed += n;
      }
      if (batches) {
        if (fixed) log(`${mod.name}: quality check fixed or retired ${fixed} question${fixed === 1 ? '' : 's'} that needed the lecture to answer`);
        await syncOnce(remote, device);
      }
      // a flowchart or table isn't a diagram: those questions go back to plain written answers
      const dropped = await dropNonDrawings(mod.id);
      if (dropped) {
        log(`${mod.name}: ${dropped} question${dropped === 1 ? '' : 's'} no longer ask for a flowchart or table`);
        await syncOnce(remote, device);
      }
      // drawings that only repeat the written answer: back to plain written answers (each drawing is checked once)
      let plain = 0;
      for (let k = 0; k < 3; k++) {
        const n = await unlessDeclined(`drawing check for ${mod.name}`, () => dropRedundantDrawings(mod.id), null);
        if (n === null) break;
        plain += n;
      }
      if (plain) {
        log(`${mod.name}: ${plain} question${plain === 1 ? '' : 's'} no longer ask for a drawing that only repeated the written answer`);
        await syncOnce(remote, device);
      }
      // older written questions: add a diagram where the best answer would have one (a few batches a run)
      let diag = 0;
      for (let k = 0; k < 3; k++) {
        const n = await addDiagrams(mod.id);
        if (n === null) break;
        diag += n;
      }
      if (diag) {
        log(`${mod.name}: ${diag} older question${diag === 1 ? '' : 's'} now ask for a diagram`);
        report.questions += diag;
        await syncOnce(remote, device);
      }
      // the model diagram for each drawing question, drawn as a real labelled diagram
      // (after new diagram questions are added, so they're drawn in the same run)
      const drawn = await unlessDeclined(`model drawings for ${mod.name}`, () => drawModels(mod.id, 12), null);
      if (drawn?.tried) {
        log(`${mod.name}: ${drawn.drawn} model diagram${drawn.drawn === 1 ? '' : 's'} drawn${drawn.tried > drawn.drawn ? ` (${drawn.tried - drawn.drawn} came out unusable: the feature list stays)` : ''}`);
        await syncOnce(remote, device);
      }
      // questions that only reword another on the same ILO: fold them into one (a few ILOs a run)
      let reps = 0, checked = 0;
      for (; checked < 8; checked++) {
        const n = await foldRepeats(mod.id);
        if (n === null) break;
        reps += n;
      }
      if (checked) {
        if (reps) log(`${mod.name}: folded ${reps} repeat question${reps === 1 ? '' : 's'} into the ones they repeat`);
        await syncOnce(remote, device);
      }
      // every question joins a subtopic of its ILO, which is what spaced repetition schedules (free)
      const folded = await joinSubtopics(mod.id);
      if (folded) log(`${mod.name}: ${folded} question${folded === 1 ? '' : 's'} joined a subtopic of their ILO`);
      // data and context questions you got right: a new version with fresh data or scenario replaces each
      const fresh = await unlessDeclined(`new versions of data questions for ${mod.name}`, () => writeVariants(mod.id, 10), 0);
      if (fresh) {
        log(`${mod.name}: ${fresh} data or context question${fresh === 1 ? '' : 's'} you got right now come back with fresh data`);
        await syncOnce(remote, device);
      }
      // questions on the same point: one review schedule, taking turns (a few ILOs a run)
      let grouped = 0, ilos = 0;
      for (; ilos < 8; ilos++) {
        const n = await groupPoints(mod.id);
        if (n === null) break;
        grouped += n;
      }
      if (ilos) {
        if (grouped) log(`${mod.name}: ${grouped} questions grouped by the point they test (${ilos} ILO${ilos === 1 ? '' : 's'})`);
        await syncOnce(remote, device);
      }
      // big essay-worthy ideas: reviewed more often, more and deeper extras
      const cored = await unlessDeclined(`core concepts for ${mod.name}`, () => markCore(mod.id), 0);
      if (cored) {
        log(`${mod.name}: ${cored} question${cored === 1 ? '' : 's'} changed core-concept status`);
        await syncOnce(remote, device);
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
      const unseen = (await byModule('items', mod.id)).filter((i) => i.status === 'active' && !i.sectionId && !i.needs && !i.paper && i.seenCount === 0).length;
      if (unseen < POOL_LOW) {
        log(`${mod.name}: writing review questions…`);
        const before = await activeItems(mod.id);
        await unlessDeclined(`review questions for ${mod.name}`, () => topUpPool(mod.id, 4), undefined);
        report.questions += Math.max(0, (await activeItems(mod.id)) - before);
      }
    }
    // questions linking two modules (when there's enough new material)
    for (let i = 0; i < mods.length; i++) for (let j = i + 1; j < mods.length; j++) {
      const n = await unlessDeclined(`links between ${mods[i].name} and ${mods[j].name}`, () => writeLinks(mods[i], mods[j]), 0);
      if (n) {
        log(`${mods[i].short} ↔ ${mods[j].short}: ${n} link question${n === 1 ? '' : 's'}`);
        report.links! += n;
        report.questions += n;
        await syncOnce(remote, device);
      }
    }
  } catch (e) {
    report.error = (e as Error).message;
  }
  // only report (and push) when something happened, so a run with nothing to do leaves no trace
  if (report.sections || report.questions || report.predictions || report.simple || report.briefing || report.papers || report.context || report.error) {
    report.upd = Date.now();
    await kvSet(WRITER_KEY, report);
    await syncOnce(remote, device);
  }
  log(`Done: ${describeRun(report)}${report.error ? `. Stopped early: ${report.error}` : ''}.`);
  return report;
}
