/**
 * Choosing scenes for lessons on the write-ahead computer (subscription). It picks from the families in catalogue.ts, whose
 * parts and movements were checked by eye; it never draws. One request a lecture, one more to fix or drop what a second,
 * separate look says the step doesn't support. A step no family suits keeps the picture it had.
 */
import { callJSON } from '../ai/client';
import { byModule } from '../db';
import { isFolded, readToOf } from '../learn/progress';
import { obj, started } from '../learn/repeats';
import { sectionsOf } from '../learn/lectures';
import type { Item, LearnSection, Lecture } from '../types';
import { CATALOGUE, type FamilyId } from './catalogue';
import { clauses, type Scene, sceneProblem, type Value } from './spec';
import { readyScenes, saveScenes, settledFor } from './store';

const str = { type: 'string' }, int = { type: 'integer' }, strs = { type: 'array', items: str };
const pairs = { type: 'array', items: obj({ key: str, value: str }) };
const SCENES = obj({ scenes: { type: 'array', items: obj({ step: int, family: str, start: pairs, names: pairs, stages: { type: 'array', items: obj({ to: int, set: pairs, show: strs }) } }) } });
const VERDICTS = obj({ wrong: { type: 'array', items: obj({ step: int, why: str }) } });

interface Pair { key: string; value: string }
interface Draft { step: number; family: string; start: Pair[]; names: Pair[]; stages: { to: number; set: Pair[]; show: string[] }[] }

const families = Object.entries(CATALOGUE).map(([id, f]) =>
  `## ${id}\n${f.use}\nStates:\n${Object.entries(f.keys).map(([k, x]) => `- ${k}: ${Array.isArray(x.is) ? x.is.map((o) => `"${o}"`).join(' | ') : `0 to ${x.is}`} (starts ${JSON.stringify(x.from ?? (Array.isArray(x.is) ? x.is[0] : 0))}). ${x.what}`).join('\n')}\nLabels (id: usual wording): ${Object.entries(f.labels).map(([k, l]) => `${k}: ${l}`).join('; ')}`).join('\n\n');

export const SCENE_SYSTEM = `You choose animated 3D diagrams for the steps of a university biology lesson. The student learns visually and struggles with blocks of text: the picture must show exactly what the words say, as they say it. You don't draw. You pick a family of ready-made 3D parts and say which states it moves through.

Each step's text is cut into numbered clauses. A scene plays in 1 to 5 stages. Each stage shows the text up to one clause and moves the picture to match it.
- to: the number of the last clause the stage shows. Stages go forward, and the last stage ends at the step's last clause. Start a new stage where the picture changes; keep clauses together when they describe one thing.
- set: states to move to in this stage, in the order they happen (1 to 3 is best). States stay as they are until changed. Values are written as text, e.g. "0.6" or "left".
- show: 1 to 3 label ids to show in this stage, for things that are visible at its end.
- start: states already true before the step begins, so the picture starts where the text does.
- names: label wording for this step, e.g. p1: "MRN complex". Chart bars appear only for a, b, c and d that are named here. Use the lesson's own words, at most 30 characters. Rename any label whose usual wording would be wrong here. A number may appear only if the step gives it.

Rules:
- Only show what this step says or takes for granted. Never show a mechanism, order, direction, cut or result that the text doesn't support. If the closest family would mislead, don't use it.
- Aim for a scene on most steps: this student needs one. Look past the first idea. Comparisons, trade-offs, amounts, rates and costs ("more", "slower", "cheaper", "a larger share") are chart bars with the things compared as names and y as what is measured, heights showing only which is larger. A result seen on a gel or plate is the lab family. A method can be shown by the thing it acts on. A step about a consequence can show that consequence.
- A chart compares one measurable thing between two or more named cases. Never chart factors to weigh up, two different measures side by side, or a single bar.
- A label must be the name of the very part it points at: a primer is not its enzyme, and library inserts are not sequencing reads.
- family "none" (empty lists) is right when a picture would add nothing or mislead: history, naming, a list of unrelated points, arithmetic.
- Something should change in most scenes, in time with the text. Steps next to each other should not look identical: show what is new in each.
- Two proteins never share a place on the DNA or RNA: move one off first. Take a protein off once its job is done. Close cuts (nick "none") when the text says they are sealed.
- A stage shows at most about two sentences of new text; split a longer step into more stages, even if little changes.
- Respect every "needs" note. Don't name a label for a thing that isn't on screen.
- UK spelling. One entry for every step given.

Examples:
Step: "[0] NER removes a patch of about 30 nucleotides around bulky, helix-distorting damage. [1] The resulting gap is refilled using the complementary strand as template."
{"family":"dna","start":[{"key":"lesion","value":"bulky"},{"key":"bend","value":"1"}],"names":[{"key":"gap","value":"about 30 nucleotides removed"},{"key":"bottom","value":"template"}],"stages":[{"to":0,"set":[{"key":"nick","value":"both"},{"key":"bend","value":"0"},{"key":"gap","value":"12"}],"show":["gap"]},{"to":1,"set":[{"key":"fill","value":"1"},{"key":"nick","value":"none"}],"show":["fill","bottom"]}]}
Step: "[0] The MRN complex binds the broken ends [1] and an endonuclease trims the 5' ends, [2] leaving 3' single-stranded overhangs."
{"family":"dna","start":[{"key":"apart","value":"1"}],"names":[{"key":"p1","value":"MRN complex"},{"key":"p2","value":"endonuclease"}],"stages":[{"to":0,"set":[{"key":"p1","value":"left"}],"show":["p1","ends"]},{"to":2,"set":[{"key":"p2","value":"right"},{"key":"trim","value":"1"}],"show":["p2","overhang"]}]}

FAMILIES

${families}`;

