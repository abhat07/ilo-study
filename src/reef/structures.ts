/**
 * Reef structures: scenery that gives the reef height, so it isn't a flat sandbar under open water.
 *  - Free from the start: rock ledges and slope, sand ripples and seagrass, distant reef, light shafts and surface.
 *  - Giant kelp: one shared forest on the cool edge, growing with all the lectures you finish; it reaches the
 *    surface when every lecture is done.
 *  - Eight earned structures, sparingly (one every week or two), each a real thing with a fact.
 * Worked out from progress you already have (nothing new is stored, except the level-10 choice of the pinnacle).
 */
export interface Structure { id: string; name: string; latin: string; fact: string; how: string }

export const KELP: Structure = {
  id: 'kelp', name: 'Giant kelp', latin: 'Macrocystis pyrifera', how: 'Grows with every lecture you finish; reaches the surface when all are done',
  fact: 'Giant kelp can grow over half a metre a day, held up towards the light by gas-filled bladders on every blade.',
};

export const STRUCTURES: Structure[] = [
  { id: 'bommie', name: 'Coral bommie', latin: 'Massive Porites colony', how: 'Win your first boss fight',
    fact: 'A bommie is a tall, isolated coral outcrop; big ones are built by massive corals over several centuries.' },
  { id: 'sponges', name: 'Barrel sponge towers', latin: 'Xestospongia muta', how: 'Win 5 boss fights',
    fact: 'Giant barrel sponges filter thousands of litres of water a day, and some are thought to be over 2,000 years old.' },
  { id: 'seawhips', name: 'Sea-whip forest and sargassum', latin: 'Ellisella and Sargassum', how: 'Hit your daily target 7 days in a row',
    fact: 'Sea whips are colonies of tiny polyps on a flexible protein skeleton; sargassum floats on gas bladders and gave the Sargasso Sea its name.' },
  { id: 'mangroves', name: 'Mangrove roots', latin: 'Rhizophora mangle', how: 'Reach a 10-day study streak',
    fact: 'Red mangrove prop roots are nurseries: many reef fish spend their youth hiding among them before moving out to the reef.' },
  { id: 'basalt', name: 'Basalt columns', latin: 'Columnar basalt', how: 'Reach a 21-day study streak',
    fact: 'As thick lava cools it shrinks and cracks into mostly six-sided columns, the same way mud cracks as it dries.' },
  { id: 'pinnacle', name: 'Rock pinnacle', latin: 'Underwater pinnacle', how: 'Choose it at level 10',
    fact: 'Pinnacles push currents upwards, lifting nutrients from the deep, so plankton and big fish gather around them.' },
  { id: 'wreck', name: 'Shipwreck', latin: 'Artificial reef', how: 'Finish every lecture of your first module',
    fact: 'Wrecks become artificial reefs: corals, sponges and fish settle on the hull within a few years of it sinking.' },
  { id: 'vents', name: 'Hydrothermal vent chimneys', latin: 'Black smokers', how: 'Finish every lecture of a second module',
    fact: 'Vent water can pass 400 °C; microbes there make food from chemicals instead of sunlight, feeding giant tube worms.' },
];

export interface StructureProgress {
  bossWins: number;
  /** best run of days in a row on the daily target */
  bestTarget: number;
  /** longest study streak */
  longestStreak: number;
  /** modules with every lecture finished (and all lectures uploaded) */
  modulesFinished: number;
  /** chose the rock pinnacle at level 10 */
  pinnacle: boolean;
}

/** The earned structures, in catalogue order. */
export function earnedStructures(p: StructureProgress): string[] {
  const has: Record<string, boolean> = {
    bommie: p.bossWins >= 1,
    sponges: p.bossWins >= 5,
    seawhips: p.bestTarget >= 7,
    mangroves: p.longestStreak >= 10,
    basalt: p.longestStreak >= 21,
    pinnacle: p.pinnacle,
    wreck: p.modulesFinished >= 1,
    vents: p.modulesFinished >= 2,
  };
  return STRUCTURES.filter((s) => has[s.id]).map((s) => s.id);
}

/** Kelp height, 0..1: lectures finished out of all lectures (a module not fully uploaded counts as `estimated`). */
export function kelpGrowth(modules: { done: number; total: number; complete: boolean }[], estimated: number): number {
  const total = modules.reduce((s, m) => s + (m.complete ? m.total : Math.max(m.total, estimated)), 0);
  const done = modules.reduce((s, m) => s + m.done, 0);
  return total > 0 ? Math.min(1, done / total) : 0;
}
