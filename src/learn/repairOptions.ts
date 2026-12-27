/**
 * One-off repair, run on start. Until 27 December 2026 the Mac's option rewrites (lengths.ts, audit.ts) could return a
 * question's options in another order, which left the wrong one marked right. Every active question was checked by hand
 * and these were the broken ones. The options stay put; the reasons and the right answer move to match them.
 */
import { db, notifyChange } from '../db';

/** id -> how its first reason starts while still broken, which stored reason belongs to each option, the right option */
const MIXED: Record<string, [string, number[], number]> = {
  it_1f43b4d43de4408f: ['Correct: long segments', [3, 0, 1, 2], 1],
  it_331c49c2fe1844fd: ['Correct: reverse transcription', [1, 0, 2, 3], 1],
  it_963d888ade1b4d16: ['Mutations are only', [2, 0, 1, 3], 0],
  it_18f7672f451a4653: ['Correct: misplaced repair', [1, 0, 2, 3], 1],
  it_a59c43a1f2134491: ['Wrong: cutting both', [1, 0, 2, 3], 0],
  it_b30bd850ad994644: ['Wrong: restriction enzymes', [1, 0, 2, 3], 0],
  it_43937370809b432a: ["Correct: Crick's version", [1, 0, 2, 3], 1],
  it_a640d912a53a49c6: ['Fewer bands appear', [1, 0, 2, 3], 0],
  it_b0bda781f0f84339: ['Correct: asymmetric division', [1, 2, 0, 3], 2],
  it_1699ec2ba3a8472a: ['Correct: one base removed', [1, 0, 2, 3], 1],
  it_d160db4036994721: ['Wrong: a loss-of-function', [2, 1, 0, 3], 1], // right answer was fine, two reasons swapped
};
/** Their reasons fit none of the options any more, so they are retired: id -> the wrong option marked right */
const LOST: Record<string, string> = {
  it_ff256f84955b4b2c: 'Excess Cas9 stops the guide RNA reaching its target',
  it_301dce6d9d194ba5: 'Polysome profiling sequences mRNA fragments',
  it_aafadf45f1604b60: 'Gain-of-function MLO alleles are required',
};

/** Right answer marked, but reasons that never fitted: id -> how the old first reason starts, the new reasons */
const REASONS: Record<string, [string, string[]]> = {
  it_61a74299cb27458c: ['Correct: NGS is being used', [
    'Correct: bisulfite turns unmethylated cytosine into uracil, which is read as T, while 5-methylcytosine is protected and still reads as C.',
    'Wrong: this is the wrong way round. Methylated cytosines are the ones left unchanged.',
    'Wrong: this describes digestion with methylation-sensitive restriction enzymes. Bisulfite changes bases and does not cut at CpG sites.',
    'Wrong: this describes antibody methods such as MeDIP. Bisulfite sequencing works by changing the sequence that is read.',
  ]],
  it_ed8f6caf338c4a9f: ['Correct: the passage says', [
    'Correct: a mutagen causes mutations. Aflatoxin, for example, binds DNA and can lead to a mutation at replication.',
    'Wrong: this describes a DNA repair enzyme, which helps to prevent mutations.',
    'Wrong: this describes an antibiotic such as penicillin, which acts on the bacterial cell wall and not on DNA.',
    'Wrong: this describes DNA replication, a normal process in which mutations can arise.',
  ]],
};

export async function repairOptions(): Promise<number> {
  const tx = (await db()).transaction('items', 'readwrite'); // one go, so an answer given meanwhile isn't overwritten
  let n = 0;
  for (const [id, [start, order, right]] of Object.entries(MIXED)) {
    const it = await tx.store.get(id);
    if (!it?.distractorWhy[0]?.startsWith(start)) continue;
    await tx.store.put({ ...it, distractorWhy: order.map((k) => it.distractorWhy[k]), correctIndex: right, answer: it.options[right], hint: undefined, editedAt: Date.now() });
    n++;
  }
  for (const [id, [start, reasons]] of Object.entries(REASONS)) {
    const it = await tx.store.get(id);
    if (!it?.distractorWhy[0]?.startsWith(start)) continue;
    await tx.store.put({ ...it, distractorWhy: reasons, editedAt: Date.now() });
    n++;
  }
  for (const [id, wrong] of Object.entries(LOST)) {
    const it = await tx.store.get(id);
    if (it?.status !== 'active' || !(it.correctIndices ?? [it.correctIndex]).some((k) => it.options[k]?.startsWith(wrong))) continue;
    await tx.store.put({ ...it, status: 'retired', flagReason: 'Options mixed up by a rewrite', editedAt: Date.now() });
    n++;
  }
  await tx.done;
  if (n) notifyChange();
  return n;
}
