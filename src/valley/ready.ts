/** The animals that have a finished model, and the landmarks in the world. Plain data: importing world.ts or animals.ts here would pull the 3D code into the main script. tests/valley.test.ts checks it against both. */
export interface Ready { id: string; module: 'GEN' | 'AMB'; /** what it is, in a few words */ group: string; /** how many the world has room for; more than that are counted but not drawn */ room: number; /** walks as a group, and what the fossils say about that */ herd?: string }
export const READY: Ready[] = [
  { id: 'baryonyx', module: 'GEN', group: 'Dinosaur, a spinosaurid', room: 2 },
  { id: 'triceratops', module: 'GEN', group: 'Dinosaur, a horned plant eater', room: 6, herd: 'Here they walk as a herd, but that is partly a guess: most Triceratops are found alone, and only a few sites hold several together.' },
  { id: 'stegosaurus', module: 'GEN', group: 'Dinosaur, a plated plant eater', room: 1 },
  { id: 'diplodocus', module: 'GEN', group: 'Dinosaur, a sauropod', room: 3, herd: 'Here they walk as a small herd. Trackways show that some sauropods travelled side by side, though none can be tied to Diplodocus for certain.' },
  { id: 'parasaurolophus', module: 'GEN', group: 'Dinosaur, a hadrosaur', room: 6, herd: 'Here they walk as a herd. The evidence is good for its close relatives, from bone beds and from trackways of adults and young together.' },
  { id: 'iguanodon', module: 'GEN', group: 'Dinosaur, a large beaked plant eater', room: 2 },
  { id: 'polacanthus', module: 'GEN', group: 'Dinosaur, an armoured plant eater', room: 1 },
  { id: 'velociraptor', module: 'GEN', group: 'Dinosaur, a feathered hunter', room: 2 },
  { id: 'therizinosaurus', module: 'GEN', group: 'Dinosaur, a feathered plant eater', room: 1 },
  { id: 'carcharodontosaurus', module: 'GEN', group: 'Dinosaur, a large meat eater', room: 1 },
  { id: 'yutyrannus', module: 'GEN', group: 'Dinosaur, a large feathered hunter', room: 1 },
  { id: 'sinosauropteryx', module: 'GEN', group: 'Dinosaur, a small feathered hunter', room: 2 },
  { id: 'psittacosaurus', module: 'GEN', group: 'Dinosaur, a small beaked plant eater', room: 4, herd: 'Here they walk as a small group, which is partly a guess: the fossil groups found so far are of young animals, such as six that died together aged two and three.' },
  { id: 'styracosaurus', module: 'GEN', group: 'Dinosaur, a horned plant eater', room: 4, herd: 'Here they walk as a small herd. One bone bed in Alberta holds many Styracosaurus together, though a drought may have gathered them at water. The biggest horned dinosaur bone beds belong to its relative Centrosaurus.' },
  { id: 'gallimimus', module: 'GEN', group: 'Dinosaur, an ostrich mimic', room: 5, herd: 'Here they walk as a small flock. One Mongolian site may hold several that died together. The evidence is firmer for its close relatives.' },
  { id: 'spinosaurus', module: 'AMB', group: 'Dinosaur, a spinosaurid', room: 1 },
  { id: 'dimetrodon', module: 'AMB', group: 'Early relative of mammals, not a dinosaur', room: 2 },
  { id: 'elasmosaurus', module: 'AMB', group: 'Plesiosaur, a marine reptile and not a dinosaur', room: 1 },
  { id: 'mosasaurus', module: 'AMB', group: 'Mosasaur, a sea lizard and not a dinosaur', room: 1 },
  { id: 'ichthyosaurus', module: 'AMB', group: 'Ichthyosaur, a marine reptile and not a dinosaur', room: 3, herd: 'Here they swim as a small group. That is a guess from living dolphins: no fossil shows how they lived together.' },
  { id: 'plesiosaurus', module: 'AMB', group: 'Plesiosaur, a marine reptile and not a dinosaur', room: 1 },
  { id: 'liopleurodon', module: 'AMB', group: 'Pliosaur, a marine reptile and not a dinosaur', room: 1 },
  { id: 'shonisaurus', module: 'AMB', group: 'Ichthyosaur, a marine reptile and not a dinosaur', room: 1 },
  { id: 'metriorhynchus', module: 'AMB', group: 'Sea-going crocodile relative, not a dinosaur', room: 2 },
  { id: 'sarcosuchus', module: 'AMB', group: 'Giant crocodile relative, not a dinosaur', room: 1 },
  { id: 'tanystropheus', module: 'AMB', group: 'Long-necked reptile, not a dinosaur', room: 1 },
  { id: 'archelon', module: 'AMB', group: 'Sea turtle, not a dinosaur', room: 2 },
  { id: 'pteranodon', module: 'AMB', group: 'Pterosaur, a flying reptile and not a dinosaur', room: 5, herd: 'Here they live as a colony. That is likely rather than proven: over a thousand have been found in the same sea bed, but no nests.' },
  { id: 'rhamphorhynchus', module: 'AMB', group: 'Pterosaur, a flying reptile and not a dinosaur', room: 3 },
  { id: 'quetzalcoatlus', module: 'AMB', group: 'Pterosaur, a flying reptile and not a dinosaur', room: 1 },
];

export interface Landmark { id: string; name: string; fact: string }
export const LANDMARKS: Landmark[] = [
  { id: 'waterfall', name: 'Waterfall', fact: 'Waterfalls form where resistant rock overlies softer rock and the softer layer erodes faster.' },
  { id: 'fern-marsh', name: 'Fern marsh', fact: 'Ferns reproduce with spores rather than seeds.' },
  { id: 'nesting-ground', name: 'Nesting ground', fact: 'Fossil nesting grounds can preserve repeated visits by animals across several breeding seasons.' },
  { id: 'fossil-cliff', name: 'Fossil cliff', fact: 'Erosion can expose fossil-bearing sedimentary layers at a cliff face.' },
  { id: 'tidal-lagoon', name: 'Tidal lagoon', fact: 'A lagoon is a shallow body of water separated from a larger sea by a barrier.' },
];
