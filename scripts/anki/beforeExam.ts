/** Every card gets a look in the last 5 days before its exam, even if Anki would have waited until afterwards. */
import { DECKS, localDay, type Api, type Ledger } from './core';
import { assertWritable, reviewsOf, scheduling } from './anki';

export const LAST_LOOK_DAYS = 5;
const ROLLOVER = 4 * 3600_000; // Anki's day starts at 4 am
const dayStart = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const daysBetween = (a: string, b: string) => Math.round((dayStart(b) - dayStart(a)) / 86_400_000);

/**
 * Cards due on or after exam day and not seen since the last 5 days began move into those days: weakest first, each to the
 * emptiest day. Only the date changes, never the memory. Once seen in those days, a card is left alone.
 */
export async function beforeExams(api: Api, ledger: Ledger, exams: Record<string, string>, now: number): Promise<number> {
  const today = localDay(now - ROLLOVER);
  const sent = ledger.entries.filter((e) => e.state === 'confirmed' && e.cardId);
  let moved = 0;
  for (const [moduleId, deck] of Object.entries(DECKS)) {
    if (!exams[moduleId]) continue;
    const exam = daysBetween(today, exams[moduleId]);
    if (exam < 1) continue; // exam day or later
    const query = (due: string) => api.invoke<number[]>('findCards', { query: `deck:"${deck}" note:ILO is:review -is:suspended ${due}` });
    const late = new Set(await query(`prop:due>=${exam}`));
    const mine = sent.filter((e) => late.has(e.cardId!));
    if (!mine.length) continue;
    const start = dayStart(exams[moduleId]) - LAST_LOOK_DAYS * 86_400_000 + ROLLOVER;
    const reviews = await reviewsOf(api, mine);
    const memory = await scheduling(api, mine.map((e) => e.cardId!));
    const weakest = mine
      .map((e) => ({ id: e.cardId!, seen: Math.max((e.seed?.lastReview ?? 0) * 1000, ...(reviews.get(e.id) ?? []).map((r) => r.id)), stability: memory.get(e.cardId!)?.fsrsMemory?.stabilityDays ?? 0 }))
      .filter((c) => c.seen < start)
      .sort((a, b) => a.stability / (now - a.seen) - b.stability / (now - b.seen));
    if (!weakest.length) continue;
    const days = [];
    for (let n = Math.max(0, exam - LAST_LOOK_DAYS); n < exam; n++) days.push({ n, load: (await query(`prop:due=${n}`)).length, cards: [] as number[] });
    for (const c of weakest) {
      const day = days.reduce((a, b) => (b.load < a.load ? b : a));
      day.cards.push(c.id);
      day.load++;
    }
    await assertWritable(api);
    for (const d of days) if (d.cards.length) await api.invoke('setDueDate', { cards: d.cards, days: String(d.n) });
    moved += weakest.length;
  }
  return moved;
}
