/** What each scene family can show. The Mac's prompt and the checks in spec.ts are both built from this. No 3D code here. */
export interface Key {
  /** a list: choose one (the first is the usual start). A number: anything from 0 to it. */
  is: string[] | number;
  from?: string | number;
  what: string;
}
export interface FamilyInfo { use: string; keys: Record<string, Key>; labels: Record<string, string> }
export type FamilyId = 'dna' | 'polymerase' | 'photolyase' | 'gene' | 'chart' | 'cell';

const PLACE = ['off', 'middle', 'left', 'right', 'left end', 'right end', 'above'];
const slot = (i: number): Key => ({ is: PLACE, what: `protein ${i} (give its name in names.p${i}): where it sits on the DNA; "off" is away from it; "above" is waiting beside it` });

export const CATALOGUE: Record<FamilyId, FamilyInfo> = {
  dna: {
    use: 'One stretch of DNA and the proteins that act on it: damage, repair, cutting, ligation, end trimming, strand opening, recombination with a sister chromatid. The top strand runs 5′ to 3′ from left to right. A strand whose name contains "new" is drawn orange.',
    keys: {
      lesion: { is: ['none', 'mismatch', 'alkyl', 'dimer', 'bulky', 'lost', 'altered'], what: 'what is wrong with the top strand in the middle: a mismatched base, a small alkyl group on a guanine, a thymine dimer, a bulky lesion, a missing base (abasic site), a chemically altered base' },
      bend: { is: 1, what: 'how far the damage bends the helix' },
      nick: { is: ['none', 'left', 'right', 'both'], what: 'cuts in the top strand backbone on one or both sides of the middle' },
      gap: { is: 13, what: 'nucleotides removed from the top strand around the middle' },
      fill: { is: 1, what: 'how much of the gap new DNA has filled, 5′ to 3′ (new DNA is orange)' },
      open: { is: 1, what: 'the two strands separate around the middle' },
      apart: { is: 1, what: 'a double-strand break: the two halves move apart' },
      ends: { is: ['blunt', "5' overhang", "3' overhang"], what: 'how the two halves were cut' },
      trim: { is: 1, what: "the 5' ends at the break are trimmed back, leaving 3' single-stranded overhangs" },
      phosphate: { is: 1, what: "phosphate groups on the 5' ends at the break or nick" },
      methyl: { is: ['none', 'old strand', 'both strands'], what: 'methyl groups on the DNA away from the middle' },
      coat: { is: 1, what: 'small proteins coating the single-stranded DNA (name them in names.coat)' },
      sister: { is: 1, what: 'an undamaged sister duplex lies alongside' },
      invade: { is: 1, what: "the trimmed 3' end pairs with the sister and pushes its partner strand aside (a D-loop); needs apart, trim and sister" },
      copy: { is: 1, what: 'new DNA is copied from the sister; needs invade' },
      rna: { is: 1, what: 'an RNA being copied from the top strand (so damage in the top strand blocks it); needs open' },
      copied: { is: 1, from: 1, what: 'how much of the bottom strand exists: during replication it is copied from the top strand, from right to left; 0.45 is stopped at the damage. Name the bottom "new strand"' },
      light: { is: ['none', 'uv', 'blue'], what: 'a light ray hits the middle' },
      p1: slot(1), p2: slot(2), p3: slot(3), p4: slot(4),
    },
    labels: { lesion: 'damage', lost: 'base lost', top: 'damaged strand', bottom: 'intact strand', nick: 'cut', gap: 'gap', fill: 'new DNA', ends: 'broken ends', overhang: "3' overhang", phosphate: 'phosphate', methyl: 'methyl group', coat: 'coating protein', sister: 'sister chromatid', loop: 'D-loop', copy: 'new DNA', rna: 'RNA', light: 'light', p1: 'protein', p2: 'protein', p3: 'protein', p4: 'protein' },
  },
  polymerase: {
    use: 'DNA polymerase I (measured structure) copying a template and proofreading a wrong base.',
    keys: {
      added: { is: 5, what: 'correct nucleotides added so far (whole numbers)' },
      wrong: { is: 1, what: 'a wrong base (C opposite A) has been added as the third nucleotide; needs added 2' },
      back: { is: 1, what: 'the strand end moves up into the proofreading part' },
      cut: { is: 1, what: 'the wrong base is cut off; needs back' },
      arrow: { is: ['none', 'builds', 'removes'], what: 'an arrow along the strand in the direction of building or of proofreading' },
      close: { is: 1, what: 'the view moves in on the newest base pair and the enzyme fades' },
    },
    labels: { pol: 'polymerase part', exo: 'proofreading part', new: 'new strand', template: 'template strand', wrong: "C can't pair with A", out: 'wrong base cut off', right: 'T pairs with A', builds: "builds 5' to 3'", removes: "removes 3' to 5'" },
  },
  photolyase: {
    use: 'UV light joining two thymines, the helix bending, and CPD photolyase (measured structure) splitting them with blue light.',
    keys: {
      light: { is: ['none', 'uv', 'blue'], what: 'which light hits the thymines' },
      dimer: { is: 1, what: 'the two thymines are joined and the helix bends' },
      enzyme: { is: 1, what: 'photolyase is bound' },
    },
    labels: { thymines: 'neighbouring thymines', dimer: 'two thymines joined', uv: 'UV light', blue: 'blue light', enzyme: 'CPD photolyase' },
  },
  gene: {
    use: 'One gene read left to right as a strip: DNA above, its mRNA in the middle, the protein as a chain of beads below. For mutations and splicing.',
    keys: {
      mrna: { is: 1, what: 'the mRNA has been copied from the gene' },
      spliced: { is: 1, what: 'the intron has been cut out of the mRNA; leave at 0 when it is retained' },
      protein: { is: 1, what: 'the protein chain has been made' },
      intron: { is: ['none', 'normal', 'broken site'], what: 'whether the gene has an intron in the middle, and whether its splice site is mutated' },
      change: { is: ['none', 'one base', 'insertion', 'transposon'], what: 'the DNA change in the coding sequence: one base swapped, a short insertion, or a transposon inserted' },
      effect: { is: ['none', 'swapped', 'two extra', 'cut short'], what: 'what the protein shows: one amino acid swapped, two extra amino acids, or a broken-off chain' },
      codons: { is: 1, what: 'the reading frame (groups of three bases) is marked on the mRNA' },
    },
    labels: { gene: 'gene', change: 'DNA change', intron: 'intron', exon: 'exon', site: 'splice site', mrna: 'mRNA', kept: 'intron kept', codons: 'codons of three', protein: 'protein', effect: 'protein changed' },
  },
  chart: {
    use: 'A simple graph. Numbers may only be shown in names, and only if they are in the step. Bar heights are relative (0 to 1).',
    keys: {
      kind: { is: ['bars', 'bell', 'lines', 'curve', 'peak'], what: 'bars (up to 4), a bell-shaped distribution, two straight lines, one rising curve, or a peak along a chromosome above a threshold' },
      a: { is: 1, what: 'bar 1 height; or line 1 at the left' }, b: { is: 1, what: 'bar 2 height; or line 1 at the right' }, c: { is: 1, what: 'bar 3 height; or line 2 at the left' }, d: { is: 1, what: 'bar 4 height; or line 2 at the right' },
      grow: { is: 1, what: 'the graph has been drawn in' },
      spread: { is: 1, what: 'how wide the bell is' }, shift: { is: 1, what: 'how far the bell has moved to the right' },
      steps: { is: 1, what: 'the bell is made of separate classes (1) or smooth (0)' }, tail: { is: 1, what: 'the far right of the bell is marked (above a threshold)' },
    },
    labels: { a: 'first', b: 'second', c: 'third', d: 'fourth', x: 'across', y: 'up', top: 'most common', tail: 'above the threshold', line1: 'line 1', line2: 'line 2', peak: 'peak', threshold: 'threshold' },
  },
  cell: {
    use: 'What happens to cells and tissue: a cell with its nucleus and chromosomes, sunlight damage, mutations building up, division, a tumour, or cells dying and tissue thinning.',
    keys: {
      count: { is: ['one', 'tissue'], what: 'one large cell, or a sheet of cells' },
      light: { is: ['none', 'uv'], what: 'sunlight (UV) falls on the cells' },
      damage: { is: 1, what: 'damage or mutations in the nucleus' },
      stalled: { is: 1, what: 'an RNA polymerase is stuck on the DNA in the nucleus (one cell only)' },
      repaired: { is: 1, what: 'the damage has been repaired' },
      tumour: { is: 1, what: 'the damaged cell has divided into a clump (tissue only)' },
      death: { is: 1, what: 'the damaged cell shrinks and breaks up (apoptosis); in tissue, scattered cells are lost' },
    },
    labels: { cell: 'cell', nucleus: 'nucleus', dna: 'DNA', damage: 'damage', stalled: 'stalled RNA polymerase', light: 'UV light', tumour: 'tumour', death: 'cell death', lost: 'cells lost' },
  },
};
