/**
 * Choosing scenes for lessons on the write-ahead computer (subscription). It picks from the families in catalogue.ts, whose
 * parts and movements were checked by eye; it never draws. Steps about the same process share its animation; about.ts gives the rest a plain model. One request a lecture, one more to fix or drop what a second,
 * separate look says the step doesn't support. A step no family suits keeps the picture it had.
 */
import { callJSON } from '../ai/client';
import { byModule } from '../db';
import { isFolded, readToOf } from '../learn/progress';
import { obj, started } from '../learn/repeats';
import { sectionsOf } from '../learn/lectures';
import type { Item, LearnSection, Lecture } from '../types';
import { CATALOGUE, type FamilyId } from './catalogue';
import { moves, RULES, type Scene, sceneProblem, tidy, type Value } from './spec';
import { final, readyScenes, saveScenes, settledFor } from './store';

const str = { type: 'string' }, int = { type: 'integer' }, strs = { type: 'array', items: str };
const pairs = { type: 'array', items: obj({ key: str, value: str }) };
const SCENES = obj({ scenes: { type: 'array', items: obj({ step: int, family: str, start: pairs, names: pairs, stages: { type: 'array', items: obj({ say: str, set: pairs, show: strs }) } }) } });
const VERDICTS = obj({ wrong: { type: 'array', items: obj({ step: int, why: str }) } });

interface Pair { key: string; value: string }
interface Draft { step: number; family: string; start: Pair[]; names: Pair[]; stages: { say: string; set: Pair[]; show: string[] }[] }

const families = Object.entries(CATALOGUE).filter(([, f]) => !f.own).map(([id, f]) =>
  `## ${id}\n${f.use}\nStates:\n${Object.entries(f.keys).map(([k, x]) => `- ${k}: ${Array.isArray(x.is) ? x.is.map((o) => `"${o}"`).join(' | ') : `0 to ${x.is}`} (starts ${JSON.stringify(x.from ?? (Array.isArray(x.is) ? x.is[0] : 0))}). ${x.what}`).join('\n')}\nLabels (id: usual wording): ${Object.entries(f.labels).map(([k, l]) => `${k}: ${l}`).join('; ')}`).join('\n\n');

