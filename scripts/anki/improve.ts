/**
 * Once a day: fix the cards that aren't working. Evidence is the student's red flag, two failures on different days,
 * hitting the 60-second limit on two later days, or missing the same outcome twice in ILO while its cards pass in Anki.
 * An orange flag puts the last change back.
 */
import type { JsonCall } from '../../src/ai/client';
import type { Card, Ctx, Entry, Fields } from './core';
import { cardProblems, fieldsOf, localDay, tidyCard } from './core';
import { assertWritable, notesById, reviewsOf, type Review } from './anki';
import { CARD_WRITING_RULES, checkCards, passagesOf } from './writer';
import { examsFrom } from '../../src/plan/store';

const DAY = 86_400_000;
export const PER_DAY = 5;
const SHOWN = ['Front', 'Answer', 'Points', 'Why', 'More'];
const plain = (s = '') => s.replace(/<br\s*\/?>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
export const editedByStudent = (live: Fields, sent: Fields) => SHOWN.some((f) => plain(live[f]) !== plain(sent[f]));

/** Why a card needs work, from its real answers (null = it doesn't). */
export function trouble(reviews: Review[]): string | null {
  const days = (rows: Review[]) => new Set(rows.map((r) => localDay(r.id)));
  if (days(reviews.filter((r) => r.ease === 1)).size >= 2) return 'forgotten on two different days';
  const first = reviews.length ? localDay(Math.min(...reviews.map((r) => r.id))) : '';
  const slow = days(reviews.filter((r) => r.time >= 60_000));
  slow.delete(first);
  return slow.size >= 2 ? 'took over a minute on two later days' : null;
}
/** No wording changes in the last 48 hours before that module's exam. */
export const frozen = (exam: string | undefined, now: number) => {
  if (!exam) return false;
  const [y, m, d] = exam.split('-').map(Number);
  const start = new Date(y, m - 1, d).getTime();
  return now >= start - 2 * DAY && now < start + DAY;
};

const strings = { type: 'array', items: { type: 'string' } };
const REVISED = {
  type: 'object', additionalProperties: false, required: ['factual', 'sameQuestion', 'reason', 'front', 'answer', 'points', 'why', 'more'],
  properties: { factual: { type: 'boolean' }, sameQuestion: { type: 'boolean' }, reason: { type: 'string' }, front: { type: 'string' }, answer: { type: 'string' }, points: strings, why: { type: 'string' }, more: { type: 'string' } },
};
type Revised = { factual: boolean; sameQuestion: boolean; reason: string; front: string; answer: string; points: string[]; why: string; more: string };

export async function improve(ctx: Ctx): Promise<{ changed: number; notes: string[] }> {
  const { api, ledger, now } = ctx;
  const S = ctx.snapshot.stores;
  const today = localDay(now);
  const notes: string[] = [];
  let changed = 0;
  const spent = () => ledger.improvementDays[today] ?? 0;
  const count = () => { ledger.improvementDays[today] = spent() + 1; changed++; };
  await assertWritable(api);
  const inAnki = await notesById(api);
  const live = ledger.entries.filter((e) => e.state === 'confirmed' && e.cardId && e.fields && inAnki.has(e.id));
  const info = live.length ? await api.invoke<{ cardId: number; flags: number }[]>('cardsInfo', { cards: live.map((e) => e.cardId), fields: ['cardId', 'flags'] }) : [];
  const flag = new Map(info.map((c) => [c.cardId, c.flags & 7]));
  const reviews = await reviewsOf(api, live);
  const clear = (e: Entry) => api.rpc('cards.setFlags', { ids: [String(e.cardId)], flag: 0 });
  const fieldsNow = (e: Entry): Fields => Object.fromEntries(Object.entries(inAnki.get(e.id)!.fields).map(([k, v]) => [k, v.value]));
  const exams = examsFrom(S.kv);

  // orange: put the last change back (not a rewrite, so it isn't limited)
  for (const e of live.filter((x) => flag.get(x.cardId!) === 2)) {
    await assertWritable(api);
    const last = e.history?.at(-1);
    const old = e.replaces ? ledger.entries.find((x) => x.id === e.replaces) : undefined;
    if (last) {
      await api.invoke('updateNoteFields', { note: { id: e.noteId, fields: last.fields } });
      Object.assign(e, { card: last.card, fields: last.fields, history: e.history!.slice(0, -1) });
    } else if (old?.cardId) {
      await api.invoke('unsuspend', { cards: [old.cardId] });
      await api.invoke('suspend', { cards: [e.cardId] });
      old.state = 'confirmed';
      e.state = 'replaced';
    } else { notes.push(`${e.id}: orange flag, but nothing to undo.`); await clear(e); continue; }
    await clear(e);
    changed++;
    notes.push(`${e.id}: change undone.`);
    ctx.save();
  }

  const failing = (e: Entry) => (reviews.get(e.id) ?? []).at(-1)?.ease === 1 || !!trouble(reviews.get(e.id) ?? []);
  const reported = new Set<string>();
  for (const e of live) {
    if (spent() >= PER_DAY) break;
    if (e.state !== 'confirmed') continue;
    const red = flag.get(e.cardId!) === 1;
    const why = red ? 'flagged red by the student' : trouble(reviews.get(e.id) ?? []);
    if (!why || e.improvedAt) continue;
    if (editedByStudent(fieldsNow(e), e.fields!)) { e.edited = true; continue; } // theirs now: leave it
    const same = live.filter((x) => x.card.iloIds.some((o) => e.card.iloIds.includes(o)) && failing(x));
    if (!red && same.length >= Math.max(3, live.filter((x) => x.card.iloIds.some((o) => e.card.iloIds.includes(o))).length / 3)) {
      const o = e.card.iloIds[0];
      if (!reported.has(o)) { reported.add(o); notes.push(`${o}: ${same.length} cards are failing. That is a gap in the lesson, not the cards: read it again in ILO.`); }
      continue;
    }
    const late = frozen(exams[e.card.moduleId], now);
    if (late && !red) continue; // so close to the exam only a wrong fact is worth changing
    const lecture = S.lectures.find((l) => e.card.lectureIds.includes(l.id));
    if (!lecture) continue;
    const passages = passagesOf(ctx, lecture);
    const r = await ctx.callClaude({
      purpose: 'anki card fix', tier: 'MARK', schema: REVISED, maxTokens: 8_000, expectedOutputTokens: 900, effort: 'high',
      system: `${CARD_WRITING_RULES}\n\nRevise ONE card that is not working, using only the lecture passages. Change as little as fixes the problem. sameQuestion is true when the new front still asks for the same answer. factual is true only if the old card stated something wrong. Give the fault in one short general sentence as reason, so later cards avoid it.`,
      user: JSON.stringify({ problem: why, card: e.card, passages }),
    } as JsonCall) as Revised;
    if (!r?.front || !Array.isArray(r.points)) throw new Error('The card writer gave an unreadable reply.');
    if (late && !r.factual) continue;
    const draft = tidyCard({ ...e.card, front: r.front, answer: r.answer, points: r.points, why: r.why, more: r.more });
    const next = (await checkCards(ctx, [draft], passages)).good[0];
    const valid = new Set([...e.card.iloIds, ...e.card.questionIds, ...e.card.seedQuestionIds]);
    if (!next || cardProblems(next, lecture.id, valid).length) { notes.push(`${e.id}: the new version failed its check, so the card was left alone.`); e.improvedAt = now; ctx.save(); continue; }
    await assertWritable(api);
    if (r.sameQuestion) {
      const fields = fieldsOf(next, !!e.fields!.Image);
      await api.invoke('updateNoteFields', { note: { id: e.noteId, fields } });
      e.history = [...(e.history ?? []), { at: now, card: e.card, fields: e.fields!, why }];
      Object.assign(e, { card: next, fields });
    } else {
      // a different question is a new memory: it starts as a new card and the old one is kept, suspended
      const id = `${e.id}-v${(e.history?.length ?? 0) + 2}`;
      await api.invoke('suspend', { cards: [e.cardId] });
      e.state = 'replaced';
      ledger.entries.push({ id, state: 'written', at: now, force: true, replaces: e.id, improvedAt: now, card: { ...next, id, seedQuestionIds: [] } });
    }
    e.improvedAt = now;
    ledger.reasons.push(r.reason);
    if (red) await clear(e);
    count();
    notes.push(`${e.id}: rewritten (${why}).`);
    ctx.save();
  }

  // missed twice in ILO while its cards pass in Anki: knowing it isn't the same as using it, so add one card that uses it
  const types = new Map(S.items.map((i) => [i.id, i]));
  for (const o of new Set(live.flatMap((e) => e.card.iloIds))) {
    if (spent() >= PER_DAY) break;
    if (ledger.extraFor.includes(o)) continue;
    const mine = live.filter((e) => e.card.iloIds.includes(o) && e.card.kind !== 'link');
    if (!mine.length || frozen(exams[mine[0].card.moduleId], now)) continue;
    const since = Math.min(...mine.map((e) => e.sentAt ?? now));
    const missed = S.attempts.filter((a) => a.at > since && !a.retry && a.score < 0.5 && a.iloIds.includes(o));
    const answered = mine.filter((e) => (reviews.get(e.id) ?? []).length);
    if (new Set(missed.map((a) => a.itemId)).size < 2 || !answered.length || answered.some(failing)) continue;
    const lecture = S.lectures.find((l) => mine[0].card.lectureIds.includes(l.id));
    if (!lecture) continue;
    const passages = passagesOf(ctx, lecture);
    const base = mine[0].card;
    const r = await ctx.callClaude({
      purpose: 'anki extra card', tier: 'MARK', schema: REVISED, maxTokens: 8_000, expectedOutputTokens: 900, effort: 'high',
      system: `${CARD_WRITING_RULES}\n\nThe student recalls these cards but misses questions that use the idea. Write ONE application card for the gap the missed questions show, not repeating the existing cards. Use only the lecture passages. Set sameQuestion and factual to false; reason is the gap in one short sentence.`,
      user: JSON.stringify({ outcome: S.ilos.find((i) => i.id === o)?.text, existing: mine.map((e) => e.card), missed: missed.map((a) => ({ question: types.get(a.itemId)?.prompt, answer: types.get(a.itemId)?.answer })), passages }),
    } as JsonCall) as Revised;
    if (!r?.front || !Array.isArray(r.points)) throw new Error('The card writer gave an unreadable reply.');
    const card: Card = tidyCard({ ...base, id: `ilo-${lecture.id}-extra-${o.replace(/[^A-Za-z0-9_-]/g, '')}`, iloIds: [o], kind: 'apply', diagramItemId: undefined, seedQuestionIds: [], questionIds: [...new Set(missed.map((a) => a.itemId))], oldCardIds: [], front: r.front, answer: r.answer, points: r.points, why: r.why, more: r.more });
    const next = (await checkCards(ctx, [card], passages)).good[0];
    ledger.extraFor.push(o);
    if (next && !cardProblems(next, lecture.id, new Set([o, ...card.questionIds])).length) {
      ledger.entries.push({ id: next.id, state: 'written', at: now, force: true, card: next });
      count();
      notes.push(`${o}: missed twice in ILO, so one application card was added.`);
    }
    ctx.save();
  }
  return { changed, notes };
}
