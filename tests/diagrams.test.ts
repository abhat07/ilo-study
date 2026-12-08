import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { itemFields } from '../src/engine/generate';
import { requestParams, setBackend, type JsonCall } from '../src/ai/client';
import { markShortAI } from '../src/engine/marking';
import { addDiagrams, drawModels, dropNonDrawings, dropRedundantDrawings, safeSvg } from '../src/learn/diagrams';
import { newCard } from '../src/engine/scheduler';
import type { GenItemOut } from '../src/ai/prompts';
import type { Item } from '../src/types';

const steps = { kind: 'parts' as const, title: 'Replication fork', columns: [], items: [{ label: 'Helicase', detail: 'unwinds at the fork' }, { label: 'Leading strand', detail: 'continuous, 5 to 3' }, { label: 'Okazaki fragments', detail: 'lagging strand pieces' }] };
const flow = { ...steps, kind: 'process' as const };
const gen = (p: Partial<GenItemOut>): GenItemOut => ({
  type: 'short', transfer: false, prompt: 'Explain one PCR cycle.', options: [], correct_index: 0, option_explanations: [], answer: 'a', accepted_answers: [],
  steps: [], explanation: '', rubric: [{ point: 'Denaturation', marks: 1 }], elaboration_prompt: '', elaboration_answer: '', source_quote: '', beyond_materials: '', ...p,
});

describe('diagram questions', () => {
  it('a written question that needs a diagram keeps the model and gains a marking point for the drawing', () => {
    const f = itemFields(gen({ diagram: { ask: 'a labelled diagram of one PCR cycle', ...steps } }));
    expect(f.diagram?.ask).toBe('a labelled diagram of one PCR cycle');
    expect(f.diagram?.model.items).toHaveLength(3);
    expect(f.rubric.map((r) => r.point)).toEqual(['Denaturation', 'Diagram: a labelled diagram of one PCR cycle']);
  });
  it('a flowchart, cycle or table is not a diagram: no drawing is asked for', () => {
    for (const kind of ['process', 'cycle', 'compare'] as const) expect(itemFields(gen({ diagram: { ask: 'the steps of PCR', ...steps, kind } })).diagram).toBeUndefined();
  });
  it('without a drawing box, no marking point asks for a drawing (a "drawback" is fine)', () => {
    const f = itemFields(gen({ rubric: [{ point: 'Draw a flowchart of PCR', marks: 1 }, { point: 'Names the main drawback', marks: 1 }] }));
    expect(f.rubric.map((r) => r.point)).toEqual(['Names the main drawback']);
  });
  it('no diagram when none is needed, or for other question types', () => {
    expect(itemFields(gen({ diagram: { ask: '', kind: 'none', title: '', columns: [], items: [] } })).diagram).toBeUndefined();
    expect(itemFields(gen({ type: 'multi', options: ['a', 'b', 'c', 'd'], correct_indices: [0, 1], diagram: { ask: 'x', ...steps } })).diagram).toBeUndefined();
  });
  it('the drawing is sent to the marker as an image, before the text', () => {
    const p = requestParams({ purpose: 'm', tier: 'BULK', system: 's', user: 'u', images: ['QUJD'], schema: {}, maxTokens: 10, expectedOutputTokens: 1 });
    const content = p.messages[0].content as { type: string }[];
    expect(content.map((c) => c.type)).toEqual(['image', 'text']);
  });
});

const T0 = 1_800_000_000_000;
const item = (p: Partial<Item>): Item => ({
  id: 'q1', moduleId: 'M', iloIds: [], type: 'short', level: 2, transfer: false, prompt: 'Explain one PCR cycle.', options: [], correctIndex: 0, distractorWhy: [],
  answer: 'Denature, anneal, extend.', acceptedAnswers: [], steps: [], explanation: '', rubric: [{ point: 'Denaturation', marks: 1 }],
  elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '', source: { chunkId: '', fileName: 'x', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: '' },
  cacheKey: 'k', model: 'm', createdAt: T0, status: 'active', card: newCard(), seenCount: 0, ...p,
});