export const SCENE_SYSTEM = `You choose diagrams for the steps of a university biology lesson. The student reads all of a step's text first, then looks at the picture, then presses Play if it moves. They told us that needless movement distracts them and that an unclear picture does more harm than none. You don't draw. You pick a family of ready-made parts and say which states it is in.

For every step choose one of three:
1. ONE ANIMATION, when the step describes a process with parts that act on each other (an enzyme cutting and filling DNA, a protein being recruited, a strand invading). It tells the whole process in order, in 1 to 6 stages, and plays once. Tell each process once, in full, on the step that describes it best. When another step is about the same process, give it that same animation again, word for word, rather than "none": the student would rather see it again than see nothing.
2. A STILL PICTURE, when a structure, a result, a layout, a relationship or a comparison can be seen: one stage with an empty set, everything given in start. This student learns visually, so when a true, clear still can show what the step is about, give it rather than "none".
3. family "none" (empty lists), when neither helps: history, names, lists, advice, symptoms, or when no family can show it truthfully. The app then shows a plain model of what the step is about, so don't choose a picture just to fill the space. In most lectures a third to a half of the steps end up here, not more: look through every family before giving up on a step. Never fill a step with a picture that only stands beside the topic.

Before choosing, ask: what does this picture show that the words don't? What does each movement stand for? Would a still do as well? Could the student tell what is happening from the picture and caption with the text covered? If an animation has no good answer, use a still; if a still has none, "none".

For each scene:
- start: states already true before Play is pressed, so the first picture is clear and not empty.
- stages, in order. set: states to move to, in the order they happen (1 to 3). States stay as they are until changed. Values are written as text, e.g. "0.6" or "left". Every stage of an animation changes something real.
- say: what is happening in this stage, in at most 9 plain words, e.g. "the wrong base is cut off". Only what the step says. It must match what the stage shows.
- show: 1 to 3 label ids for things visible at the end of the stage. Proteins on DNA already carry their names, so don't list p1 to p5.
- names: label wording for this step, e.g. p1: "MRN complex". Use the lesson's own words, at most 30 characters. Rename any label whose usual wording would be wrong here. A number may appear only if the step gives it.

Rules:
- Only show what this step says or takes for granted. Never show a mechanism, order, direction, cut or result that the text doesn't support. If the closest family would mislead, use "none".
- Bar charts are still, and only for one measurable amount compared between 2 to 4 named cases. Heights are to scale: if the step says 100-fold, one bar is 100 times the other. Put the step's own amounts in names a2, b2, c2, d2 and what is measured in names.y. No bars for "better", "more suitable" or things with no amounts.
- A graph moves only when something introduced in the step changes a line or curve that is already there. Never animate a graph being drawn.
- A label must be the name of the very part it points at: a primer is not its enzyme, and library inserts are not sequencing reads.
- Two proteins never share a place on the DNA or RNA: move one off first. Take a protein off once its job is done. Close cuts (nick "none") when the text says they are sealed.
- Respect every "needs" note. Don't name a label for a thing that isn't on screen.
- UK spelling. One entry for every step given.

Examples:
Step: "NER removes a patch of about 30 nucleotides around bulky, helix-distorting damage. The resulting gap is refilled using the complementary strand as template."
{"family":"dna","start":[{"key":"lesion","value":"bulky"},{"key":"bend","value":"1"}],"names":[{"key":"gap","value":"about 30 nucleotides removed"},{"key":"bottom","value":"template"}],"stages":[{"say":"the patch around the damage is removed","set":[{"key":"nick","value":"both"},{"key":"gap","value":"13"}],"show":["gap"]},{"say":"the gap is refilled from the template","set":[{"key":"fill","value":"1"},{"key":"nick","value":"none"}],"show":["fill","bottom"]}]}
Step: "Proofreading takes the error rate from about 1 in 100,000 to about 1 in 10 million, about 100-fold better."
{"family":"chart","start":[{"key":"a","value":"1"},{"key":"b","value":"0.01"}],"names":[{"key":"a","value":"without proofreading"},{"key":"b","value":"with proofreading"},{"key":"a2","value":"about 1 in 100,000"},{"key":"b2","value":"about 1 in 10 million"},{"key":"y","value":"Error rate"}],"stages":[{"say":"about 100-fold fewer errors","set":[],"show":["a","b"]}]}

FAMILIES

${families}`;

export const SCENE_CHECK_SYSTEM = `You are the quality check on diagrams before a student learns from them. They learn visually, and are distracted by needless movement and by pictures they can't follow. For each step of a university biology lesson you get its text and what the diagram shows: its start, then each stage of one animation that plays once. "still" means nothing moves. You know biology well. List a diagram if any of these is true:
- it shows something false or that the text contradicts: an order, direction, strand, parent, amount or outcome, or a label or caption on the wrong thing
- with the text covered, the student could not tell from the picture and captions what is happening
- it only stands beside the topic instead of showing what the step says
- a movement stands for nothing in the text (ask for a still instead)
Don't list a diagram for being the same as another step's (repeats are wanted where both steps are about that process), for being simple, for showing only part of the step, or for showing what the words also say: seeing it is the point. A simplified diagram that is true and clear is good. For each one say in a sentence what is wrong, and how to put it right, or "use none" if no picture could. Return an empty list if all are good.

What each diagram's states mean:

${families}`;

const values = (f: FamilyId, ps: Pair[]) => Object.fromEntries(ps.map(({ key, value }) => [key, Array.isArray(CATALOGUE[f].keys[key]?.is) ? value : value.trim() === '' ? value : Number(value)] as [string, Value]));

