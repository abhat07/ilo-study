/**
 * ILOs you mix up, found in your wrong answers (free, on-device):
 *  - a written or fill-the-gap answer that is the right answer to a question on ANOTHER ILO
 *  - a wrong multiple-choice pick whose words match another ILO much better than the one asked about
 * Two such slips between the same pair make it a "confusable" pair. Mixed review then asks them back to back
 * (contrasting similar ideas helps tell them apart).
 */
import { correctTextOf } from './itemText';
import { normalise } from '../ingest/text';
import { tokens } from '../ingest/lexical';
import type { Attempt, Item } from '../types';

const overlap = (a: Set<string>, b: Set<string>) => {
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return a.size ? n / a.size : 0;
};

export function confusablePairs(attempts: Attempt[], items: Item[], minSlips = 2): Map<string, Set<string>> {
  const byId = new Map(items.map((i) => [i.id, i]));
  // each ILO's vocabulary: its questions' prompts and answers
  const vocab = new Map<string, Set<string>>();
  const answerOf = new Map<string, Set<string>>(); // normalised short answer -> ILOs it belongs to
  for (const it of items) {
    if (it.status === 'retired') continue;
    const words = tokens(`${it.prompt} ${it.answer} ${it.type === 'mcq' || it.type === 'multi' ? correctTextOf(it) : ''}`);
    for (const ilo of it.iloIds) {
      if (!vocab.has(ilo)) vocab.set(ilo, new Set());
      for (const w of words) vocab.get(ilo)!.add(w);
      if (it.type === 'cloze' || (it.type === 'short' && it.answer.split(/\s+/).length <= 4)) {
        const k = normalise(it.answer);
        if (k) answerOf.set(k, new Set([...(answerOf.get(k) ?? []), ilo]));
      }
    }
  }
  const slips = new Map<string, number>();
  const add = (a: string, b: string) => { const k = [a, b].sort().join('|'); slips.set(k, (slips.get(k) ?? 0) + 1); };
  for (const at of attempts) {
    const it = byId.get(at.itemId);
    if (!it || at.score >= 0.7 || !at.response || at.disputed || at.elaboration) continue;
    const mine = new Set(it.iloIds);
    if (it.type === 'cloze' || it.type === 'short') {
      for (const other of answerOf.get(normalise(at.response)) ?? []) if (!mine.has(other)) add(it.iloIds[0], other);
    } else if (it.type === 'mcq') {
      const picked = new Set(tokens(at.response));
      if (picked.size < 2) continue;
      const own = Math.max(...it.iloIds.map((i) => overlap(picked, vocab.get(i) ?? new Set())));
      let best = '', bestScore = 0;
      for (const [ilo, v] of vocab) if (!mine.has(ilo)) { const s = overlap(picked, v); if (s > bestScore) { best = ilo; bestScore = s; } }
      if (best && bestScore >= 0.5 && bestScore > own + 0.25) add(it.iloIds[0], best);
    }
  }
  const out = new Map<string, Set<string>>();
  for (const [k, n] of slips) {
    if (n < minSlips) continue;
    const [a, b] = k.split('|');
    out.set(a, new Set([...(out.get(a) ?? []), b]));
    out.set(b, new Set([...(out.get(b) ?? []), a]));
  }
  return out;
}