describe('marking and adding diagrams', () => {
  beforeEach(() => {
    (globalThis as any).indexedDB = new IDBFactory();
    __resetDbForTests();
  });
  afterEach(() => setBackend(undefined as any));
  const out = { marks_available: 2, marks_awarded: 2, points: [], overall_reasoning: '', confidence: 'high', feedback: '', exam_class: '', exam_percent: 0 };

  it('the marker sees the drawing, what was asked for and the model; or is told none was drawn', async () => {
    const calls: JsonCall[] = [];
    setBackend(async (c) => { calls.push(c); return out; });
    const q = item({ diagram: { ask: 'one PCR cycle', model: steps }, rubric: [{ point: 'Denaturation', marks: 1 }, { point: 'Diagram: one PCR cycle', marks: 1 }] });
    await markShortAI(q, 'Denature then anneal then extend', 'data:image/png;base64,QUJD');
    expect(calls[0].images).toEqual(['QUJD']);
    expect(calls[0].user).toMatch(/DIAGRAM ASKED FOR: one PCR cycle[\s\S]*drawing is attached/);
    await markShortAI(q, 'Something else entirely');
    expect(calls[1].images).toBeUndefined();
    expect(calls[1].user).toMatch(/did not draw a diagram/);
  });

  it('older written questions are checked once; the ones that need it gain a diagram and its marking point', async () => {
    const d = await db();
    await d.put('items', item({ id: 'a' }));
    await d.put('items', item({ id: 'b', prompt: 'Describe the three steps of PCR.' }));
    let calls = 0;
    setBackend(async () => { calls++; return { questions: [{ n: 2, ask: 'the three steps of PCR', ...steps }] }; });
    expect(await addDiagrams('M')).toBe(1);
    const [a, b] = [await d.get('items', 'a'), await d.get('items', 'b')];
    expect(a!.diagram).toBeUndefined();
    expect(a!.diagramChecked).toBe(true);
    expect(b!.diagram?.ask).toBe('the three steps of PCR');
    expect(b!.rubric.at(-1)?.point).toBe('Diagram: the three steps of PCR');
    expect(await addDiagrams('M')).toBeNull();
    expect(calls).toBe(1);
  });

  it('older questions that asked for a flowchart lose it and its marking point; real drawings stay', async () => {
    const d = await db();
    await d.put('items', item({ id: 'f', diagram: { ask: 'the steps of PCR', model: flow }, rubric: [{ point: 'Denaturation', marks: 1 }, { point: 'Diagram: the steps of PCR', marks: 1 }] }));
    await d.put('items', item({ id: 'p', diagram: { ask: 'a replication fork', model: steps }, rubric: [{ point: 'Diagram: a replication fork', marks: 1 }] }));
    expect(await dropNonDrawings('M')).toBe(1);
    const [f, p] = [await d.get('items', 'f'), await d.get('items', 'p')];
    expect(f!.diagram).toBeUndefined();
    expect(f!.rubric.map((r) => r.point)).toEqual(['Denaturation']);
    expect(p!.diagram?.ask).toBe('a replication fork');
    expect(await dropNonDrawings('M')).toBe(0);
  });
  it('a drawing that only repeats the written answer loses its box and mark; the others are kept and not asked again', async () => {
    const d = await db();
    await d.put('items', item({ id: 'r', diagram: { ask: 'the parts of PCR', model: steps }, rubric: [{ point: 'Denaturation', marks: 1 }, { point: 'Diagram: the parts of PCR', marks: 1 }] }));
    await d.put('items', item({ id: 'k', diagram: { ask: 'a replication fork', model: steps }, rubric: [{ point: 'Diagram: a replication fork', marks: 1 }] }));
    let calls = 0;
    setBackend(async (c) => { calls++; return { redundant: [Number(/(\d+)\. QUESTION: [^\n]*\n   DRAW: the parts of PCR/.exec(c.user)![1])] }; });
    expect(await dropRedundantDrawings('M')).toBe(1);
    const [r, k] = [await d.get('items', 'r'), await d.get('items', 'k')];
    expect(r!.diagram).toBeUndefined();
    expect(r!.rubric.map((x) => x.point)).toEqual(['Denaturation']);
    expect(k!.diagram?.ask).toBe('a replication fork');
    expect(await dropRedundantDrawings('M')).toBeNull();
    expect(calls).toBe(1);
  });
  it('kept drawing questions get their model drawn once; an unsafe drawing is stored as tried, not shown', async () => {
    const d = await db();
    const good = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420"><rect width="640" height="420" fill="#fff"/></svg>';
    await d.put('items', item({ id: 'a', diagram: { ask: 'a replication fork', model: steps }, drawingKept: true }));
    await d.put('items', item({ id: 'b', diagram: { ask: 'a gel', model: steps }, drawingKept: true }));
    await d.put('items', item({ id: 'c', diagram: { ask: 'not checked yet', model: steps } }));
    let calls = 0;
    setBackend(async (c) => { calls++; return { svg: /replication fork/.test(c.user) ? good : good.replace('<rect', '<script>x</script><rect') }; });
    expect(await drawModels('M')).toEqual({ drawn: 1, tried: 2 });
    expect((await d.get('items', 'a'))!.diagram!.svg).toBe(good);
    expect((await d.get('items', 'b'))!.diagram!.svg).toBe('');
    expect((await d.get('items', 'c'))!.diagram!.svg).toBeUndefined();
    expect(await drawModels('M')).toBeNull();
    expect(calls).toBe(2);
  });
  it('only a self-contained SVG counts as a drawing', () => {
    const ok = '<svg viewBox="0 0 1 1"><rect/></svg>';
    expect(safeSvg(ok)).toBe(ok);
    for (const bad of ['<div/>', ok.replace('<rect/>', '<image href="x.png"/>'), ok.replace('<rect/>', '<rect onload="x()"/>'), ok.replace('<rect/>', '<foreignObject/>'), ok + 'junk']) expect(safeSvg(bad)).toBe('');
  });
  it('the check ignores a flowchart offered for an older question', async () => {
    await (await db()).put('items', item({ id: 'a' }));
    setBackend(async () => ({ questions: [{ n: 1, ask: 'the steps of PCR', ...flow }] }));
    expect(await addDiagrams('M')).toBe(0);
  });
});

describe('guidance on longer written questions', () => {
  const g3 = { rubric: [{ point: 'a', marks: 2 }, { point: 'b', marks: 1 }], guide: ' Consider the mechanism and the evidence. ' };
  it('a 3+ mark written question keeps its steer', () => {
    expect(itemFields(gen(g3)).guide).toBe('Consider the mechanism and the evidence.');
  });
  it('no steer on short-mark, empty or non-written questions', () => {
    expect(itemFields(gen({ ...g3, rubric: [{ point: 'a', marks: 2 }] })).guide).toBeUndefined();
    expect(itemFields(gen({ ...g3, guide: '' })).guide).toBeUndefined();
    expect(itemFields(gen({ ...g3, type: 'number' })).guide).toBeUndefined();
  });
});

