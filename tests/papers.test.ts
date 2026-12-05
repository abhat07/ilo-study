import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { parsePaperXml } from '../src/papers/parse';
import { examinedTags, markSat, paperItems, papersFor, savePaper, styleGuide, type PaperRec } from '../src/papers/store';
import { styleBlock } from '../src/ai/prompts';
import { setBackend, type JsonCall } from '../src/ai/client';
import { addContext, needsContext } from '../src/learn/context';
import { newCard } from '../src/engine/scheduler';
import type { Chunk, Ilo, Item, LearnSection, Lecture, Module } from '../src/types';

// ---- a made-up paper in the department's Word format (numbered questions, highlighted answers)
const run = (t: string, hl = false) => `<w:r>${hl ? '<w:rPr><w:highlight w:val="yellow"/></w:rPr>' : ''}<w:t>${t}</w:t></w:r>`;
const para = (t: string, lvl: number | null = null, num = '1', hl = false, img = '') =>
  `<w:p>${lvl === null ? '' : `<w:pPr><w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${num}"/></w:numPr></w:pPr>`}${run(t, hl)}${img ? `<w:r><w:drawing><a:blip r:embed="${img}"/></w:drawing></w:r>` : ''}</w:p>`;
const XML = [
  para('BSc Examination 2031'), para('DEMOGENETICS 2031'), para('Module code: LIFE59999'),
  para('SECTION 1'),
  para('Which ONE of these is a purine? (ONE correct answer)', 0), para('Cytosine', 1), para('Adenine', 1, '1', true), para('Uracil', 1), para('Thymine', 1),
  para('The figure below shows growth data.', 0), para('', null, '1', false, 'rId7'), para('Which TWO statements are correct?'),
  para('Growth is linear', 1), para('Growth doubles each hour', 1, '1', true), para('Growth stops at 3 h', 1), para('Lag phase lasts 1 h', 1, '1', true),
  // formatted like an option by mistake, but it asks a question
  para('Which TWO of the following about drift are correct?', 1), para('It is random', 1, '1', true), para('It needs selection', 1), para('It is stronger in small populations', 1, '1', true),
  para('SECTION 2'),
  para('A plant population colonises a new island (20%).', 0, '18'), para('Calculate the new allele frequency.', 0, '36'), para('Explain the model you used.', 0, '36'),
  para('Marker: Dr Someone'), para('Outline answer:'), para('Use p = 0.1 and s = 0.1.'), para('Explain mean fitness for top marks.'),
  para('Discuss how genomes grow over time.', 0, '18'), para('Moderator: Dr Else'), para('Outline answer:'), para('Transposons and unequal crossing over.'),
  para('End of paper'),
].join('');

describe('reading a past paper', () => {
  const p = parsePaperXml(`<w:document><w:body>${XML}</w:body></w:document>`);
  it('finds the year and module code', () => {
    expect(p.year).toBe(2031);
    expect(p.code).toBe('LIFE59999');
  });
  it('reads each multiple-choice question with its highlighted answers', () => {
    expect(p.mcqs.map((m) => m.correct)).toEqual([[1], [1, 3], [0, 2]]);
    expect(p.mcqs[0].options).toHaveLength(4);
  });
  it('keeps the text and figure between a question and its options', () => {
    expect(p.mcqs[1].prompt).toContain('Which TWO statements are correct?');
    expect(p.mcqs[1].figures).toEqual(['rId7']);
  });
  it('splits a question formatted like an option', () => expect(p.mcqs[2].prompt).toMatch(/drift/));
  it('reads essays with their parts, keeps the mark scheme apart and drops marker names', () => {
    expect(p.essays).toHaveLength(2);
    expect(p.essays[0].prompt).toContain('(a) Calculate');
    expect(p.essays[0].prompt).toContain('(b) Explain');
    expect(p.essays[0].outline).toContain('mean fitness');
    expect(JSON.stringify(p.essays)).not.toContain('Dr Someone');
    expect(p.essays[1].outline).toContain('Transposons');
  });
});

