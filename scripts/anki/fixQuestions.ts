/** Two ILO questions whose text taught the wrong way round, corrected in the synced data. Everything else is left as it is. */
import type { Item } from '../../src/types';

const FIXES: Record<string, (i: Item) => Partial<Item>> = {
  // a loop on the new strand adds bases; one on the template loses them (its model answer already said so)
  it_fcf7262090ee4ee3: (i) => ({
    rubric: i.rubric.map((r) => (/loop on the template strand gives an insertion/i.test(r.point)
      ? { ...r, point: 'A loop on the new strand gives an insertion and a loop on the template strand gives a deletion, and both can shift the reading frame' } : r)),
    explanation: i.explanation.replace('A loop on the new strand gives a deletion, and a loop on the template gives an insertion.', 'A loop on the new strand gives an insertion, and a loop on the template gives a deletion.'),
  }),
  // 8-oxo-dG pairs with A, so G·C ends as T·A: there is no G·T mismatch
  it_f1aadac90b90483e: () => ({
    prompt: 'Oxidised guanine (8-oxo-dG) mispairs with adenine during DNA replication, so after another round of replication a G·C base pair has become a T·A pair. This base-pair change is a ____.',
    explanation: '8-oxo-dG pairs with A instead of C. When that strand is copied, the A pairs with T, so the original G·C pair has become T·A. A purine has been replaced by a pyrimidine, which makes it a transversion.',
    elaborationPrompt: 'How does 8-oxo-dG lead to a G-to-T transversion?',
    elaborationAnswer: '8-oxo-dG mispairs with A instead of C. In the next round that A pairs with T, so the G·C pair is fixed as T·A.',
  }),
};
/** The corrected questions that still need saving ([] once they are right). */
export const fixQuestions = (items: Item[], now: number): Item[] => items.flatMap((i) => {
  const fixed = FIXES[i.id] && { ...i, ...FIXES[i.id](i) };
  return fixed && JSON.stringify(fixed) !== JSON.stringify(i) ? [{ ...fixed, editedAt: now }] : [];
});
