/** Writing a lecture's cards ahead with Claude Code: one call writes, a second independent call checks them against the lecture. */
import type { JsonCall } from '../../src/ai/client';
import { correctTextOf } from '../../src/engine/itemText';
import type { Lecture } from '../../src/types';
import { cardProblems, lectureNumber, setProblems, tidyCard, type Card, type Ctx } from './core';

export const CARD_WRITING_RULES = `Write tiny flashcards grounded only in the supplied lecture passages, in British English. The student reads the question and says the answer in under 2 seconds.

- One card tests ONE fact, step or link. Every marking point an examiner would want gets its own card; nothing examinable is left out.
- front: one short direct question, ideally 6 to 14 words, never over 20. It makes sense alone, months later, and has exactly one right answer. Name the experiment, enzyme, organism or process.
- answer: a few words or one short sentence, usually 3 to 12 words, never over 16. No lists of 3 or more; at most one "and".
- Short but complete: add the word or two that makes the answer exact (which strand, which base, how many, where, compared with what). Cut fluff, never useful information. Where the direction of a change is the whole answer, "It decreases" is perfect.
- Split wherever two things are being tested, but no further: no card for a trivial or obvious fact, none that repeats another card in other words, and none whose question already gives the answer away.
- Never ask two things at once. Never put the answer in the question. No yes/no, multiple choice, true/false, blanks, "which of the following" or "what is one feature of".
- A mechanism is one card per step ("What does X cause?" → "Y"). A comparison is one card per side. Evidence is one card for what was done, one for the result, one for what it showed.
- points is always []. why is "". more is one short sentence of extra context, or "": it is hidden until tapped.
- Bold (<b></b>) one key term only if the answer is a sentence. Cite a real source quote and only supplied IDs. Give a diagram only to the one card it explains best.

Good: "Which repeat sits at the lacI indel hotspot?" → "CTGG, three times in tandem". "What does a loop on the new strand cause in replication slippage?" → "An insertion on the daughter strand". "How does indel frequency change as the slipped mispair gets larger?" → "It decreases". "Which bond does DNA ligase form?" → "A phosphodiester bond".
Bad: "What is the evidence that slippage causes indels in lacI?" (three facts: make three cards). "How do kinase and phosphatase differ?" (one card each). "What does a loop on the new strand cause?" → "An insertion" (too bare: name slippage, and say which strand).

Never drop a qualifier that makes a fact true: say Type II restriction enzymes USUALLY recognise palindromes, LTR retrotransposons have long terminal repeats (not all Class I elements), ddNTPs lack the 3′ hydroxyl.

Facts often got wrong, for lectures that cover them: a slippage loop on the new strand means insertion, on the template deletion. 8-oxo-dG pairs with A and gives a G:C to T:A transversion. Write enzyme names exactly as the passage gives them (synthetase and synthase are different). 0.1 ng of human DNA is not enough for 10,000 copies.`;

const strings = { type: 'array', items: { type: 'string' } };
const CARD = {
  type: 'object', additionalProperties: false,
  required: ['id', 'lectureIds', 'iloIds', 'front', 'answer', 'points', 'why', 'more', 'diagramItemId', 'source', 'questionIds', 'seedQuestionIds', 'oldCardIds', 'kind'],
  properties: {
    id: { type: 'string' }, lectureIds: strings, iloIds: strings, front: { type: 'string' }, answer: { type: 'string' }, points: strings,
    why: { type: 'string' }, more: { type: 'string' }, diagramItemId: { type: 'string' },
    source: { type: 'object', additionalProperties: false, required: ['file', 'locator', 'quote'], properties: { file: { type: 'string' }, locator: { type: 'string' }, quote: { type: 'string' } } },
    questionIds: strings, seedQuestionIds: strings, oldCardIds: strings,
    kind: { type: 'string', enum: ['mechanism', 'apply', 'fact', 'evidence', 'link'] },
  },
};
const CARDS = { type: 'object', additionalProperties: false, required: ['cards'], properties: { cards: { type: 'array', items: CARD } } };
const CHECKS = {
  type: 'object', additionalProperties: false, required: ['results'], properties: {
    results: {
      type: 'array', items: {
        type: 'object', additionalProperties: false, required: ['id', 'verdict', 'reason', 'front', 'answer', 'points', 'why', 'more'],
        properties: { id: { type: 'string' }, verdict: { type: 'string', enum: ['accept', 'corrected', 'reject'] }, reason: { type: 'string' }, front: { type: 'string' }, answer: { type: 'string' }, points: strings, why: { type: 'string' }, more: { type: 'string' } },
      },
    },
  },
};
const CHECK_SYSTEM = `You are an independent examiner checking revision flashcards against the lecture they came from. Trust only the supplied lecture passages. For each card check: every statement is true and supported by the passages; the answer answers the WHOLE question; it asks one thing only; the answer is exact, with no useful detail missing and no fluff; directions, strands and base changes are the right way round; nothing is overgeneralised (a rule for one type stated as if for all); the question makes sense alone and has one right answer. verdict "accept" if all hold; "corrected" if the passages let you fix it (return the full corrected text); "reject" if they do not. Always return front, answer, points, why and more as they should appear on the card. Answers are at most 16 words and points is always []. Give one short reason.`;

