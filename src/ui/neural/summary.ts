import type { CardInfo } from '../HomeParts';
import type { Target } from '../../plan/target';

export function homeSummary(cards: CardInfo[]) {
  const reviews = cards.reduce((sum, card) => sum + card.due, 0);
  const lectures = cards.reduce((sum, card) => sum + card.fresh, 0);
  const first = cards.find((card) => card.due || card.fresh);
  return { reviews, lectures, first };
}

/** Reviews left to do today: the one number every screen shows (reviewGoal is the whole day's, done ones included). */
export const reviewsLeft = (target: Target) => target.modules.reduce((sum, module) => sum + module.toDo, 0);
