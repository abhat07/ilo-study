/**
 * Morning briefing (top of the home screen): what today holds and your 3 weakest outcomes, each with a
 * one-line reminder.
 *  - The app builds a plain version itself, free, from your data (today's target and each weak outcome's
 *    lesson intro).
 *  - The write-ahead computer, on its first run of the day, writes better reminders with Claude Code (your
 *    subscription) and syncs them as kv `brief:<YYYY-MM-DD>`. The plan above them is always live.
 */
import { byModule, db, kvGet, notifyChange } from '../db';
import { daysToExam } from '../plan/deadline';
import { examDate } from '../plan/store';
import { callJSON, type JsonCall } from '../ai/client';
import { estimateMastery } from '../engine/mastery';
import { fmtLectures, loadTarget } from '../plan/target';
import { sortedModules } from '../reef/state';

export const BRIEF_PREFIX = 'brief:';
export interface Weak { iloId: string; text: string; reminder: string; label: string }
export interface Briefing { day: string; headline: string; today: string[]; weak: Weak[]; byComputer: boolean }
export interface BriefRec { upd: number; tips: { ilo_id: string; reminder: string }[]; /** the day's plan it was written from */ today?: string[] }

export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const dueText = (n: number) => `${n} due review${n === 1 ? '' : 's'}`;

/** The free briefing, from your data only. Its counts are what's left now, the same as the review buttons. */
export async function plainBriefing(now = Date.now()): Promise<Briefing> {
  const target = await loadTarget(now);
  const due = (target?.modules ?? []).reduce((n, m) => n + m.toDo, 0);
  const today = (target?.modules ?? []).filter((m) => m.goal > 0 || m.next || m.reviewGoal > 0).map((m) =>
    `${m.short}: ${m.hit ? 'target done ✓' : `${m.toDo ? `${dueText(m.toDo)} first, then ` : ''}${m.next ? m.next.label : 'review'}`}${m.goal && !m.hit ? ` (${fmtLectures(m.doneToday)}/${fmtLectures(m.goal)} lecture${m.goal === 1 ? '' : 's'} today)` : ''}`);
  // weakest outcomes you've been taught (have a lesson and some answers), weakest first
  const weak: (Weak & { v: number })[] = [];
  for (const m of await sortedModules()) {
    if (daysToExam(await examDate(m.id), now) <= 0) continue; // nothing more to prepare for
    const [ilos, items, attempts, sections] = await Promise.all([byModule('ilos', m.id), byModule('items', m.id), byModule('attempts', m.id), byModule('sections', m.id)]);
    const im = new Map(items.map((i) => [i.id, i]));
    for (const ilo of ilos) {
      const sec = sections.find((s) => s.iloId === ilo.id && s.points.length);
      const est = estimateMastery(attempts.filter((a) => a.iloIds.includes(ilo.id)), im, now);
      if (!sec || est.label === 'No evidence' || est.label === 'Secure') continue;
      // the step of its lesson you've missed most (else the first): the one fact to remember
      const mine = attempts.filter((a) => a.score < 0.7 && sec.itemIds.includes(a.itemId));
      const misses = sec.points.map((_, k) => mine.filter((a) => im.get(a.itemId)?.pointIndex === k).length);
      const step = sec.points[misses.indexOf(Math.max(...misses))] ?? sec.points[0];
      weak.push({ iloId: ilo.id, text: ilo.text, label: est.label, v: est.value, reminder: step.text.slice(0, 180) });
    }
  }
  weak.sort((a, b) => a.v - b.v);
  const top = weak.slice(0, 3).map(({ v, ...w }) => (void v, w));
  return {
    day: dayKey(now),
    headline: target ? (target.hit ? 'Today’s target is already done. Anything more is a bonus.' : `Today: ${due ? `${dueText(due)} first, then ` : ''}${fmtLectures(target.goal)} lecture${target.goal === 1 ? '' : 's'} to hit your target.`) : 'No exam ahead: add a module to get a daily plan.',
    today,
    weak: top,
    byComputer: false,
  };
}

/** Today's briefing, with the computer's reminders when it has written them. */
export async function todaysBriefing(now = Date.now()): Promise<Briefing> {
  const plain = await plainBriefing(now);
  const rec = await kvGet<BriefRec | undefined>(BRIEF_PREFIX + plain.day, undefined);
  if (!rec) return plain;
  const tips = new Map(rec.tips.map((t) => [t.ilo_id, t.reminder]));
  return { ...plain, weak: plain.weak.map((w) => ({ ...w, reminder: tips.get(w.iloId) || w.reminder })), byComputer: true };
}

const BRIEF_SCHEMA = {
  type: 'object',
  properties: {
    tips: { type: 'array', items: { type: 'object', properties: { ilo_id: { type: 'string' }, reminder: { type: 'string' } }, required: ['ilo_id', 'reminder'], additionalProperties: false } },
  },
  required: ['tips'],
  additionalProperties: false,
};

export function briefCall(b: Briefing): JsonCall {
  return {
    purpose: 'briefing',
    tier: 'BULK',
    system: `You write the reminders in a 60-second morning study briefing for a second-year Biological Sciences undergraduate. Warm, concrete, never cheesy, UK English.
- tips: for each WEAK outcome, one reminder sentence (at most 30 words) that states the key idea they keep missing, correctly and specifically, using its lesson summary. ilo_id = that outcome's id.`,
    user: `WEAK OUTCOMES (id: outcome | lesson summary):\n${b.weak.map((w) => `- ${w.iloId}: ${w.text} | ${w.reminder}`).join('\n') || '(none yet)'}`,
    schema: BRIEF_SCHEMA,
    maxTokens: 8000,
    expectedOutputTokens: 300,
    effort: 'low',
  };
}

/** The computer's first run of the day writes the briefing (once per day). True if it wrote one. */
export async function writeBriefing(now = Date.now()): Promise<boolean> {
  const day = dayKey(now);
  const old = await kvGet<BriefRec | undefined>(BRIEF_PREFIX + day, undefined);
  const plain = await plainBriefing(now);
  if (!plain.today.length && !plain.weak.length) return false;
  // one per day, rewritten once if it was written before the day's target existed
  if (old && (old.today?.length || !plain.today.length)) return false;
  const out = await callJSON<{ tips: { ilo_id: string; reminder: string }[] }>(briefCall(plain));
  await (await db()).put('kv', { upd: Date.now(), tips: out.tips ?? [], today: plain.today } satisfies BriefRec, BRIEF_PREFIX + day);
  notifyChange();
  return true;
}