/** Sonnet: these cards are what gets learned, so the better of the app's two models writes and checks them. */
const ask = (ctx: Ctx, purpose: string, system: string, user: unknown, schema: Record<string, unknown>) =>
  ctx.callClaude({ purpose, tier: 'MARK', system, user: JSON.stringify(user), schema, maxTokens: 32_000, expectedOutputTokens: 9_000, effort: 'high' } as JsonCall);

/** Every active passage of the lecture's own files. */
export const passagesOf = (ctx: Ctx, lecture: Lecture) => ctx.snapshot.stores.chunks
  .filter((c) => c.status === 'active' && lecture.fileIds.includes(c.fileId))
  .map((c) => ({ file: c.fileName, locator: Object.values(c.locator).join(' '), text: c.text }));

/** Send cards to the checker; a card it corrects keeps its id, sources and links. */
export async function checkCards(ctx: Ctx, cards: Card[], passages: { text: string }[]): Promise<{ good: Card[]; bad: { card: Card; reason: string }[] }> {
  if (!cards.length) return { good: [], bad: [] };
  const r = await ask(ctx, 'anki card check', CHECK_SYSTEM, { passages, cards }, CHECKS) as { results?: { id: string; verdict: string; reason: string; front: string; answer: string; points: string[]; why: string; more: string }[] };
  if (!Array.isArray(r?.results)) throw new Error('The card checker gave an unreadable reply.');
  const by = new Map(r.results.map((x) => [x.id, x]));
  const good: Card[] = [], bad: { card: Card; reason: string }[] = [];
  for (const card of cards) {
    const v = by.get(card.id);
    if (v?.verdict === 'accept') good.push(card);
    else if (v?.verdict === 'corrected') good.push(tidyCard({ ...card, front: v.front, answer: v.answer, points: v.points, why: v.why, more: v.more }));
    else bad.push({ card, reason: v?.reason ?? 'not checked' });
  }
  return { good, bad };
}

/** The student's own old cards for this lecture (now suspended): good wording is worth keeping. */
async function oldCards(ctx: Ctx, lecture: Lecture) {
  if (lecture.moduleId !== 'LIFE50016') return []; // the old Genetics cards were only lectures 1 and 2, in the starting set
  try {
    const ids = await ctx.api.invoke<number[]>('findCards', { query: `deck:"Year 2::AMB::Lecture ${String(lecture.number).padStart(2, '0')}*"` });
    const rows = ids.length ? await ctx.api.invoke<{ cardId: number; fields: Record<string, { value: string }> }[]>('cardsInfo', { cards: ids }) : [];
    return rows.map((r) => ({ id: String(r.cardId), front: r.fields.Front?.value ?? '', back: r.fields.Back?.value ?? '' }));
  } catch { return []; } // Anki closed: they are a help, not a need
}

