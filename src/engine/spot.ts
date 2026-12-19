import type { Item } from '../types';

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Whether a fill-the-gap is shown as "spot the mistake" this time round: it alternates. */
export const isSpotTurn = (i: Item): boolean => i.type === 'cloze' && !i.paper && (i.prompt.match(/____/g) ?? []).length === 1 && hash(`${i.id}${i.seenCount}`) % 2 === 0;

const validTerm = (s: string) => {
  const words = s.trim().split(/\s+/);
  return words.length >= 1 && words.length <= 2 && words.every((w) => /^[\p{L}-]+$/u.test(w) && [...w].filter((c) => /\p{L}/u.test(c)).length >= 4);
};
const suffix = (a: string, b: string) => {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n].toLowerCase() === b[b.length - 1 - n].toLowerCase()) n++;
  return n;
};
const words = (s: string) => s.trim().split(/\s+/);
const capParity = (s: string) => /\p{Lu}/u.test([...s].slice(1).join(''));

/** A wrong but believable term for the gap: another fill-the-gap's answer that fits the grammar, from the same lecture if possible. */
export function spotFiller(item: Item, pool: Item[]): string | null {
  const answer = item.answer.trim();
  if (item.type !== 'cloze' || !validTerm(answer)) return null;
  const accepted = item.acceptedAnswers ?? [];
  const forbidden = [answer, ...accepted].map((s) => s.toLowerCase());
  const stems = [answer, ...accepted].flatMap((s) => words(s).map((w) => w.slice(0, 5).toLowerCase()));
  const prompt = item.prompt.toLowerCase().replace('____', ' ');
  const before = item.prompt.slice(0, item.prompt.indexOf('____')).trimEnd().split(/\s+/).at(-1)?.toLowerCase();
  const article = before === 'a' || before === 'an' ? before : '';
  const ranked = pool.filter((c) => c.id !== item.id && c.status === 'active' && c.type === 'cloze' && c.moduleId === item.moduleId && validTerm(c.answer))
    .filter((c) => {
      const candidate = c.answer.trim(), aw = words(answer), cw = words(candidate), low = candidate.toLowerCase();
      return cw.length === aw.length && (candidate.endsWith('s') === answer.endsWith('s')) && capParity(candidate) === capParity(answer) && candidate.includes('-') === answer.includes('-')
        && !forbidden.includes(low) && !stems.some((s) => cw.some((w) => w.slice(0, 5).toLowerCase() === s))
        && !forbidden.some((f) => f.includes(low) || low.includes(f)) // "populations" for "subpopulations" could still be true
        && !prompt.includes(low) && suffix(answer.toLowerCase(), low) >= (c.lectureId === item.lectureId ? 2 : 3)
        && (!article || (article === 'an') === /^[aeiou]/i.test(candidate));
    }).map((c) => ({ c, score: Math.min(4, suffix(answer.toLowerCase(), c.answer.toLowerCase())) + (c.lectureId === item.lectureId ? 4 : 0), tie: hash(`${item.id}${c.answer}`) }))
    .sort((a, b) => b.score - a.score || a.tie - b.tie);
  if (!ranked.length) return null;
  const pick = ranked[0].c.answer.trim();
  // the first letter's case follows the answer's, so a stray capital doesn't give it away
  const first = /^\p{Lu}/u.test(answer) ? pick[0].toUpperCase() : capParity(pick) ? pick[0] : pick[0].toLowerCase();
  return first + pick.slice(1);
}
