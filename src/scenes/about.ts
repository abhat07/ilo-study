/**
 * A picture of what a step is about, for a step no diagram explains: a slowly turning model where there is one, else a still.
 * Chosen from the step's own words, so it is free, needs no Mac run and works for every lecture. It claims nothing about what happens.
 */
import type { Scene, Value } from './spec';

const see = (f: Scene['f'], say: string, start: Record<string, Value> = {}, spin = false): Scene => ({ f, start, ...(spin ? { spin } : {}), stages: [{ say }] });
const model = (kind: string, say: string) => see('model', say, { kind }, true);

/** The thing named first in the text wins; for two at the same place, the one higher up this list. */
const THINGS: [RegExp, Scene][] = [
  [/\bphotolyase/i, model('photolyase', 'DNA photolyase')],
  [/\bTaq\b|thermostable polymerase/i, model('taq', 'Taq DNA polymerase')],
  [/(?<!RNA )\bpolymerases?\b(?! chain| II\b)|\bKlenow|proofreading|\bPol (?:I|III|V)\b/i, model('polymerase', 'a DNA polymerase holding DNA')],
  [/RNA polymerase|\bpromoters?\b|transcription factor|enhancer/i, see('construct', 'a promoter and the gene it controls', { build: 'promoter and gene' })],
  [/\bribosom|\btRNA|\btranslation(?:al)?\b|\bcodons?\b/i, see('ribosome', 'a ribosome on mRNA', { p: 1, chain: 4 }, true)],
  [/\bCRISPR|\bCas9|guide RNA|\bsgRNA/i, see('cas9', 'Cas9 and its guide RNA on DNA', { cas: 1, pair: 1 }, true)],
  [/\bbacteriophages?\b|\bphages?\b|\blambda\b|\bplaques?\b/i, model('phage', 'a bacteriophage')],
  [/\bplasmids?\b|\bcosmids?\b|\bBACs?\b|\bvectors?\b|SuperCos|\binserts?\b|\bligat(?:e|ion)|\bligase/i, model('plasmid', 'a circular cloning vector')],
  [/\bE\. coli|\bbacteri(?:a|um|al)\b|\bcolon(?:y|ies)\b|competent cells?/i, model('bacterium', 'a bacterium, its chromosome and plasmids')],
  [/\bhistones?\b|\bnucleosom|\bchromatin|\bepigen/i, model('nucleosome', 'DNA wrapped round histones: a nucleosome')],
  [/\bmethylat|\bCpG|\bimprint/i, see('chromatin', 'methyl groups on DNA', { methyl: 1, open: 1 }, true)],
  [/\bmRNAs?\b|\bcDNA|\bRNA\b|\btranscripts?\b|poly\(A\)/i, see('mrna', 'a messenger RNA')],
  [/\bsplic|\bintrons?\b|\bexons?\b/i, see('splice', 'a gene with exons and introns')],
  [/\bgels?\b|electrophoresis|\bblot/i, see('lab', 'an electrophoresis gel', { kind: 'gel', run: 1 })],
  [/\bPCR\b|\bprimers?\b/i, see('pcr', 'primers on the two strands', { melt: 1, primers: 'bound' })],
  [/microarrays?/i, see('lab', 'a microarray slide', { kind: 'microarray', bound: 1 })],
  [/\bsequencing\b|\breads?\b(?= (?:are|length|depth|cover))/i, see('chart', 'a sequencing trace', { kind: 'trace' })],
  [/\bantibod|\bELISA|immunoprecip/i, see('capture', 'an antibody on its target', { target: 1, antibody: 1 })],
  [/gene therapy|\btransgen|\bdeliver(?:y|ed|ing)\b|lipid nanoparticle|\bvaccin|\bviral\b|\bvirus/i, see('delivery', 'a carrier bringing its cargo to a cell', { carrier: 'lipid particle', cargo: 'mRNA', reach: 'outside' })],
  [/sickle|haemoglobin/i, see('blood', 'sickled red blood cells', { sickle: 1 })],
  [/\bwheat|mildew|\bcrops?\b|\bmlo\b/i, see('crop', 'wheat plants', { view: 'plants' })],
  [/\bHox\b|homeotic|morphogen|\bembryo|positional information|\bsegments?\b|\bbicoid/i, see('embryo', 'cells along an embryo', { segments: 1 })],
  [/stem cells?\b|\bapoptosis|\bcancer|\btumour/i, see('cell', 'a cell and its nucleus')],
  [/phylogen|molecular clock|\bspeciation|\bdiverge|common ancestor|\bcoalescen|\bspecies\b/i, see('tree', 'lineages splitting from a common ancestor', { grow: 1 })],
  [/\bpopulations?\b|Hardy|genetic drift|\bgene flow|\bmigration|\binbreeding|allele frequenc|\bselection\b/i, see('population', 'a population carrying two alleles', { genotypes: 1 })],
  [/\bMendel|\bdominant|\brecessive|\balleles?\b|heterozyg|homozyg/i, see('alleles', 'two alleles on a pair of chromosomes', { differ: 1 })],
  [/\bQTLs?\b|quantitative|heritab|\bpolygenic|\bphenotypic varia/i, see('chart', 'a trait varying across a population', { kind: 'bell', spread: 0.5 })],
  [/haplotype|\bGWAS|\bmarkers?\b|\bSNPs?\b|linkage/i, see('genome', 'markers along a chromosome', { marker: 1 })],
  [/\bchromosom|\bkaryotyp|\bploid|polyploid|\bmitosis|\bmeiosis/i, model('chromosome', 'a copied chromosome')],
  [/genomic librar|\blibrar(?:y|ies)\b/i, model('phage', 'the phage that carries a library')],
];
/** Named in most steps, so only when nothing more particular is. */
const DNA = model('dna', 'the DNA double helix');

function first(text: string): Scene | null {
  let at = Infinity, got: Scene | null = null;
  for (const [what, scene] of THINGS) { const i = text.search(what); if (i >= 0 && i < at) { at = i; got = scene; } }
  return got;
}
/** From the step, else its section's title, else DNA: both modules are about it. */
export const about = (text: string, section: string): Scene => first(text) ?? (/\bDNA\b|\bgenes?\b|\bgenom|\bmutat|\bnucleotides?\b/i.test(text) ? DNA : first(section) ?? DNA);