/** Write and check one lecture's 30 to 60 cards (plus up to 2 links). Throws, saving nothing, when the set isn't good enough. */
export async function writeCards(ctx: Ctx, lecture: Lecture): Promise<Card[]> {
  const S = ctx.snapshot.stores;
  const passages = passagesOf(ctx, lecture);
  const outcomes = S.ilos.filter((i) => lecture.iloIds.includes(i.id)).map(({ id, text }) => ({ id, text }));
  if (!outcomes.length || !passages.length) throw new Error(`Lecture ${lecture.id} has no outcomes or no text to write cards from.`);
  const asked = new Set(S.attempts.map((a) => a.itemId));
  const module = S.modules.find((m) => m.id === lecture.moduleId)!;
  const mine = S.items.filter((i) => i.moduleId === lecture.moduleId && (i.status === 'active' || i.status === 'exam') && i.iloIds.some((o) => lecture.iloIds.includes(o)));
  const others = S.lectures.filter((l) => l.id !== lecture.id && ctx.ledger.finishedAt[l.id] !== undefined);
  const shorts = new Set(others.map((l) => S.modules.find((m) => m.id === l.moduleId)?.short));
  const questions = mine.map((i) => ({
    id: i.id, type: i.type, question: i.prompt, answer: (i.options?.length ? correctTextOf(i) : i.answer) || i.steps, markScheme: i.rubric?.map((r) => r.point), explanation: i.explanation, iloIds: i.iloIds,
    asked: asked.has(i.id), ...(i.evidence ? { evidence: true } : {}), ...(i.diagram?.svg ? { diagram: i.diagram.ask } : {}),
  }));
  const input = {
    lectureId: lecture.id, title: lecture.title, outcomes,
    lessonPoints: S.sections.filter((s) => s.lectureId === lecture.id).flatMap((s) => s.points.filter((p) => !p.repeatOf).map((p) => p.text)),
    passages, questions, oldCards: await oldCards(ctx, lecture),
    finishedLectures: others.map((l) => ({ id: l.id, title: l.title, cards: ctx.ledger.entries.filter((e) => e.card.lectureIds.includes(l.id)).map((e) => e.card.front) })),
    linkQuestions: S.items.filter((i) => i.status === 'active' && i.crossLink?.includes(module.short) && i.crossLink.some((x) => x !== module.short && shorts.has(x))).slice(0, 10).map((i) => ({ id: i.id, question: i.prompt, answer: i.answer })),
    pastFaults: ctx.ledger.reasons.slice(-20),
  };
  const system = `${CARD_WRITING_RULES}

Write 30 to 60 distinct cards that together cover every outcome of this lecture and every lesson point. Use the written and evidence questions even if never asked. Avoid the pastFaults.
Ids are "ilo-${lecture.id}-" plus a short slug. lectureIds is ["${lecture.id}"]. seedQuestionIds lists only questions that test the card's main answer. diagramItemId is the id of a question with a diagram that explains this card, or "". source.quote is copied word for word from a passage.
Only if finishedLectures is not empty, you may add up to 2 more cards of kind "link" that join an idea from this lecture to one from a finished lecture; their lectureIds list both lectures. Return no card you are unsure of.`;
  const valid = new Set([...mine.map((i) => i.id), ...input.linkQuestions.map((i) => i.id), ...S.ilos.map((i) => i.id)]);
  const diagrams = new Set(mine.filter((i) => i.diagram?.svg).map((i) => i.id));
  const known = new Set([lecture.id, ...others.map((l) => l.id)]);
  const texts = passages.map((p) => p.text);
  const read = (r: unknown): Card[] => {
    const cards = (r as { cards?: Card[] })?.cards;
    if (!Array.isArray(cards)) throw new Error('The card writer gave an unreadable reply.');
    return cards.map((c) => tidyCard({ ...c, moduleId: lecture.moduleId, diagramItemId: diagrams.has(c.diagramItemId ?? '') ? c.diagramItemId : undefined }));
  };
  const problems = (c: Card) => [...cardProblems(c, lecture.id, valid, texts), ...(c.lectureIds?.every((id) => known.has(id)) ? [] : ['links to an unfinished lecture'])];
  /** Rules in code first (cheap), then the checker, then the rules again on what it corrected. */
  const sift = async (cards: Card[]) => {
    const bad: { card: Card; reason: string }[] = [];
    const pass = (list: Card[]) => list.filter((card) => { const p = problems(card); if (p.length) bad.push({ card, reason: p.join('; ') }); return !p.length; });
    const checked = await checkCards(ctx, pass(cards), passages);
    return { good: pass(checked.good), bad: [...bad, ...checked.bad] };
  };

  const taken = new Set(ctx.ledger.entries.map((e) => e.id));
  const first = await sift(read(await ask(ctx, 'anki cards', system, input, CARDS)));
  let good = first.good;
  const gaps = () => setProblems(good, lecture.iloIds.filter((id) => outcomes.some((o) => o.id === id)));
  if (first.bad.length || gaps().length) {
    const again = read(await ask(ctx, 'anki cards retry', `${system}

This is a second try. Return ONLY replacements for the failed cards and cards for what is missing, with new ids. Do not repeat the kept cards.`,
      { ...input, kept: good.map((c) => ({ id: c.id, front: c.front })), failed: first.bad, missing: gaps() }, CARDS));
    const second = await sift(again.filter((c) => !good.some((g) => g.id === c.id)));
    for (const b of second.bad) ctx.log(`${b.card.id} dropped: ${b.reason}`);
    good = [...good, ...second.good];
  }
  const fronts = new Set<string>();
  good = good.filter((c) => !taken.has(c.id) && !fronts.has(c.front.toLowerCase()) && !!fronts.add(c.front.toLowerCase()));
  // over the limit: keep links, drop the last cards whose outcomes are covered by others
  for (let i = good.length - 1; i >= 0 && good.filter((c) => c.kind !== 'link').length > 60; i--) {
    if (good[i].kind !== 'link' && good[i].iloIds.every((o) => good.some((c, j) => j !== i && c.iloIds.includes(o)))) good.splice(i, 1);
  }
  const links = good.filter((c) => c.kind === 'link').slice(2);
  good = good.filter((c) => !links.includes(c));
  // a short lecture may support fewer than 30 sound cards; under 20, or a missing outcome, is a failure
  const left = setProblems(good, outcomes.map((o) => o.id), 20);
  if (left.length) throw new Error(`Cards for lecture ${lectureNumber(lecture.id)} (${lecture.title}) weren't good enough: ${left.join('; ')}.`);
  return good;
}
