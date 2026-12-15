import type { CardInfo } from '../HomeParts';
import type { Target } from '../../plan/target';

export function homeSummary(cards: CardInfo[]) {
  const reviews = cards.reduce((sum, card) => sum + card.due, 0);
  const lectures = cards.reduce((sum, card) => sum + card.fresh, 0);
  const first = cards.find((card) => card.due || card.fresh);
  return { reviews, lectures, first };
}

export function progressFraction(value: number, target: number): number {
  if (target <= 0) return 0;
  return Math.max(0, Math.min(1, value / target));
}

export function targetMetrics(target?: Target | null) {
  if (!target) return { minutes: 0, ring: 0 };
  const minutes = target.modules.reduce((sum, module) => sum + module.reviewGoal + (module.goal > 0 ? Math.max(5, Math.round(module.goal * 20)) : 0), 0);
  const progress = target.modules.reduce((sum, module) => {
    const reviews = module.reviewGoal > 0 ? progressFraction(module.reviewsDone, module.reviewGoal) : 0;
    const lectures = module.goal > 0 ? progressFraction(module.doneToday, module.goal) : 0;
    return { done: sum.done + reviews + lectures, parts: sum.parts + (module.reviewGoal > 0 ? 1 : 0) + (module.goal > 0 ? 1 : 0) };
  }, { done: 0, parts: 0 });
  return { minutes, ring: progress.parts ? progress.done / progress.parts : 1 };
}