/** The computer's answer as a scene, tidied, or null for "none". May still be unsound: newProblem decides. */
export function toScene(d: Draft): Scene | null {
  const f = d.family as FamilyId;
  if (!CATALOGUE[f]) return d.family === 'none' ? null : { f, stages: [] };
  const names = Object.fromEntries(d.names.map((n) => [n.key, n.value.trim()])), start = values(f, d.start);
  const stages = d.stages.map((g) => ({ say: g.say.trim(), set: values(f, g.set), show: g.show.slice(0, 3) }));
  // the strands are only called damaged and intact when there is damage
  if (f === 'dna' && ![start, ...stages.map((g) => g.set)].some((x) => x.lesion || x.lost)) { names.top ??= 'one strand'; names.bottom ??= 'other strand'; }
  return { r: RULES, f, start, names, stages };
}

/** The checks that cost nothing: sound states, a caption for everything that moves, and bars that agree with the step's numbers. */
export function newProblem(raw: Scene, text: string): string | null {
  const bad = sceneProblem(raw, text);
  if (bad) return bad;
  const s = tidy(raw);
  if (moves(s) && s.stages.some((g) => !g.say)) return 'every stage of an animation needs a caption';
  if (moves(s) && s.stages.some((g) => !Object.keys(g.set ?? {}).length)) return 'a stage changes nothing: join it to another, or make the whole scene a still';
  if (s.f !== 'chart' || (s.start?.kind ?? 'bars') !== 'bars') return null;
  const bars = ['a', 'b', 'c', 'd'].filter((k) => s.names?.[k]).map((k) => Number(s.start?.[k] ?? 0));
  if (bars.length < 2) return 'a chart needs at least two named bars';
  const folds = [...text.matchAll(/(\d[\d,]*)(?:-fold| times (?:more|less|fewer|higher|lower|faster|slower|larger|smaller))/g)].map((m) => Number(m[1].replace(/,/g, '')));
  const ratio = Math.max(...bars) / Math.max(1e-9, Math.min(...bars));
  if (bars.length === 2 && folds.length && !folds.some((x) => Math.abs(Math.log(ratio / x)) < Math.log(1.3))) return `the bars differ ${ratio.toFixed(1)}-fold, but the step says ${folds.join(' or ')}-fold`;
  return null;
}

const ask = <T,>(system: string, user: string, schema: Record<string, unknown>) =>
  callJSON<T>({ purpose: 'lesson scenes', tier: 'MARK', system, user, schema, maxTokens: 32_000, expectedOutputTokens: 8000, effort: 'medium' });

export interface StepIn { section: string; text: string }

/** Scenes for these steps, by their text. null: no family suits it, or what came back was not sound. Nothing is saved here. */
export async function chooseScenes(lecture: string, steps: StepIn[]) {
  const line = (n: number) => `${n}. ${steps[n - 1].text}`;
  const got = new Map<number, Scene | null>(), why = new Map<number, string>();
  const take = (ds: Draft[], only?: Set<number>) => {
    for (const d of ds) {
      if (!steps[d.step - 1] || (only && !only.has(d.step))) continue;
      const s = toScene(d), bad = s && newProblem(s, steps[d.step - 1].text);
      if (bad) why.set(d.step, bad); else { got.set(d.step, s); why.delete(d.step); }
    }
  };
  take((await ask<{ scenes: Draft[] }>(SCENE_SYSTEM, `LECTURE: ${lecture}\n${steps.map((s, i) => `${i && steps[i - 1].section === s.section ? '' : `\nSECTION: ${s.section}\n`}${line(i + 1)}`).join('\n')}`, SCENES)).scenes ?? []);
  const shown = (n: number) => { const s = tidy(got.get(n)!); return `${line(n)}\nDIAGRAM${moves(s) ? '' : ' (still)'}: ${JSON.stringify(s)}`; };
  const check = async (ns: number[]) => {
    if (!ns.length) return;
    for (const w of (await ask<{ wrong: { step: number; why: string }[] }>(SCENE_CHECK_SYSTEM, ns.map(shown).join('\n\n'), VERDICTS)).wrong ?? []) if (ns.includes(w.step)) { why.set(w.step, w.why); got.delete(w.step); }
  };
  await check([...got].filter(([, s]) => s).map(([n]) => n));
  const redo = [...why.keys()].sort((a, b) => a - b), dropped = new Map(why);
  if (redo.length) {
    take((await ask<{ scenes: Draft[] }>(SCENE_SYSTEM, `LECTURE: ${lecture}\nThe diagrams chosen for these steps had problems. Choose again so the problem is gone, or answer "none".\n\n${redo.map((n) => `${line(n)}\nPROBLEM: ${why.get(n)}`).join('\n\n')}`, SCENES)).scenes ?? [], new Set(redo));
    await check(redo.filter((n) => got.get(n)));
  }
  // a step the reply left out has no entry, so the next run asks again; one that failed twice is settled as null
  const done = steps.flatMap((s, i) => (got.has(i + 1) || dropped.has(i + 1) ? [[s.text, got.get(i + 1) ?? null] as const] : []));
  return { scenes: Object.fromEntries(done) as Record<string, Scene | null>, redone: redo.length, problems: dropped };
}