export const SCENE_CHECK_SYSTEM = `You check animated diagrams before a student learns from them. For each step of a university biology lesson you get its text and what the diagram shows, stage by stage. You know biology well. List only the diagrams that would teach something wrong or confuse: they show something the text contradicts, an order, direction, strand, parent or outcome that is false, a label on the wrong thing, or a picture that has nothing to do with the step. A diagram that shows only part of the step, or simplifies it, is fine. For each one say in a sentence what is wrong. Return an empty list if all are sound.

What each diagram's states mean:

${families}`;

const values = (f: FamilyId, ps: Pair[]) => Object.fromEntries(ps.map(({ key, value }) => [key, Array.isArray(CATALOGUE[f].keys[key]?.is) ? value : value.trim() === '' ? value : Number(value)] as [string, Value]));

/** The computer's answer as a scene, tidied, or null for "none". May still be unsound: sceneProblem decides. */
export function toScene(d: Draft, text: string): Scene | null {
  const f = d.family as FamilyId;
  if (!CATALOGUE[f]) return d.family === 'none' ? null : { f, stages: [] };
  const names = Object.fromEntries(d.names.map((n) => [n.key, n.value.trim()])), start = values(f, d.start);
  const stages = d.stages.map((g) => ({ to: g.to, set: values(f, g.set), show: g.show.slice(0, 3) }));
  if (stages.length) stages[stages.length - 1].to = clauses(text).length - 1;
  if (f === 'chart' && stages.length && !stages.some((g) => g.set.kind && g.set.kind !== 'bars') && (start.kind ?? 'bars') === 'bars') {
    // every bar is labelled, and the graph never opens empty: bars that would only appear later are there from the first stage
    const bars = ['a', 'b', 'c', 'd'].filter((k) => names[k]), first = stages[0].set;
    for (const g of stages) g.show = [...bars, ...(names.y && bars.length < 4 ? ['y'] : [])];
    if (!bars.some((k) => Number(first[k] ?? start[k] ?? 0) > 0)) for (const k of bars) { const g = stages.find((x) => x.set[k] !== undefined); if (g && g !== stages[0]) { first[k] = g.set[k]; delete g.set[k]; } }
    start.grow = 1;
    for (const g of stages) delete g.set.grow;
  } else if (f === 'chart' && stages.length && !start.grow) stages[0].set.grow ??= 1; // nor does any other graph
  // the strands are only called damaged and intact when there is damage
  if (f === 'dna' && ![start, ...stages.map((g) => g.set)].some((x) => x.lesion || x.lost)) { names.top ??= 'one strand'; names.bottom ??= 'other strand'; }
  return { f, start, names, stages };
}

const ask = <T,>(system: string, user: string, schema: Record<string, unknown>) =>
  callJSON<T>({ purpose: 'lesson scenes', tier: 'MARK', system, user, schema, maxTokens: 32_000, expectedOutputTokens: 8000, effort: 'medium' });

export interface StepIn { section: string; text: string }

/** Scenes for these steps, by their text. null: no family suits it, or what came back was not sound. Nothing is saved here. */
export async function chooseScenes(lecture: string, steps: StepIn[]) {
  const line = (n: number) => `${n}. ${clauses(steps[n - 1].text).map((c, i) => `[${i}] ${c.trim()}`).join(' ')}`;
  const got = new Map<number, Scene | null>(), why = new Map<number, string>();
  const take = (ds: Draft[], only?: Set<number>) => {
    for (const d of ds) {
      if (!steps[d.step - 1] || (only && !only.has(d.step))) continue;
      const s = toScene(d, steps[d.step - 1].text), bad = s && sceneProblem(s, steps[d.step - 1].text);
      if (bad) why.set(d.step, bad); else { got.set(d.step, s); why.delete(d.step); }
    }
  };
  take((await ask<{ scenes: Draft[] }>(SCENE_SYSTEM, `LECTURE: ${lecture}\n${steps.map((s, i) => `${i && steps[i - 1].section === s.section ? '' : `\nSECTION: ${s.section}\n`}${line(i + 1)}`).join('\n')}`, SCENES)).scenes ?? []);
  const shown = (n: number) => { const s = got.get(n)!; return `${line(n)}\nDIAGRAM: ${JSON.stringify(s)}`; };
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
    s.points.forEach((p, k) => { if (!p.repeatOf && !started(s, k, items) && !(p.text in ready) && !(p.text in have)) todo.push({ s, section: s.title, text: p.text }); });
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