// ---- storage, "I've sat it", tags, style guide
const T0 = 1_800_000_000_000;
const mod: Module = { id: 'GEN', short: 'GEN', name: 'Genetics', createdAt: T0, updatedAt: T0, iloStatus: 'confirmed' };
function use() {
  (globalThis as any).indexedDB = new IDBFactory();
  __resetDbForTests();
}
const parsed = parsePaperXml(`<w:document><w:body>${XML}</w:body></w:document>`);
const rec = (extra: Partial<PaperRec> = {}): PaperRec => ({
  at: T0, upd: T0, id: 'pA', moduleId: 'GEN', fileName: 'GEN 2031.docx', title: parsed.title, year: 2031, mcqs: parsed.mcqs, essays: parsed.essays,
  text: parsed.text, figs: ['rId7'], ...extra,
});

describe('past papers in the app', () => {
  beforeEach(async () => {
    use();
    await (await db()).put('modules', mod);
  });
  it('keeps a paper unseen: no questions and no tags until you have sat it', async () => {
    await savePaper(rec({ iloMap: { Q1: ['GEN-01'] } }));
    expect(await papersFor('GEN')).toHaveLength(1);
    expect((await (await db()).getAll('items')).length).toBe(0);
    expect((await examinedTags('GEN')).size).toBe(0);
  });
  it("I've sat it: its multiple-choice questions join review (tagged), the outcomes get an 'examined' tag", async () => {
    await savePaper(rec({ iloMap: { Q1: ['GEN-01'], Q2: ['GEN-02'] } }));
    const n = await markSat((await papersFor('GEN'))[0], 'GEN');
    expect(n).toBe(3);
    const items = (await (await db()).getAll('items')).sort((a, b) => a.id.localeCompare(b.id));
    expect(items.map((i) => i.type)).toEqual(['mcq', 'multi', 'multi']);
    expect(items[0].paper?.label).toBe('GEN 2031 Q1');
    expect(items[1].paper?.figs).toEqual(['rId7']);
    expect(items[0].iloIds).toEqual(['GEN-01']);
    expect(items.every((i) => !i.sectionId)).toBe(true); // so they're in mixed review
    expect((await examinedTags('GEN')).get('GEN-02')).toEqual([2031]);
  });
  it('makes the same question ids on every device', () => {
    expect(paperItems(rec(), 'GEN').map((i) => i.id)).toEqual(paperItems(rec(), 'GEN').map((i) => i.id));
  });
  it('the style guide steers question writing, framed as style not content', async () => {
    await savePaper(rec({ guide: '- Select-all-that-apply with negative marking' }));
    const g = await styleGuide('GEN');
    expect(g).toContain('negative marking');
    expect(styleBlock(g)).toMatch(/never copy or reuse a past-paper question/);
    expect(styleBlock('')).toBe('');
  });
});

