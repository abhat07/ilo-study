/** What each scene family can show. The Mac's prompt and the checks in spec.ts are both built from this. No 3D code here. */
export interface Key {
  /** a list: choose one (the first is the usual start). A number: anything from 0 to it. */
  is: string[] | number;
  from?: string | number;
  what: string;
}
export interface FamilyInfo { use: string; keys: Record<string, Key>; labels: Record<string, string> }
export type FamilyId = 'dna' | 'polymerase' | 'photolyase' | 'gene' | 'chart' | 'cell' | 'chromatin' | 'alleles' | 'plasmid' | 'pcr' | 'lab' | 'family';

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
  chromatin: {
    use: 'DNA wrapped round nucleosomes (histone cores with tails): packing, histone marks, DNA methylation, and whether a gene can be read.',
    keys: {
      open: { is: 1, from: 0.5, what: 'how loosely packed: 0 is tightly packed and silent, 1 is open' },
      tails: { is: 1, from: 1, what: 'the histone tails are visible' },
      marks: { is: ['none', 'active', 'silencing'], what: 'chemical marks on the histone tails: activating (green) or silencing (red)' },
      methyl: { is: 1, what: 'methyl groups on the DNA itself (at CpG sites)' },
      enzyme: { is: ['off', 'here'], what: 'a protein at the tails that writes, reads or removes marks (name it in names.enzyme)' },
      read: { is: 1, what: 'RNA polymerase is reading the gene and RNA comes off; needs open 1' },
    },
    labels: { core: 'histone core', tail: 'histone tail', dna: 'DNA', mark: 'histone mark', methyl: 'methyl group', enzyme: 'protein', polymerase: 'RNA polymerase', rna: 'RNA' },
  },
  alleles: {
    use: 'A pair of matching chromosomes, one from each parent: imprinting, one X silenced, two alleles of one gene, heterozygous or homozygous.',
    keys: {
      left: { is: ['on', 'off', 'missing'], what: 'the gene copy on the left chromosome (from the mother): working, silent, or lost' },
      right: { is: ['on', 'off', 'missing'], what: 'the gene copy on the right chromosome (from the father)' },
      methylLeft: { is: 1, what: 'methyl marks on the left chromosome' }, methylRight: { is: 1, what: 'methyl marks on the right chromosome' },
      packed: { is: ['neither', 'left', 'right'], what: 'one whole chromosome is packed up and silent (as in X inactivation)' },
      product: { is: 1, what: 'gene product made by each working copy' },
      differ: { is: 1, what: 'the two copies are different alleles (different colours)' },
    },
    labels: { left: 'from the mother', right: 'from the father', geneL: 'gene copy', geneR: 'gene copy', methyl: 'methyl marks', packed: 'silenced chromosome', product: 'gene product' },
  },
  plasmid: {
    use: 'A plasmid ring and an insert: features of a vector, cutting, joining, vector closing on itself, and uptake into a bacterium.',
    keys: {
      features: { is: 1, from: 1, what: 'the origin, resistance gene and cloning site are shown in colour' },
      cut: { is: 1, what: 'the ring is cut open at the cloning site' },
      twoCuts: { is: 1, what: 'two different ends, from two enzymes (each end its own colour)' },
      insert: { is: ['away', 'near', 'joined', 'backwards'], what: 'the insert: not there, beside the opening, joined into the ring, or joined the wrong way round; needs cut 1' },
      phosphate: { is: 1, what: "5' phosphates on the cut vector ends (0 is after phosphatase)" },
      ligase: { is: 1, what: 'DNA ligase is at the join' },
      cell: { is: 1, what: 'the plasmid is inside a bacterium' },
      copies: { is: 1, what: 'many copies of the plasmid in the bacterium; needs cell' },
    },
    labels: { ring: 'plasmid', ori: 'origin of replication', resist: 'resistance gene', site: 'cloning site', ends: 'cut ends', insert: 'insert', phosphate: 'phosphate', ligase: 'DNA ligase', cell: 'bacterium', chromosome: 'bacterial chromosome', copies: 'many copies' },
  },
  pcr: {
    use: 'Copying DNA by PCR: strands separating, primers binding, extension from the primer 3′ ends, and doubling each cycle.',
    keys: {
      melt: { is: 1, what: 'the two strands are apart' },
      primers: { is: ['away', 'bound', 'mispaired', 'each other'], what: 'primers: not there, bound at both ends of the target, bound with a wrong 3′ end, or stuck to each other (primer dimer)' },
      extend: { is: 1, what: 'new DNA grown from the primers; needs primers bound' },
      enzyme: { is: 1, what: 'the thermostable polymerase is on the strands' },
      cycles: { is: 5, what: 'show the pile of copies after this many cycles instead of one molecule (doubles each time; 0 shows the molecule)' },
    },
    labels: { template: 'template', forward: 'forward primer', reverse: 'reverse primer', end: "3' end", new: 'new DNA', enzyme: 'DNA polymerase', copies: 'copies', dimer: 'primer dimer' },
  },
  lab: {
    use: 'Bench methods: a gel, a blot onto a membrane, an agar plate of colonies or plaques, or a tube.',
    keys: {
      kind: { is: ['gel', 'plate', 'tube'], what: 'which piece of lab ware' },
      run: { is: 1, what: 'gel: the DNA has run down the gel, small pieces furthest' },
      sizes: { is: ['ladder and samples', 'one band', 'smear'], what: 'gel: what the lanes show' },
      transfer: { is: 1, what: 'gel or plate: a membrane has lifted a copy off' },
      probe: { is: 1, what: 'a labelled probe lights up only the matching band or spots; needs transfer' },
      grown: { is: 1, what: 'plate: colonies or plaques have grown' },
      spots: { is: ['colonies', 'blue and white', 'plaques'], what: 'plate: what grows' },
      few: { is: 1, what: 'plate: only a few survive (selection)' },
      hot: { is: 1, what: 'tube: heated' }, layers: { is: 1, what: 'tube: separated into two layers' }, dots: { is: 1, what: 'tube: molecules inside' },
    },
    labels: { wells: 'wells', small: 'small pieces', large: 'large pieces', ladder: 'size markers', membrane: 'membrane', probe: 'probe signal', plate: 'agar plate', white: 'white colony', blue: 'blue colony', spot: 'colony', plaque: 'plaque', tube: 'tube', top: 'top layer', bottom: 'bottom layer', dots: 'molecules' },
  },
  family: {
    use: 'Generations: two parents, their offspring and the next generation, for crosses, inheritance of a mark, additive alleles, mapping populations and selection.',
    keys: {
      parents: { is: ['different', 'same'], from: 'different', what: 'two contrasting parents (orange and blue) or two alike' },
      f1: { is: 1, what: 'the first generation is shown' }, f2: { is: 1, what: 'the second generation is shown, with a spread of types' },
      genes: { is: 1, what: 'each individual shows its two gene copies' },
      mark: { is: ['none', 'passed on', 'reset'], what: 'an epigenetic mark in one parent that is passed to later generations, or wiped in the first' },
      select: { is: 1, what: 'the most extreme individuals of the second generation are picked out' },
    },
    labels: { p1: 'parent 1', p2: 'parent 2', f1: 'offspring', f2: 'next generation', mark: 'epigenetic mark', select: 'chosen', genes: 'two gene copies' },
  },
};
