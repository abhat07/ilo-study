/** The valley's field guide: real Mesozoic animals (and Dimetrodon), each with one well-established fact. Only those in ready.ts can be earned; the rest wait for a model. */
export type Habitat = 'forest' | 'coast' | 'plains' | 'highlands';
export interface Species { id: string; name: string; habitat: Habitat; era: string; found: string; fact: string; rarity: 'common' | 'rare'; nocturnal?: boolean }

// [id, name, era, where found, fact, flags: r = rare, n = nocturnal]
type Row = [string, string, string, string, string, string?];

const make = (habitat: Habitat, rows: Row[]): Species[] => rows.map(([id, name, era, found, fact, flags = '']) => ({
  id, name, habitat, era, found, fact,
  rarity: flags.includes('r') ? 'rare' : 'common',
  ...(flags.includes('n') ? { nocturnal: true } : {}),
}));

export const SPECIES: Species[] = [
  ...make('forest', [
    ['sinosauropteryx', 'Sinosauropteryx', 'Early Cretaceous, about 125 Ma', 'Yixian Formation, China', 'The first non-bird dinosaur found with feathers; pigment traces show a banded ginger-and-white tail.'],
    ['microraptor', 'Microraptor', 'Early Cretaceous, about 120 Ma', 'Jiufotang Formation, China', 'It had flight feathers on all four limbs, and fossil pigment shows its plumage was glossy, iridescent black.', 'r'],
    ['anchiornis', 'Anchiornis', 'Late Jurassic, about 160 Ma', 'Liaoning, China', 'One of the first dinosaurs whose colours were reconstructed: grey body, black-and-white wings and a reddish crest.', 'r'],
    ['psittacosaurus', 'Psittacosaurus', 'Early Cretaceous, about 125 Ma', 'Liaoning, China', 'One fossil preserves its colour pattern: darker above and paler below, camouflage suited to a shady forest.'],
    ['yutyrannus', 'Yutyrannus', 'Early Cretaceous, about 125 Ma', 'Yixian Formation, China', 'At around 9 metres long, it is the largest known dinosaur with direct fossil evidence of feathers.', 'r'],
    ['repenomamus', 'Repenomamus', 'Early Cretaceous, about 125 Ma', 'Yixian Formation, China', 'This badger-sized mammal was found with the bones of a baby Psittacosaurus in its stomach.', 'rn'],
    ['baryonyx', 'Baryonyx', 'Early Cretaceous, about 125 Ma', 'Surrey, England', 'An amateur fossil hunter found it in a Surrey clay pit in 1983, with fish scales preserved in its stomach.'],
    ['iguanodon', 'Iguanodon', 'Early Cretaceous, about 125 Ma', 'Bernissart, Belgium', 'Around 38 skeletons were found together deep in a Belgian coal mine in 1878.'],
    ['hypsilophodon', 'Hypsilophodon', 'Early Cretaceous, about 125 Ma', 'Isle of Wight, England', 'Once wrongly pictured as a tree-climber, it was really a small, fast-running ground-dwelling plant eater.'],
    ['polacanthus', 'Polacanthus', 'Early Cretaceous, about 130–125 Ma', 'Isle of Wight, England', 'A solid shield of fused bony armour covered its hips, with rows of spikes along its sides.'],
    ['megalosaurus', 'Megalosaurus', 'Middle Jurassic, about 166 Ma', 'Stonesfield, Oxfordshire, England', 'In 1824 it became the first dinosaur ever to be scientifically named.'],
    ['scelidosaurus', 'Scelidosaurus', 'Early Jurassic, about 190 Ma', 'Charmouth, Dorset, England', 'Found on the Jurassic Coast, it was one of the first near-complete dinosaur skeletons ever discovered.'],
    ['dilophosaurus', 'Dilophosaurus', 'Early Jurassic, about 193 Ma', 'Kayenta Formation, USA', 'Despite the films, there is no fossil evidence that it had a neck frill or spat venom.'],
    ['diplodocus', 'Diplodocus', 'Late Jurassic, about 154–152 Ma', 'Morrison Formation, USA', 'Its whip-like tail contained around 80 vertebrae.'],
    ['stegosaurus', 'Stegosaurus', 'Late Jurassic, about 155–150 Ma', 'Morrison Formation, USA', 'An Allosaurus tail bone with a spike-shaped hole shows its tail spikes were used for defence.'],
    ['kentrosaurus', 'Kentrosaurus', 'Late Jurassic, about 152 Ma', 'Tendaguru, Tanzania', 'A smaller African cousin of Stegosaurus, it had long spikes jutting from its shoulders.'],
    ['ornitholestes', 'Ornitholestes', 'Late Jurassic, about 150 Ma', 'Morrison Formation, USA', 'Its name means “bird robber”, though it more likely hunted lizards and small mammals.'],
    ['sarcosuchus', 'Sarcosuchus', 'Early Cretaceous, about 112 Ma', 'Ténéré Desert, Niger', 'Nicknamed SuperCroc, this crocodile relative may have grown to about 11 metres long.'],
  ]),
  ...make('coast', [
    ['elasmosaurus', 'Elasmosaurus', 'Late Cretaceous, about 80 Ma', 'Kansas, USA', 'Its neck had over 70 vertebrae, and its first describer famously put the head on the tail end.'],
    ['plesiosaurus', 'Plesiosaurus', 'Early Jurassic, about 195 Ma', 'Lyme Regis, Dorset, England', 'Mary Anning found the first complete plesiosaur skeleton in the Dorset cliffs in 1823.'],
    ['liopleurodon', 'Liopleurodon', 'Middle Jurassic, about 160 Ma', 'Oxford Clay, England', 'Often shown as a 25-metre monster on television, this short-necked pliosaur was really closer to 6–7 metres.'],
    ['ichthyosaurus', 'Ichthyosaurus', 'Early Jurassic, about 195 Ma', 'Lyme Regis, Dorset, England', 'Mary Anning and her brother Joseph uncovered one of the first ichthyosaur skeletons at Lyme Regis.'],
    ['ophthalmosaurus', 'Ophthalmosaurus', 'Late Jurassic, about 160 Ma', 'Oxford Clay, England', 'Its eyes were over 20 cm across, among the largest of any vertebrate relative to body size.', 'n'],
    ['shonisaurus', 'Shonisaurus', 'Late Triassic, about 215 Ma', 'Nevada, USA', 'A giant ichthyosaur longer than a bus, it is the state fossil of Nevada.', 'r'],
    ['mosasaurus', 'Mosasaurus', 'Late Cretaceous, about 70 Ma', 'Maastricht, Netherlands', 'Its jaws, found in a Dutch quarry in the 1760s, helped convince scientists that species could go extinct.', 'r'],
    ['tylosaurus', 'Tylosaurus', 'Late Cretaceous, about 85 Ma', 'Kansas, USA', 'One specimen was found with the remains of a plesiosaur in its stomach.'],
    ['archelon', 'Archelon', 'Late Cretaceous, about 75 Ma', 'South Dakota, USA', 'At about 4 metres long, it is the largest turtle ever recorded.', 'r'],
    ['dactylioceras', 'Dactylioceras', 'Early Jurassic, about 180 Ma', 'Whitby, Yorkshire, England', 'Its ribbed shells are so common at Whitby that people once carved snake heads on them and sold them as snakestones.'],
    ['tanystropheus', 'Tanystropheus', 'Middle Triassic, about 242 Ma', 'Monte San Giorgio, Switzerland', 'Its stiff neck was longer than the rest of its body put together.', 'r'],
    ['nothosaurus', 'Nothosaurus', 'Middle Triassic, about 240 Ma', 'Muschelkalk, Germany', 'A long-necked marine reptile with webbed feet that may have rested on shore like a seal.'],
    ['metriorhynchus', 'Metriorhynchus', 'Middle Jurassic, about 160 Ma', 'Oxford Clay, England', 'A crocodile relative fully adapted to the open sea, with flippers and a shark-like tail fin.'],
    ['dakosaurus', 'Dakosaurus', 'Late Jurassic, about 150 Ma', 'Solnhofen, Germany', 'A sea-going crocodile relative with a short, deep snout and serrated teeth for tackling large prey.'],
    ['pteranodon', 'Pteranodon', 'Late Cretaceous, about 85 Ma', 'Kansas, USA', 'Its name means “toothless wing”; like all pterosaurs, it was a flying reptile, not a dinosaur.'],
    ['spinosaurus', 'Spinosaurus', 'Late Cretaceous, about 100–94 Ma', 'Kem Kem beds, Morocco', 'Its tail was tall and flat, like a paddle.', 'r'],
    ['nyctosaurus', 'Nyctosaurus', 'Late Cretaceous, about 85 Ma', 'Kansas, USA', 'Some adults grew an antler-like crest far taller than their own head, and it had no claws on its hands.', 'r'],
    ['quetzalcoatlus', 'Quetzalcoatlus', 'Late Cretaceous, about 68 Ma', 'Texas, USA', 'With a wingspan of around 10 metres, it stood about as tall as a giraffe on the ground.', 'r'],
    ['dimorphodon', 'Dimorphodon', 'Early Jurassic, about 195 Ma', 'Lyme Regis, Dorset, England', 'Found by Mary Anning in 1828, it had a big, deep head and two distinct kinds of teeth.'],
    ['rhamphorhynchus', 'Rhamphorhynchus', 'Late Jurassic, about 150 Ma', 'Solnhofen, Germany', 'A long-tailed pterosaur with a diamond-shaped vane on the tip of its tail.'],
  ]),
  ...make('plains', [
    ['triceratops', 'Triceratops', 'Late Cretaceous, about 68–66 Ma', 'Hell Creek Formation, USA', 'Healed wounds on fossil frills match the horn marks of Triceratops fighting each other.'],
    ['edmontosaurus', 'Edmontosaurus', 'Late Cretaceous, about 68–66 Ma', 'Alberta, Canada', 'Mummified specimens preserve skin, and one shows a fleshy comb on its head like a rooster’s.'],
    ['pachycephalosaurus', 'Pachycephalosaurus', 'Late Cretaceous, about 68 Ma', 'Hell Creek Formation, USA', 'Its domed skull roof was up to about 25 cm thick.'],
    ['styracosaurus', 'Styracosaurus', 'Late Cretaceous, about 75 Ma', 'Dinosaur Park Formation, Canada', 'Its frill was crowned with four to six long spikes, and a single long horn grew from its nose.'],
    ['kosmoceratops', 'Kosmoceratops', 'Late Cretaceous, about 76 Ma', 'Utah, USA', 'With 15 horns and hornlets on its head, it has the most ornate skull of any known dinosaur.', 'r'],
    ['parasaurolophus', 'Parasaurolophus', 'Late Cretaceous, about 76 Ma', 'Alberta, Canada', 'Air flowed through its long hollow crest, which may have worked like a trombone to make deep calls.'],
    ['protoceratops', 'Protoceratops', 'Late Cretaceous, about 75 Ma', 'Gobi Desert, Mongolia', 'The famous Fighting Dinosaurs fossil shows one locked in combat with a Velociraptor, buried mid-fight.'],
    ['velociraptor', 'Velociraptor', 'Late Cretaceous, about 75 Ma', 'Gobi Desert, Mongolia', 'Real Velociraptors were turkey-sized, and bumps on the arm bone show where feathers anchored.'],
    ['oviraptor', 'Oviraptor', 'Late Cretaceous, about 75 Ma', 'Gobi Desert, Mongolia', 'Its name means “egg thief”, but the eggs it was found with turned out to belong to its own kind.'],
    ['citipati', 'Citipati', 'Late Cretaceous, about 75 Ma', 'Ukhaa Tolgod, Mongolia', 'Fossils show it sitting on its nest with its arms spread over the eggs, just like a brooding bird.', 'r'],
    ['shuvuuia', 'Shuvuuia', 'Late Cretaceous, about 75 Ma', 'Gobi Desert, Mongolia', 'Its huge eyes and owl-like inner ear suggest it hunted insects in the dark.', 'rn'],
    ['tarbosaurus', 'Tarbosaurus', 'Late Cretaceous, about 70 Ma', 'Nemegt Formation, Mongolia', 'Asia’s close cousin of T. rex, it had the smallest arms for its size of any tyrannosaur.'],
    ['deinocheirus', 'Deinocheirus', 'Late Cretaceous, about 70 Ma', 'Nemegt Formation, Mongolia', 'Known for decades only from its 2.4-metre arms, it turned out to be humpbacked and duck-billed.', 'r'],
    ['therizinosaurus', 'Therizinosaurus', 'Late Cretaceous, about 70 Ma', 'Nemegt Formation, Mongolia', 'Its hand claws were up to about a metre long, yet it was probably a plant eater.', 'r'],
    ['gallimimus', 'Gallimimus', 'Late Cretaceous, about 70 Ma', 'Nemegt Formation, Mongolia', 'Its name means “chicken mimic”, though it was built more like a long-legged, toothless ostrich.'],
    ['coelophysis', 'Coelophysis', 'Late Triassic, about 210 Ma', 'Ghost Ranch, New Mexico, USA', 'Hundreds of skeletons were found at Ghost Ranch, and in 1998 a Coelophysis skull flew on the Space Shuttle.'],
    ['plateosaurus', 'Plateosaurus', 'Late Triassic, about 214 Ma', 'Trossingen, Germany', 'Dozens of skeletons have been found stuck in ancient mud, making it one of the best-known early dinosaurs.'],
    ['dimetrodon', 'Dimetrodon', 'Early Permian, about 275 Ma', 'Texas, USA', 'Not a dinosaur: it lived about 40 million years before them, and was more closely related to mammals than to reptiles.'],
  ]),
  ...make('highlands', [
    ['cryolophosaurus', 'Cryolophosaurus', 'Early Jurassic, about 190 Ma', 'Mount Kirkpatrick, Antarctica', 'Nicknamed Elvisaurus for its quiff-like crest, it was dug out about 4,000 metres up an Antarctic mountain.', 'r'],
    ['glacialisaurus', 'Glacialisaurus', 'Early Jurassic, about 190 Ma', 'Mount Kirkpatrick, Antarctica', 'An early long-necked plant eater, found on the same Antarctic mountain as Cryolophosaurus.'],
    ['antarctopelta', 'Antarctopelta', 'Late Cretaceous, about 72 Ma', 'James Ross Island, Antarctica', 'Found in 1986, it was the first dinosaur ever discovered in Antarctica.'],
    ['leaellynasaura', 'Leaellynasaura', 'Early Cretaceous, about 110 Ma', 'Dinosaur Cove, Victoria, Australia', 'It lived inside the Antarctic Circle, when Australia lay far south, and endured weeks of winter darkness.', 'n'],
    ['koolasuchus', 'Koolasuchus', 'Early Cretaceous, about 120 Ma', 'Victoria, Australia', 'A giant amphibian that survived in cold, polar Australia long after its relatives had died out elsewhere.'],
    ['pachyrhinosaurus', 'Pachyrhinosaurus', 'Late Cretaceous, about 70 Ma', 'North Slope, Alaska, USA', 'Instead of a nose horn it had a thick bony boss, and herds lived in Arctic Alaska.'],
    ['nanuqsaurus', 'Nanuqsaurus', 'Late Cretaceous, about 69 Ma', 'North Slope, Alaska, USA', 'A small Arctic tyrannosaur whose name means “polar bear lizard”, from the Iñupiaq word nanuq.', 'r'],
    ['albertosaurus', 'Albertosaurus', 'Late Cretaceous, about 70 Ma', 'Alberta, Canada', 'A single bonebed holds over 20 individuals, a hint that these tyrannosaurs may have lived in groups.'],
    ['ornithomimus', 'Ornithomimus', 'Late Cretaceous, about 70 Ma', 'Alberta, Canada', 'Fossils with feather traces show these ostrich-like dinosaurs had feathered arms, though they could not fly.'],
    ['hypacrosaurus', 'Hypacrosaurus', 'Late Cretaceous, about 70 Ma', 'Alberta, Canada', 'Fossil eggs with embryos inside show how its young developed before hatching.'],
    ['maiasaura', 'Maiasaura', 'Late Cretaceous, about 76 Ma', 'Montana, USA', 'Its name means “good mother lizard”: its nesting grounds show parents cared for their young.'],
    ['hatzegopteryx', 'Hatzegopteryx', 'Late Cretaceous, about 66 Ma', 'Hațeg Basin, Romania', 'A giant pterosaur with a massive, heavily built skull, it was a top predator on an ancient European island.', 'r'],
    ['magyarosaurus', 'Magyarosaurus', 'Late Cretaceous, about 70 Ma', 'Hațeg Basin, Romania', 'A dwarf sauropod that evolved its small size while living on an island.'],
  ]),
];

export const SPECIES_BY_ID = new Map(SPECIES.map(s => [s.id, s]));