// ---- filling the context gap in lessons written before
const lecture: Lecture = { id: 'GEN-L1', moduleId: 'GEN', number: 1, title: 'Selection', fileIds: ['f'], iloIds: ['GEN-01'], updatedAt: T0 } as Lecture;
const ilo: Ilo = { id: 'GEN-01', moduleId: 'GEN', text: 'Explain directional selection', lecture: '', order: 1 };
const chunk: Chunk = {
  id: 'c1', moduleId: 'GEN', fileId: 'f', fileName: 'L1.pdf', locator: { kind: 'page', page: 1 }, hash: 'h',
  text: 'Under directional selection a favoured dominant allele rises quickly at first and then slowly as it approaches fixation.',
  ocr: false, iloIds: ['GEN-01'], mappedBy: 'ai', status: 'active', updatedAt: T0,
};
const section = (started: boolean): { s: LearnSection; it: Item } => {
  const it: Item = {
    id: 'old1', moduleId: 'GEN', iloIds: ['GEN-01'], type: 'cloze', level: 1, transfer: false, prompt: 'A ____ allele rises fast.', options: [], correctIndex: 0, distractorWhy: [],
    answer: 'dominant', acceptedAnswers: [], steps: [], explanation: '', rubric: [], elaborationPrompt: '', elaborationAnswer: '', beyondMaterials: '',
    source: { chunkId: 'c1', fileName: 'L1.pdf', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: 'h' }, cacheKey: 'k', model: 'm', createdAt: T0,
    status: 'active', card: newCard(), seenCount: started ? 1 : 0, lectureId: 'GEN-L1', sectionId: 'GEN-L1|GEN-01', kind: 'point', pointIndex: 0,
  };
  const s: LearnSection = {
    id: 'GEN-L1|GEN-01', moduleId: 'GEN', lectureId: 'GEN-L1', iloId: 'GEN-01', order: 0, title: 'Selection', intro: '',
    points: [{ text: 'A favoured dominant allele rises quickly at first, then slowly near fixation.', quote: 'a favoured dominant allele rises quickly at first', chunkId: 'c1', label: 'Dominant allele' }],
    visual: { kind: 'none', title: '', columns: [], items: [] }, chunkIds: ['c1'], itemIds: ['old1'], updatedAt: T0, v: 3,
  };
  return { s, it };
};
const answer = {
  questions: [{
    type: 'number', transfer: true, prompt: 'A new allele has p = 0.1 and s = 0.1. What is p next generation (3 d.p.)?', options: [], correct_index: 0, correct_indices: [],
    option_explanations: [], answer: '0.109', accepted_answers: [], steps: [], tolerance: 0.0005, explanation: "p' = p(1+s)/(1+sp(2-p)) …", rubric: [],
    data: { kind: 'none', title: '', hypothetical: false, x_label: '', y_label: '', columns: [], rows: [] },
    elaboration_prompt: '', elaboration_answer: '', source_quote: 'a favoured dominant allele rises quickly at first and then slowly', beyond_materials: '',
    point_index: 0, passage_id: 'p1', link_points: [],
  }],
};

describe('context questions for lessons written before they existed', () => {
  beforeEach(async () => {
    use();
    const d = await db();
    await d.put('modules', mod);
    await d.put('lectures', lecture);
    await d.put('ilos', ilo);
    await d.put('chunks', chunk);
    await d.put('files', { id: 'f', moduleId: 'GEN', name: 'L1.pdf', kind: 'pdf', size: 1, hash: 'h', uploadedAt: T0, hasIlos: false, status: 'active', version: 1, chunkCount: 1, ocrCount: 0 } as any);
  });
  afterEach(() => setBackend(undefined as any));
  const calls: JsonCall[] = [];
  const fakeAi = () => setBackend(async (c) => { calls.push(c); return answer; });

  it('only older sections need them', () => {
    expect(needsContext(section(false).s)).toBe(true);
    expect(needsContext({ ...section(false).s, context: T0 })).toBe(false);
  });
  it('an unstarted section gets them inside the lesson, after the step they use', async () => {
    fakeAi();
    const { s, it } = section(false);
    await (await db()).put('items', it);
    await (await db()).put('sections', s);
    expect(await addContext(s)).toBe(1);
    const after = (await (await db()).get('sections', s.id))!;
    expect(after.itemIds).toHaveLength(2);
    expect(after.context).toBeGreaterThan(0);
    const added = (await (await db()).get('items', after.itemIds[1]))!;
    expect(added.sectionId).toBe(s.id);
    expect(added.pointIndex).toBe(0);
    expect(added.type).toBe('number');
  });
  it('a started section gets them in mixed review instead', async () => {
    fakeAi();
    const { s, it } = section(true);
    await (await db()).put('items', it);
    await (await db()).put('sections', s);
    await addContext(s);
    const after = (await (await db()).get('sections', s.id))!;
    expect(after.itemIds).toEqual(['old1']);
    const added = (await (await db()).getAll('items')).find((i) => i.id !== 'old1')!;
    expect(added.sectionId).toBeUndefined();
    expect(added.lectureId).toBe('GEN-L1');
  });
});
