/** "Lecture Wrapped": a few facts about how a finished lecture went, worked out from your answers. */
import { correctTextOf } from '../engine/itemText';
import { CONF_PROB } from '../engine/mastery';
import type { Attempt, Item, LearnSection } from '../types';

export interface Wrapped {
  sections: number;
  questions: number;
  answers: number;
  minutes: number;
  firstTry: number; // share of questions right the first time
  hardest?: { section: string; label: string; text: string; misses: number };
  beaten?: { prompt: string; was: string; answer: string };
  sure: number; // mean confidence, 0..1
  right: number; // share of answers right
}

export function lectureWrapped(sections: LearnSection[], items: Map<string, Item>, attempts: Attempt[]): Wrapped {
  const ids = new Set(sections.flatMap((s) => s.itemIds).filter((id) => items.has(id) && items.get(id)!.status !== 'retired'));
  const mine = attempts.filter((a) => ids.has(a.itemId) && !a.elaboration && !a.disputed).sort((a, b) => a.at - b.at);
  const byItem = new Map<string, Attempt[]>();
  for (const a of mine) byItem.set(a.itemId, [...(byItem.get(a.itemId) ?? []), a]);
  const ok = (a: Attempt) => a.score >= 0.7;

  // the step whose questions you missed most often
  let hardest: Wrapped['hardest'];
  for (const s of sections) {
    s.points.forEach((p, k) => {
      const misses = s.itemIds.filter((id) => items.get(id)?.pointIndex === k).reduce((n, id) => n + (byItem.get(id) ?? []).filter((a) => !ok(a)).length, 0);
      if (misses && (!hardest || misses > hardest.misses)) hardest = { section: s.title, label: p.label || `Step ${k + 1}`, text: p.text, misses };
    });
  }

  // a question you first got wrong and later got right (the most recent one)
  let beaten: Wrapped['beaten'];
  let beatenAt = 0;
  for (const [id, list] of byItem) {
    const it = items.get(id);
    const last = list[list.length - 1];
    if (!it || it.type === 'order' || list.length < 2 || ok(list[0]) || !ok(last) || !list[0].response || last.at < beatenAt) continue;
    beaten = { prompt: it.prompt, was: list[0].response, answer: correctTextOf(it) };
    beatenAt = last.at;
  }

  const first = [...byItem.values()].map((l) => l[0]);
  return {
    sections: sections.length,
    questions: ids.size,
    answers: mine.length,
    minutes: Math.round(mine.reduce((n, a) => n + Math.min(a.durationMs, 5 * 60_000), 0) / 60_000),
    firstTry: first.length ? first.filter(ok).length / first.length : 0,
    hardest,
    beaten,
    sure: mine.length ? mine.reduce((n, a) => n + CONF_PROB[a.confidence], 0) / mine.length : 0,
    right: mine.length ? mine.filter(ok).length / mine.length : 0,
  };
}