/** Unread steps shown in a lesson that no scene has been looked for yet. */
async function unseen(lecture: Lecture, secs: LearnSection[], items: Map<string, Item>) {
  const ready = await readyScenes(lecture.id), todo: (StepIn & { s: LearnSection })[] = [];
  for (const s of secs) {
    const have = await settledFor(s);
    s.points.forEach((p, k) => { if (!p.repeatOf && !started(s, k, items) && !final(ready, p.text) && !(p.text in have)) todo.push({ s, section: s.title, text: p.text }); });
  }
  return todo;
}

/** How many of a module's steps still wait for that. 0: this job is finished for good, unless a step is reworded. */
export async function scenesLeft(moduleId: string): Promise<number> {
  const [lectures, stored, itemList] = await Promise.all([byModule('lectures', moduleId), byModule('sections', moduleId), byModule('items', moduleId)]);
  const items = new Map<string, Item>(itemList.map((i) => [i.id, i]));
  let n = 0;
  for (const l of lectures.filter((x) => x.number > 0)) n += (await unseen(l, sectionsOf(l, stored), items)).length;
  return n;
}

/** How far ahead of the last lecture you've started a lecture gets scenes even if its repeated steps aren't merged yet. */
const SOON = 2;

/**
 * Choose scenes for the next lecture with unread steps that have none, in the order they are studied (null: none left).
 * Lectures are left until their repeated steps have been merged, as that rewords them, unless they are about to be studied.
 */
export async function scenesNext(moduleId: string, tried = new Set<string>()): Promise<{ lecture: Lecture; steps: number; scenes: number } | null> {
  const [lectures, stored, itemList] = await Promise.all([byModule('lectures', moduleId), byModule('sections', moduleId), byModule('items', moduleId)]);
  const items = new Map<string, Item>(itemList.map((i) => [i.id, i]));
  const all = lectures.filter((l) => l.number > 0 && l.iloIds.length).map((l) => ({ l, secs: sectionsOf(l, stored) })).sort((a, b) => a.l.number - b.l.number);
  const now = Math.max(0, ...all.filter(({ secs }) => secs.some((s) => readToOf(s) > 0)).map(({ l }) => l.number));
  for (const { l: lecture, secs } of [...all.filter(({ l }) => l.number >= now), ...all.filter(({ l }) => l.number < now)]) {
    if (tried.has(lecture.id)) continue;
    const todo = await unseen(lecture, secs, items);
    if (!todo.length) continue;
    // fewer than two unread steps are never merged, so there is nothing to wait for
    const merged = secs.every((s) => s.repeats?.folded) || secs.some((s) => s.points.some(isFolded)) || todo.length < 2;
    if (!merged && lecture.number > now + SOON) continue;
    tried.add(lecture.id);
    const { scenes } = await chooseScenes(lecture.title, todo);
    for (const s of new Set(todo.map((t) => t.s))) await saveScenes(s, Object.fromEntries(todo.filter((t) => t.s === s && t.text in scenes).map((t) => [t.text, scenes[t.text]])));
    return { lecture, steps: todo.length, scenes: Object.values(scenes).filter(Boolean).length };
  }
  return null;
}
