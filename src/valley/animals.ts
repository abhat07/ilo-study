// What every valley test page shares: the animals, their approved colour settings, loading, copying, posing and picture saving.
import * as THREE from 'three';
import { BRINE, seaLight } from './brine';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { qmul, RY, type Command, type Joint, type Mover } from './motion';
import { Walker } from './walk';
import { CARCHARODONTOSAURUS, DIMETRODON, DIPLODOCUS, GALLIMIMUS, IGUANODON, PARASAUROLOPHUS, POLACANTHUS, PSITTACOSAURUS, QUETZALCOATLUS, SARCOSUCHUS, SINOSAUROPTERYX, SPINOSAURUS, STEGOSAURUS, STYRACOSAURUS, THERIZINOSAURUS, VELOCIRAPTOR, YUTYRANNUS } from './gaits';
import { Walker4 } from './walk4';
import { Stalker } from './stalk';
import { Stander } from './stand';
import { Crawler } from './crawl';
import { Flyer, RHAMPHORHYNCHUS } from './fly';
import { ELASMOSAURUS, ICHTHYOSAURUS, LIOPLEURODON, METRIORHYNCHUS, MOSASAURUS, PLESIOSAURUS, SHONISAURUS, Swimmer } from './swim';
import { BEDGLSL, OVER, shared } from './low';
import { FINISHED, height, WATER } from './world';

/** [look at (from the animal, facing +x), direction to the camera, distance, degrees of view] */
export type View = [[number, number, number], [number, number, number], number, number];
/** Everything the page needs to know about one animal. */
export interface Kind { title: string; file: string; make: (j: Joint[], seed: number) => Mover; views: Record<string, View>; moves: Record<string, Command>; cases: Record<string, (t: number) => Command>; look: { yaw: number; pitch: number; jaw: number }; circle: number; radius: number; gap: [number, number]; shade: [number, number, number, number, number]; sea?: boolean; thin?: boolean } // shade: soft dark patch under the body (ahead of the hips, length, width) and under each foot (length, width)
/** Buttons and test movements on the viewer page: v is the walking pace, r the fastest turn. */
const moves = (v: number, r: number): Record<string, Command> => ({ Walk: { speed: v, turn: 0 }, 'Slow walk': { speed: v / 2, turn: 0 }, 'Turn left': { speed: v * 0.9, turn: r }, 'Turn right': { speed: v * 0.9, turn: -r }, Stop: { speed: 0, turn: 0 } });
const cases = (v: number, r: number): Record<string, (t: number) => Command> => ({
  walk: () => ({ speed: v, turn: 0 }), slow: () => ({ speed: v / 2, turn: 0 }), turn: (t) => ({ speed: v * 0.9, turn: t < 8 ? r : -r }), spot: (t) => ({ speed: 0, turn: t < 9 ? r * 1.1 : 0 }), idle: () => ({ speed: 0, turn: 0 }), bind: () => ({ speed: 0, turn: 0 }),
  stop: (t) => ({ speed: t < 5 ? v : t < 10.5 ? 0 : v, turn: 0 }), look: (t) => ({ speed: 0, turn: 0, lookYaw: Math.sin(t) * 0.8, lookPitch: Math.sin(t * 0.7) * 0.25, jaw: t % 4 > 3 ? 0.18 : 0 }),
});
export const KINDS: Record<string, Kind> = {
  baryonyx: {
    title: 'Baryonyx', file: new URL('../../art/valley/pack/baryonyx-walk.glb', import.meta.url).href, make: (j, seed) => new Walker(j, seed), look: { yaw: 0.75, pitch: 0.2, jaw: 0.3 }, circle: 0.1, radius: 5.5, gap: [12, 6], shade: [0.35, 4.2, 1.9, 0.95, 0.6],
    views: {
  rear: [[0, 1.25, 0], [-1, 0.06, 0], 9, 24], rq: [[-0.3, 1.25, 0], [-1, 0.2, 0.8], 13, 32], side: [[-0.65, 1.25, 0], [0, 0.04, 1], 17, 32], front: [[0.8, 1.3, 0], [1, 0.03, 0], 11, 24],
  fq: [[0.6, 1.3, 0], [1, 0.12, 0.8], 12, 26], top: [[-0.4, 1, 0], [0, 1, 0.001], 17, 33], head: [[2.95, 2.15, 0], [0.5, 0.05, 1], 4, 22], feet: [[0.1, 0.4, 0], [0.15, 0.12, 1], 6, 22], hips: [[-0.2, 1.2, 0], [-1, 0.04, 0.35], 6.5, 24],
    },
    moves: { Walk: { speed: 1.3, turn: 0 }, 'Slow walk': { speed: 0.6, turn: 0 }, 'Turn left': { speed: 1.1, turn: 0.35 }, 'Turn right': { speed: 1.1, turn: -0.35 }, Stop: { speed: 0, turn: 0 } },
    cases: {
  walk: () => ({ speed: 1.3, turn: 0 }), slow: () => ({ speed: 0.6, turn: 0 }), turn: (t) => ({ speed: 1.1, turn: t < 6 ? 0.35 : -0.35 }), spot: () => ({ speed: 0, turn: 0.4 }), idle: () => ({ speed: 0, turn: 0 }), bind: () => ({ speed: 0, turn: 0 }),
  stop: (t) => ({ speed: t < 5 ? 1.3 : t < 9.5 ? 0 : 1.3, turn: 0 }), look: (t) => ({ speed: 0, turn: 0, lookYaw: Math.sin(t) * 0.8, lookPitch: Math.sin(t * 0.7) * 0.2, jaw: t % 4 > 3 ? 0.35 : 0 }),
    },
  },
  triceratops: {
    title: 'Triceratops', file: new URL('../../art/valley/pack/triceratops-walk.glb', import.meta.url).href, make: (j, seed) => new Walker4(j, seed), look: { yaw: 0.6, pitch: 0.24, jaw: 0.14 }, circle: 0.07, radius: 5.5, gap: [11, 6], shade: [1.15, 5.6, 2.9, 1.05, 0.85],
    views: {
      rear: [[0.2, 1.5, 0], [-1, 0.08, 0], 11, 24], rq: [[0.7, 1.4, 0], [-1, 0.2, 0.8], 14, 32], side: [[1.1, 1.5, 0], [0, 0.04, 1], 17, 30], front: [[2, 1.6, 0], [1, 0.04, 0], 12, 24],
      fq: [[1.6, 1.4, 0], [1, 0.12, 0.8], 14, 30], top: [[1.1, 1, 0], [0, 1, 0.001], 17, 33], high: [[1, 1.2, 0], [0.7, 0.75, 1], 18, 27], head: [[3.5, 1.95, 0], [0.6, 0.06, 1], 6, 26], feet: [[1.1, 0.45, 0], [0.15, 0.10, 1], 8, 24], hips: [[0, 1.4, 0], [-1, 0.04, 0.35], 7.5, 26], shoulders: [[1.9, 1.4, 0], [1, 0.03, 0.75], 8, 26],
      mouth: [[4.15, 1.55, 0], [0.55, 0.02, 1], 2.4, 24], eye: [[3.72, 2.05, 0.2], [0.45, 0.08, 1], 1.5, 22], hand: [[2, 0.4, 0.45], [0.7, 0.12, 1], 4.2, 24], foot: [[0.15, 0.4, 0.42], [0.6, 0.12, 1], 4.2, 24], chest: [[2.1, 1.3, 0], [1, 0.0, 0.12], 7, 26], rump: [[-0.2, 1.4, 0], [-1, 0.06, -0.1], 7, 26],
    },
    moves: { Walk: { speed: 1, turn: 0 }, 'Slow walk': { speed: 0.5, turn: 0 }, 'Turn left': { speed: 0.9, turn: 0.18 }, 'Turn right': { speed: 0.9, turn: -0.18 }, Stop: { speed: 0, turn: 0 } },
    cases: {
      walk: () => ({ speed: 1, turn: 0 }), slow: () => ({ speed: 0.5, turn: 0 }), turn: (t) => ({ speed: 0.9, turn: t < 8 ? 0.18 : -0.18 }), spot: (t) => ({ speed: 0, turn: t < 9 ? 0.2 : 0 }), idle: () => ({ speed: 0, turn: 0 }), bind: () => ({ speed: 0, turn: 0 }),
      stop: (t) => ({ speed: t < 5 ? 1 : t < 10.5 ? 0 : 1, turn: 0 }), look: (t) => ({ speed: 0, turn: 0, lookYaw: Math.sin(t) * 0.55, lookPitch: Math.sin(t * 0.7) * 0.25, jaw: t % 4 > 3 ? 0.18 : 0 }),
    },
  },
  stegosaurus: {
    title: 'Stegosaurus', file: new URL('../../art/valley/pack/stegosaurus-walk.glb', import.meta.url).href, make: (j, seed) => new Walker4(j, seed, STEGOSAURUS), look: FINISHED.stegosaurus, circle: 0.07, radius: 4.5, gap: [10, 5], shade: [0.7, 4.2, 1.9, 0.6, 0.5],
    views: {
      rear: [[0, 1.4, 0], [-1, 0.08, 0], 9, 26], rq: [[-0.4, 1.3, 0], [-1, 0.2, 0.8], 12, 32], side: [[-0.2, 1.4, 0], [0, 0.04, 1], 14, 30], front: [[1.4, 1.4, 0], [1, 0.04, 0], 9, 26], fq: [[0.4, 1.3, 0], [1, 0.12, 0.8], 12, 30], top: [[-0.2, 1, 0], [0, 1, 0.001], 14, 33], high: [[0, 1.2, 0], [0.7, 0.75, 1], 14, 30],
      head: [[2.9, 1.25, 0], [0.6, 0.06, 1], 3.2, 26], feet: [[0.7, 0.4, 0], [0.15, 0.1, 1], 6, 24], hips: [[-0.1, 1.2, 0], [-1, 0.04, 0.35], 6, 26], shoulders: [[1.4, 1.2, 0], [1, 0.03, 0.75], 5.5, 26], plates: [[0, 2.1, 0], [-0.4, 0.4, 1], 6, 28], spikes: [[-3, 1.1, 0], [-0.8, 0.3, 1], 4, 26],
    },
    moves: moves(0.9, 0.15), cases: cases(0.9, 0.15),
  },
  diplodocus: {
    title: 'Diplodocus', file: new URL('../../art/valley/pack/diplodocus-walk.glb', import.meta.url).href, make: (j, seed) => new Walker4(j, seed, DIPLODOCUS), look: FINISHED.diplodocus, circle: 0.05, radius: 14, gap: [26, 14], shade: [1.2, 7.2, 2.9, 0.95, 0.6],
    views: {
      rear: [[0, 3, 0], [-1, 0.08, 0], 26, 24], rq: [[-2, 3, 0], [-1, 0.2, 0.8], 36, 32], side: [[-3.4, 3.4, 0], [0, 0.04, 1], 48, 30], front: [[2.4, 3.6, 0], [1, 0.04, 0], 26, 24], fq: [[0, 3.4, 0], [1, 0.12, 0.8], 36, 32], top: [[-3.4, 1, 0], [0, 1, 0.001], 48, 30], high: [[-2, 2.4, 0], [0.7, 0.75, 1], 44, 30],
      head: [[7.4, 7, 0], [0.6, 0.06, 1], 6, 26], neck: [[5, 5, 0], [-0.1, 0.1, 1], 16, 28], feet: [[1.3, 0.7, 0], [0.15, 0.1, 1], 11, 26], hips: [[-0.1, 2.2, 0], [-1, 0.04, 0.35], 12, 26], shoulders: [[2.4, 2.2, 0], [1, 0.03, 0.75], 10, 26], tail: [[-6, 2, 0], [-0.5, 0.3, 1], 22, 30],
    },
    moves: moves(1.1, 0.06), cases: cases(1.1, 0.06),
  },
  parasaurolophus: {
    title: 'Parasaurolophus', file: new URL('../../art/valley/pack/parasaurolophus-walk.glb', import.meta.url).href, make: (j, seed) => new Walker4(j, seed, PARASAUROLOPHUS), look: FINISHED.parasaurolophus, circle: 0.09, radius: 5.5, gap: [11, 6], shade: [0.8, 4.6, 1.9, 0.5, 0.42],
    views: {
      rear: [[0, 1.6, 0], [-1, 0.08, 0], 13, 24], rq: [[-0.6, 1.6, 0], [-1, 0.2, 0.8], 15, 30], side: [[-0.5, 1.6, 0], [0, 0.04, 1], 19, 30], front: [[1.8, 1.8, 0], [1, 0.04, 0], 13, 24], fq: [[0.4, 1.7, 0], [1, 0.12, 0.8], 15, 30], top: [[-0.5, 1, 0], [0, 1, 0.001], 19, 30], high: [[0, 1.2, 0], [0.7, 0.75, 1], 19, 30],
      head: [[3.2, 2.35, 0], [0.6, 0.06, 1], 5, 26], feet: [[0.9, 0.4, 0], [0.15, 0.1, 1], 6, 26], hips: [[-0.1, 1.5, 0], [-1, 0.04, 0.35], 7, 26], shoulders: [[1.8, 1.5, 0], [1, 0.03, 0.75], 6, 26], tail: [[-2.8, 2.2, 0], [-0.5, 0.3, 1], 9, 30],
    },
    moves: moves(1.2, 0.18), cases: cases(1.2, 0.18),
  },
  iguanodon: {
    title: 'Iguanodon', file: new URL('../../art/valley/pack/iguanodon-walk.glb', import.meta.url).href, make: (j, seed) => new Walker4(j, seed, IGUANODON), look: FINISHED.iguanodon, circle: 0.09, radius: 5.5, gap: [11, 6], shade: [0.7, 4.6, 1.62, 0.45, 0.42],
    views: {
      rear: [[0, 1.5, 0], [-1, 0.08, 0], 13, 24], rq: [[-0.6, 1.5, 0], [-1, 0.2, 0.8], 15, 30], side: [[-0.5, 1.5, 0], [0, 0.04, 1], 19, 30], front: [[1.6, 1.6, 0], [1, 0.04, 0], 13, 24], fq: [[0.4, 1.5, 0], [1, 0.12, 0.8], 15, 30], top: [[-0.5, 1, 0], [0, 1, 0.001], 19, 30], high: [[0, 1.2, 0], [0.7, 0.75, 1], 19, 30],
      head: [[3.35, 2.45, 0], [0.6, 0.06, 1], 5, 26], feet: [[0.8, 0.4, 0], [0.15, 0.1, 1], 6, 26], hips: [[-0.1, 1.5, 0], [-1, 0.04, 0.35], 7, 26], shoulders: [[1.6, 1.4, 0], [1, 0.03, 0.75], 6, 26], hands: [[1.5, 0.35, 0], [1, 0.1, 0.6], 3.2, 26], tail: [[-2.8, 2, 0], [-0.5, 0.3, 1], 9, 30],
    },
    moves: moves(1.0, 0.17), cases: cases(1.0, 0.17),
  },
  polacanthus: {
    title: 'Polacanthus', file: new URL('../../art/valley/pack/polacanthus-walk.glb', import.meta.url).href, make: (j, seed) => new Walker4(j, seed, POLACANTHUS), look: FINISHED.polacanthus, circle: 0.12, radius: 3.4, gap: [7, 4], shade: [0.6, 2.5, 1.25, 0.55, 0.36],
    views: {
      rear: [[0, 0.7, 0], [-1, 0.08, 0], 6, 26], rq: [[-0.3, 0.7, 0], [-1, 0.25, 0.8], 8, 32], side: [[-0.05, 0.7, 0], [0, 0.04, 1], 10, 30], front: [[1.2, 0.7, 0], [1, 0.04, 0], 6, 26], fq: [[0.4, 0.7, 0], [1, 0.15, 0.8], 8, 30], top: [[-0.05, 0.7, 0], [0, 1, 0.001], 10, 32], high: [[0, 0.6, 0], [0.7, 0.75, 1], 10, 30],
      head: [[2.2, 0.62, 0], [0.6, 0.06, 1], 2.2, 26], feet: [[0.6, 0.2, 0], [0.15, 0.1, 1], 4, 26], hips: [[-0.1, 0.7, 0], [-1, 0.15, 0.35], 4, 26], shoulders: [[1.2, 0.7, 0], [1, 0.05, 0.75], 3.6, 26], shield: [[0.15, 1, 0], [-0.5, 0.6, 1], 3.8, 26],
    },
    moves: moves(0.6, 0.25), cases: cases(0.6, 0.25),
  },
  styracosaurus: {
    title: 'Styracosaurus', file: new URL('../../art/valley/pack/styracosaurus-walk.glb', import.meta.url).href, make: (j, seed) => new Walker4(j, seed, STYRACOSAURUS), look: FINISHED.styracosaurus, circle: 0.07, radius: 4, gap: [9, 5], shade: [0.7, 3.6, 1.7, 0.65, 0.5],
    views: {
      rear: [[0, 1.2, 0], [-1, 0.08, 0], 8, 26], rq: [[0.2, 1.2, 0], [-1, 0.2, 0.8], 10, 32], side: [[0.45, 1.2, 0], [0, 0.04, 1], 11, 30], front: [[1.4, 1.3, 0], [1, 0.04, 0], 8, 26], fq: [[1, 1.2, 0], [1, 0.12, 0.8], 9.5, 30], top: [[0.45, 1, 0], [0, 1, 0.001], 11, 33], high: [[0.4, 1, 0], [0.7, 0.75, 1], 11, 30],
      head: [[2.2, 1.45, 0], [0.6, 0.06, 1], 4, 26], frill: [[1.8, 1.8, 0], [-1, 0.4, 0.9], 5, 26], feet: [[0.7, 0.35, 0], [0.15, 0.1, 1], 5, 26], hips: [[-0.1, 1, 0], [-1, 0.04, 0.35], 5, 26], shoulders: [[1.3, 1, 0], [1, 0.03, 0.75], 5, 26],
    },
    moves: moves(0.85, 0.16), cases: cases(0.85, 0.16),
  },
  gallimimus: {
    title: 'Gallimimus', file: new URL('../../art/valley/pack/gallimimus-walk.glb', import.meta.url).href, make: (j, seed) => new Walker(j, seed, GALLIMIMUS), look: FINISHED.gallimimus, circle: 0.12, radius: 4, gap: [8, 4.5], shade: [0.3, 2.9, 1.2, 0.5, 0.3],
    views: {
      rear: [[0, 1.25, 0], [-1, 0.08, 0], 7.5, 26], rq: [[-0.2, 1.3, 0], [-1, 0.2, 0.8], 10, 32], side: [[-0.3, 1.3, 0], [0, 0.04, 1], 11, 30], front: [[1, 1.4, 0], [1, 0.04, 0], 7.5, 26], fq: [[0.4, 1.3, 0], [1, 0.12, 0.8], 9, 30], top: [[-0.3, 1.2, 0], [0, 1, 0.001], 11, 33], high: [[0, 1.2, 0], [0.7, 0.75, 1], 11, 30],
      head: [[2.38, 2.4, 0], [0.6, 0.06, 1], 2.2, 26], feet: [[0.15, 0.3, 0], [0.15, 0.1, 1], 3.4, 26], hips: [[0, 1.2, 0], [-1, 0.04, 0.35], 4.6, 26], wing: [[0.9, 1.05, 0.2], [0.2, 0.1, 1], 3, 26], tail: [[-2.4, 1.45, 0], [-0.5, 0.5, 1], 4.5, 28],
    },
    moves: moves(1.25, 0.24), cases: cases(1.25, 0.24),
  },
  velociraptor: {
    title: 'Velociraptor', file: new URL('../../art/valley/pack/velociraptor-walk.glb', import.meta.url).href, make: (j, seed) => new Walker(j, seed, VELOCIRAPTOR), look: FINISHED.velociraptor, circle: 0.2, radius: 1.8, gap: [3, 1.6], shade: [0.08, 0.95, 0.36, 0.16, 0.08],
    views: {
      rear: [[0, 0.36, 0], [-1, 0.08, 0], 2.8, 24], rq: [[-0.12, 0.34, 0], [-1, 0.2, 0.8], 3.6, 30], side: [[-0.24, 0.34, 0], [0, 0.04, 1], 4.4, 28], front: [[0.4, 0.38, 0], [1, 0.04, 0], 2.8, 24], fq: [[0.1, 0.35, 0], [1, 0.12, 0.8], 3.4, 30], top: [[-0.24, 0.3, 0], [0, 1, 0.001], 4.4, 28], high: [[-0.1, 0.3, 0], [0.7, 0.75, 1], 4.2, 28],
      head: [[0.62, 0.57, 0], [0.6, 0.06, 1], 1.1, 26], feet: [[0.05, 0.1, 0], [0.15, 0.1, 1], 1.3, 26], hips: [[0, 0.35, 0], [-1, 0.04, 0.35], 1.7, 26], wing: [[0.2, 0.3, 0.1], [0.2, 0.1, 1], 1.2, 26], tail: [[-0.8, 0.55, 0], [-0.5, 0.5, 1], 2, 28],
    },
    moves: moves(1.2, 0.45), cases: cases(1.2, 0.45),
  },
  therizinosaurus: {
    title: 'Therizinosaurus', file: new URL('../../art/valley/pack/therizinosaurus-walk.glb', import.meta.url).href, make: (j, seed) => new Walker(j, seed, THERIZINOSAURUS), look: FINISHED.therizinosaurus, circle: 0.07, radius: 5.5, gap: [12, 6], shade: [0.6, 4.2, 2.3, 1.15, 0.7],
    views: {
      rear: [[0, 2.2, 0], [-1, 0.08, 0], 15, 26], rq: [[-0.4, 2.2, 0], [-1, 0.2, 0.8], 19, 30], side: [[0, 2.3, 0], [0, 0.04, 1], 21, 30], front: [[1, 2.3, 0], [1, 0.04, 0], 15, 26], fq: [[0.4, 2.3, 0], [1, 0.12, 0.8], 18, 30], top: [[0, 1.6, 0], [0, 1, 0.001], 20, 30], high: [[0, 2, 0], [0.7, 0.75, 1], 20, 30],
      head: [[3.6, 4.55, 0], [0.6, 0.06, 1], 4, 26], feet: [[0.4, 0.4, 0], [0.15, 0.1, 1], 7, 26], hips: [[-0.1, 2, 0], [-1, 0.04, 0.35], 9, 26], shoulders: [[1.4, 2.4, 0], [1, 0.03, 0.75], 9, 26], claws: [[1.7, 1.3, 0], [0.5, 0.06, 1], 6, 26], tail: [[-2.8, 1.7, 0], [-0.5, 0.3, 1], 9, 30],
    },
    moves: moves(0.8, 0.15), cases: cases(0.8, 0.15),
  },
  yutyrannus: {
    title: 'Yutyrannus', file: new URL('../../art/valley/pack/yutyrannus-walk.glb', import.meta.url).href, make: (j, seed) => new Walker(j, seed, YUTYRANNUS), look: FINISHED.yutyrannus, circle: 0.11, radius: 4.6, gap: [10, 5], shade: [0.2, 3.7, 1.5, 0.6, 0.35],
    views: {
      rear: [[0, 1.4, 0], [-1, 0.08, 0], 10.5, 26], rq: [[-0.6, 1.4, 0], [-1, 0.2, 0.8], 14, 32], side: [[-0.9, 1.4, 0], [0, 0.04, 1], 16, 30], front: [[1.2, 1.5, 0], [1, 0.04, 0], 10.5, 26], fq: [[0.2, 1.4, 0], [1, 0.12, 0.8], 13.5, 32], top: [[-0.9, 1.2, 0], [0, 1, 0.001], 16, 30], high: [[-0.4, 1.3, 0], [0.7, 0.75, 1], 15.5, 30],
      head: [[2.55, 2.25, 0], [0.6, 0.06, 1], 3.6, 26], feet: [[0.2, 0.3, 0], [0.15, 0.1, 1], 4.5, 26], hips: [[0, 1.4, 0], [-1, 0.04, 0.35], 6.5, 26], arms: [[1.25, 1.3, 0.3], [0.6, 0.06, 1], 4, 26], tail: [[-3, 1.7, 0], [-0.5, 0.4, 1], 7, 28],
    },
    moves: moves(1.15, 0.18), cases: cases(1.15, 0.18),
  },
  psittacosaurus: {
    title: 'Psittacosaurus', file: new URL('../../art/valley/pack/psittacosaurus-walk.glb', import.meta.url).href, make: (j, seed) => new Walker(j, seed, PSITTACOSAURUS), look: FINISHED.psittacosaurus, circle: 0.35, radius: 1, gap: [2.4, 1.2], shade: [0.0, 0.8, 0.34, 0.13, 0.08],
    views: {
      rear: [[0, 0.32, 0], [-1, 0.08, 0], 2.4, 26], rq: [[-0.1, 0.32, 0], [-1, 0.2, 0.8], 3.2, 32], side: [[-0.1, 0.32, 0], [0, 0.04, 1], 3.9, 28], front: [[0.25, 0.32, 0], [1, 0.04, 0], 2.4, 26], fq: [[0.05, 0.32, 0], [1, 0.12, 0.8], 3.1, 32], top: [[-0.1, 0.3, 0], [0, 1, 0.001], 3.9, 28], high: [[-0.05, 0.3, 0], [0.7, 0.75, 1], 3.5, 30],
      head: [[0.64, 0.5, 0], [0.6, 0.06, 1], 0.95, 26], feet: [[0.05, 0.07, 0], [0.15, 0.1, 1], 1.1, 26], hips: [[0, 0.32, 0], [-1, 0.04, 0.35], 1.6, 26], arms: [[0.4, 0.26, 0.1], [0.6, 0.06, 1], 1, 26], tail: [[-0.5, 0.5, 0], [-0.5, 0.4, 1], 1.7, 28],
    },
    moves: moves(0.8, 0.45), cases: cases(0.8, 0.45),
  },
  sinosauropteryx: {
    title: 'Sinosauropteryx', file: new URL('../../art/valley/pack/sinosauropteryx-walk.glb', import.meta.url).href, make: (j, seed) => new Walker(j, seed, SINOSAUROPTERYX), look: FINISHED.sinosauropteryx, circle: 0.25, radius: 0.55, gap: [1.4, 0.7], shade: [0.02, 0.42, 0.17, 0.075, 0.045],
    views: {
      rear: [[0, 0.18, 0], [-1, 0.08, 0], 1.4, 26], rq: [[-0.1, 0.18, 0], [-1, 0.2, 0.8], 1.8, 32], side: [[-0.12, 0.18, 0], [0, 0.04, 1], 2.1, 28], front: [[0.15, 0.18, 0], [1, 0.04, 0], 1.4, 26], fq: [[0, 0.18, 0], [1, 0.12, 0.8], 1.8, 32], top: [[-0.12, 0.16, 0], [0, 1, 0.001], 2.1, 28], high: [[-0.06, 0.16, 0], [0.7, 0.75, 1], 1.9, 30],
      head: [[0.32, 0.27, 0], [0.6, 0.06, 1], 0.48, 26], feet: [[0.02, 0.04, 0], [0.15, 0.1, 1], 0.6, 26], hips: [[0, 0.18, 0], [-1, 0.04, 0.35], 0.85, 26], arms: [[0.16, 0.17, 0.03], [0.6, 0.06, 1], 0.5, 26], tail: [[-0.4, 0.22, 0], [-0.5, 0.4, 1], 0.95, 28],
    },
    moves: moves(0.55, 0.45), cases: cases(0.55, 0.45),
  },
  carcharodontosaurus: {
    title: 'Carcharodontosaurus', file: new URL('../../art/valley/pack/carcharodontosaurus-walk.glb', import.meta.url).href, make: (j, seed) => new Walker(j, seed, CARCHARODONTOSAURUS), look: FINISHED.carcharodontosaurus, circle: 0.09, radius: 6.8, gap: [14, 7], shade: [0.2, 5.6, 2.1, 0.85, 0.5],
    views: {
      rear: [[0, 2.1, 0], [-1, 0.08, 0], 17, 26], rq: [[-0.6, 2.1, 0], [-1, 0.2, 0.8], 22, 32], side: [[-0.7, 2.1, 0], [0, 0.04, 1], 26, 30], front: [[1.4, 2.1, 0], [1, 0.04, 0], 17, 26], fq: [[0.2, 2.1, 0], [1, 0.12, 0.8], 22, 32], top: [[-0.7, 1.8, 0], [0, 1, 0.001], 26, 30], high: [[-0.3, 2, 0], [0.7, 0.75, 1], 25, 30],
      head: [[4.5, 3, 0], [0.6, 0.06, 1], 5, 26], feet: [[0.3, 0.5, 0], [0.15, 0.1, 1], 7, 26], hips: [[-0.1, 2.3, 0], [-1, 0.04, 0.35], 10, 26], shoulders: [[2.2, 2.4, 0], [1, 0.03, 0.75], 10, 26], tail: [[-4, 2.9, 0], [-0.5, 0.3, 1], 13, 30],
    },
    moves: moves(1.2, 0.15), cases: cases(1.2, 0.15),
  },
  spinosaurus: {
    title: 'Spinosaurus', file: new URL('../../art/valley/pack/spinosaurus-walk.glb', import.meta.url).href, make: (j, seed) => new Walker(j, seed, SPINOSAURUS), look: FINISHED.spinosaurus, circle: 0.07, radius: 6.5, gap: [14, 7], shade: [-0.2, 6.2, 1.9, 0.7, 0.5],
    views: {
      rear: [[0, 2, 0], [-1, 0.08, 0], 18, 26], rq: [[-0.6, 1.9, 0], [-1, 0.2, 0.8], 23, 32], side: [[-0.3, 2, 0], [0, 0.04, 1], 27, 30], front: [[1.4, 2, 0], [1, 0.04, 0], 18, 26], fq: [[0.4, 1.9, 0], [1, 0.12, 0.8], 23, 32], top: [[-0.3, 1.6, 0], [0, 1, 0.001], 27, 30], high: [[0, 1.8, 0], [0.7, 0.75, 1], 26, 30],
      head: [[5, 2.9, 0], [0.6, 0.06, 1], 5, 26], feet: [[0.4, 0.4, 0], [0.15, 0.1, 1], 7, 26], hips: [[-0.1, 1.8, 0], [-1, 0.04, 0.35], 10, 26], shoulders: [[2.6, 1.9, 0], [1, 0.03, 0.75], 10, 26], sail: [[1, 3.2, 0], [-0.4, 0.2, 1], 10, 28], tail: [[-4, 1.9, 0], [-0.5, 0.3, 1], 13, 30],
    },
    moves: moves(0.9, 0.12), cases: cases(0.9, 0.12),
  },
  dimetrodon: {
    title: 'Dimetrodon', file: new URL('../../art/valley/pack/dimetrodon-walk.glb', import.meta.url).href, make: (j, seed) => new Walker4(j, seed, DIMETRODON), look: FINISHED.dimetrodon, circle: 0.16, radius: 2, gap: [4, 2.2], shade: [0.2, 1.5, 0.75, 0.25, 0.4],
    views: {
      rear: [[0, 0.6, 0], [-1, 0.08, 0], 5.6, 26], rq: [[0.1, 0.62, 0], [-1, 0.2, 0.8], 6.4, 30], side: [[0.18, 0.66, 0], [0, 0.04, 1], 6.8, 28], front: [[0.6, 0.6, 0], [1, 0.04, 0], 5.6, 26], fq: [[0.4, 0.6, 0], [1, 0.12, 0.8], 6.2, 30], top: [[0.18, 0.5, 0], [0, 1, 0.001], 6.8, 28], high: [[0.2, 0.55, 0], [0.7, 0.75, 1], 6.6, 30],
      head: [[1.42, 0.5, 0], [0.6, 0.06, 1], 1.8, 26], feet: [[0.45, 0.12, 0], [0.15, 0.1, 1], 3.2, 26], hips: [[0, 0.4, 0], [-1, 0.04, 0.35], 3, 26], shoulders: [[0.85, 0.4, 0], [1, 0.03, 0.75], 3, 26], sail: [[0.4, 1, 0], [-0.4, 0.2, 1], 3.6, 28], tail: [[-0.8, 0.35, 0], [-0.5, 0.4, 1], 3.2, 28],
    },
    moves: moves(0.42, 0.3), cases: cases(0.42, 0.3),
  },
  sarcosuchus: {
    title: 'Sarcosuchus', file: new URL('../../art/valley/pack/sarcosuchus-walk.glb', import.meta.url).href, make: (j, seed) => new Walker4(j, seed, SARCOSUCHUS), look: FINISHED.sarcosuchus, circle: 0.08, radius: 6, gap: [11, 6], shade: [0.2, 4.7, 1.5, 0.7, 0.42],
    views: {
      rear: [[-0.6, 0.6, 0], [-1, 0.08, 0], 10, 26], rq: [[-0.4, 0.6, 0], [-1, 0.22, 0.8], 14, 32], side: [[-0.1, 0.6, 0], [0, 0.04, 1], 19, 30], front: [[2.4, 0.6, 0], [1, 0.04, 0], 9, 26], fq: [[1.4, 0.6, 0], [1, 0.15, 0.8], 13, 32], top: [[-0.1, 0.6, 0], [0, 1, 0.001], 19, 32], high: [[0, 0.5, 0], [0.7, 0.75, 1], 17, 30],
      head: [[3.9, 0.75, 0], [0.6, 0.08, 1], 4.4, 28], feet: [[1.2, 0.2, 0], [0.15, 0.1, 1], 7, 28], hips: [[0, 0.65, 0], [-1, 0.15, 0.35], 6, 26], shoulders: [[2.4, 0.65, 0], [1, 0.08, 0.75], 5.5, 28], back: [[1, 1, 0], [-0.5, 0.6, 1], 7, 30], tail: [[-2.4, 0.6, 0], [-0.5, 0.4, 1], 8, 30],
    },
    moves: moves(0.6, 0.14), cases: cases(0.6, 0.14),
  },
  archelon: { // a sea turtle: the first joint is the middle of the shell, not the hips
    title: 'Archelon', file: new URL('../../art/valley/pack/archelon-walk.glb', import.meta.url).href, make: (j, seed) => new Crawler(j, seed), look: FINISHED.archelon, circle: 0.03, radius: 4, gap: [8, 5], shade: [0, 2.7, 2.3, 1.1, 0.6],
    views: {
      rear: [[-0.4, 0.35, 0], [-1, 0.2, 0], 9, 28], rq: [[0, 0.35, 0], [-1, 0.4, 0.8], 10, 30], side: [[0.2, 0.4, 0], [0, 0.08, 1], 10, 30], front: [[0.6, 0.4, 0], [1, 0.15, 0], 9, 30], fq: [[0.4, 0.35, 0], [1, 0.3, 0.8], 10, 30], top: [[0.2, 0.2, 0], [0, 1, 0.001], 11, 30], high: [[0.2, 0.3, 0], [0.7, 0.75, 1], 11, 30],
      head: [[2, 0.55, 0], [0.6, 0.1, 1], 2.8, 26], feet: [[0.4, 0.2, 1.4], [0.5, 0.4, 1], 5, 28], hips: [[-1, 0.3, 0], [-1, 0.35, 0.6], 5, 26], shell: [[0, 0.8, 0], [0.3, 0.8, 1], 5, 28],
    },
    moves: moves(0.15, 0.05), cases: cases(0.15, 0.05),
  },
  elasmosaurus: { // not a dinosaur but a plesiosaur; the first joint is the middle of the trunk
    title: 'Elasmosaurus', file: new URL('../../art/valley/pack/elasmosaurus-walk.glb', import.meta.url).href, make: (j, seed) => new Swimmer(j, seed, ELASMOSAURUS), look: FINISHED.elasmosaurus, circle: 0, radius: 8, gap: [18, 9], shade: [0, 0, 0, 0, 0], sea: true,
    views: {
      rear: [[-0.5, 0, 0], [-1, 0.2, 0], 14, 30], rq: [[1, 0, 0], [-1, 0.4, 0.8], 20, 32], side: [[2.3, 0, 0], [0, 0.08, 1], 22, 30], front: [[2, 0, 0], [1, 0.15, 0], 18, 30], fq: [[2, 0, 0], [1, 0.3, 0.8], 20, 32], top: [[2.3, 0, 0], [0, 1, 0.001], 22, 32], high: [[2.3, 0, 0], [0.7, 0.75, 1], 22, 32],
      head: [[7.1, 0.1, 0], [0.6, 0.1, 1], 2.4, 26], feet: [[0.4, -0.2, 1], [0.5, 0.4, 1], 6, 30], hips: [[-1.4, 0, 0], [-1, 0.35, 0.6], 6, 28],
    },
    moves: moves(1.2, 0.12), cases: cases(1.2, 0.12),
  },
  mosasaurus: { // a sea lizard, not a dinosaur; the first joint is the middle of the trunk
    title: 'Mosasaurus', file: new URL('../../art/valley/pack/mosasaurus-walk.glb', import.meta.url).href, make: (j, seed) => new Swimmer(j, seed, MOSASAURUS), look: FINISHED.mosasaurus, circle: 0, radius: 9, gap: [20, 9], shade: [0, 0, 0, 0, 0], sea: true,
    views: {
      rear: [[-1, 0, 0], [-1, 0.2, 0], 18, 30], rq: [[-1.2, 0, 0], [-1, 0.4, 0.8], 23, 32], side: [[-1.2, 0, 0], [0, 0.08, 1], 25, 30], front: [[1, 0, 0], [1, 0.15, 0], 18, 30], fq: [[0, 0, 0], [1, 0.3, 0.8], 22, 32], top: [[-1.2, 0, 0], [0, 1, 0.001], 25, 32], high: [[-1.2, 0, 0], [0.7, 0.75, 1], 25, 32],
      head: [[3.9, 0.1, 0], [0.6, 0.1, 1], 6, 26], feet: [[1.6, -0.5, 1], [0.5, 0.4, 1], 7, 30], hips: [[-3, 0, 0], [-1, 0.35, 0.6], 9, 28],
    },
    moves: moves(1.6, 0.14), cases: cases(1.6, 0.14),
  },
  ichthyosaurus: { // a marine reptile, not a dinosaur; the first joint is the middle of the trunk
    title: 'Ichthyosaurus', file: new URL('../../art/valley/pack/ichthyosaurus-walk.glb', import.meta.url).href, make: (j, seed) => new Swimmer(j, seed, ICHTHYOSAURUS), look: FINISHED.ichthyosaurus, circle: 0, radius: 2.5, gap: [6, 3], shade: [0, 0, 0, 0, 0], sea: true,
    views: {
      rear: [[-0.3, 0, 0], [-1, 0.2, 0], 5, 28], rq: [[-0.25, 0, 0], [-1, 0.4, 0.8], 6, 30], side: [[-0.25, 0, 0], [0, 0.08, 1], 6, 28], front: [[0.3, 0, 0], [1, 0.15, 0], 5, 28], fq: [[0, 0, 0], [1, 0.3, 0.8], 5.4, 30], top: [[-0.25, 0, 0], [0, 1, 0.001], 6, 30], high: [[-0.25, 0, 0], [0.7, 0.75, 1], 6, 30],
      head: [[0.78, 0, 0], [0.6, 0.1, 1], 1.6, 24], feet: [[0.25, -0.1, 0.2], [0.5, 0.4, 1], 2, 28], hips: [[-0.7, 0, 0], [-1, 0.35, 0.6], 2.6, 28],
    },
    moves: moves(1.4, 0.3), cases: cases(1.4, 0.3),
  },
  plesiosaurus: { // a marine reptile, not a dinosaur; the first joint is the middle of the trunk
    title: 'Plesiosaurus', file: new URL('../../art/valley/pack/plesiosaurus-walk.glb', import.meta.url).href, make: (j, seed) => new Swimmer(j, seed, PLESIOSAURUS), look: FINISHED.plesiosaurus, circle: 0, radius: 3, gap: [7, 4], shade: [0, 0, 0, 0, 0], sea: true,
    views: {
      rear: [[-0.2, 0, 0], [-1, 0.2, 0], 6, 28], rq: [[0.2, 0, 0], [-1, 0.4, 0.8], 7.5, 30], side: [[0.4, 0, 0], [0, 0.08, 1], 7.5, 28], front: [[0.5, 0, 0], [1, 0.15, 0], 6, 28], fq: [[0.4, 0, 0], [1, 0.3, 0.8], 7, 30], top: [[0.4, 0, 0], [0, 1, 0.001], 7.5, 30], high: [[0.4, 0, 0], [0.7, 0.75, 1], 7.5, 30],
      head: [[1.8, 0.03, 0], [0.6, 0.1, 1], 1.6, 24], feet: [[0.25, -0.1, 0.3], [0.5, 0.4, 1], 2.4, 28], hips: [[-0.6, 0, 0], [-1, 0.35, 0.6], 3, 28],
    },
    moves: moves(1.1, 0.16), cases: cases(1.1, 0.16),
  },
  liopleurodon: { // a marine reptile, not a dinosaur; the first joint is the middle of the trunk
    title: 'Liopleurodon', file: new URL('../../art/valley/pack/liopleurodon-walk.glb', import.meta.url).href, make: (j, seed) => new Swimmer(j, seed, LIOPLEURODON), look: FINISHED.liopleurodon, circle: 0, radius: 5, gap: [12, 6], shade: [0, 0, 0, 0, 0], sea: true,
    views: {
      rear: [[-0.4, 0, 0], [-1, 0.2, 0], 11, 28], rq: [[0.2, 0, 0], [-1, 0.4, 0.8], 13.5, 30], side: [[0.35, 0, 0], [0, 0.08, 1], 14, 28], front: [[0.8, 0, 0], [1, 0.15, 0], 11, 28], fq: [[0.5, 0, 0], [1, 0.3, 0.8], 13, 30], top: [[0.35, 0, 0], [0, 1, 0.001], 14, 30], high: [[0.35, 0, 0], [0.7, 0.75, 1], 14, 30],
      head: [[2.7, 0.03, 0], [0.6, 0.1, 1], 4.4, 26], feet: [[0.5, -0.2, 0.6], [0.5, 0.4, 1], 5, 28], hips: [[-1.1, 0, 0], [-1, 0.35, 0.6], 6, 28],
    },
    moves: moves(1.15, 0.24), cases: cases(1.15, 0.24),
  },
  metriorhynchus: { // a marine crocodile relative, not a dinosaur; the first joint is the middle of the trunk
    title: 'Metriorhynchus', file: new URL('../../art/valley/pack/metriorhynchus-walk.glb', import.meta.url).href, make: (j, seed) => new Swimmer(j, seed, METRIORHYNCHUS), look: FINISHED.metriorhynchus, circle: 0, radius: 2.7, gap: [6, 3], shade: [0, 0, 0, 0, 0], sea: true,
    views: {
      rear: [[-0.4, 0, 0], [-1, 0.2, 0], 5.4, 28], rq: [[-0.3, 0, 0], [-1, 0.4, 0.8], 6.8, 30], side: [[-0.27, 0, 0], [0, 0.08, 1], 7, 28], front: [[0.4, 0, 0], [1, 0.15, 0], 5, 28], fq: [[0, 0, 0], [1, 0.3, 0.8], 6, 30], top: [[-0.27, 0, 0], [0, 1, 0.001], 7, 30], high: [[-0.27, 0, 0], [0.7, 0.75, 1], 7, 30],
      head: [[0.92, 0, 0], [0.6, 0.1, 1], 1.8, 24], feet: [[0.38, -0.1, 0.15], [0.5, 0.4, 1], 2, 28], hips: [[-0.6, 0, 0], [-1, 0.35, 0.6], 2.8, 28],
    },
    moves: moves(1.2, 0.34), cases: cases(1.2, 0.34),
  },
  shonisaurus: { // a marine reptile, not a dinosaur; the first joint is the middle of the trunk
    title: 'Shonisaurus', file: new URL('../../art/valley/pack/shonisaurus-walk.glb', import.meta.url).href, make: (j, seed) => new Swimmer(j, seed, SHONISAURUS), look: FINISHED.shonisaurus, circle: 0, radius: 9, gap: [20, 10], shade: [0, 0, 0, 0, 0], sea: true,
    views: {
      rear: [[-1, 0, 0], [-1, 0.2, 0], 22, 30], rq: [[-1.4, 0, 0], [-1, 0.4, 0.8], 27, 32], side: [[-1.4, 0, 0], [0, 0.08, 1], 29, 30], front: [[1.5, 0, 0], [1, 0.15, 0], 20, 30], fq: [[0, 0, 0], [1, 0.3, 0.8], 26, 32], top: [[-1.4, 0, 0], [0, 1, 0.001], 29, 32], high: [[-1.4, 0, 0], [0.7, 0.75, 1], 29, 32],
      head: [[3.9, 0.3, 0], [0.6, 0.1, 1], 8, 26], feet: [[1.6, -0.6, 1.2], [0.5, 0.4, 1], 8, 30], hips: [[-3.4, 0, 0], [-1, 0.35, 0.6], 11, 28],
    },
    moves: moves(1.5, 0.12), cases: cases(1.5, 0.12),
  },
  pteranodon: { // a flying reptile, not a dinosaur; the first joint is its balance point on the wing and its hips on the ground
    title: 'Pteranodon', file: new URL('../../art/valley/pack/pteranodon-walk.glb', import.meta.url).href, make: (j, seed) => new Flyer(j, seed, height), look: FINISHED.pteranodon, circle: 0, radius: 4, gap: [10, 8], shade: [0.25, 1.1, 0.7, 0.26, 0.2], thin: true,
    views: {
      rear: [[0, 0.2, 0], [-1, 0.15, 0], 11, 30], rq: [[0, 0.2, 0], [-1, 0.4, 0.8], 11, 30], side: [[0.2, 0.3, 0], [0, 0.08, 1], 7, 30], front: [[0, 0.2, 0], [1, 0.1, 0], 11, 30], fq: [[0, 0.2, 0], [1, 0.3, 0.8], 11, 30], top: [[0, 0, 0], [0, 1, 0.001], 12, 30], high: [[0, 0.2, 0], [0.7, 0.75, 1], 11, 30],
      head: [[1, 0.6, 0], [0.6, 0.1, 1], 4, 26], feet: [[0.2, 0.2, 0], [0.5, 0.3, 1], 3, 28], hips: [[-0.2, 0.3, 0], [-1, 0.35, 0.6], 4, 28],
    },
    moves: { ...moves(7, 0.3), Stop: { speed: 0, turn: 0 } }, cases: cases(7, 0.3),
  },
  rhamphorhynchus: { // a small flying reptile, not a dinosaur; the first joint is its hips, and it never lands
    title: 'Rhamphorhynchus', file: new URL('../../art/valley/pack/rhamphorhynchus-walk.glb', import.meta.url).href, make: (j, seed) => new Flyer(j, seed, height, RHAMPHORHYNCHUS), look: FINISHED.rhamphorhynchus, circle: 0, radius: 1.3, gap: [3, 2], shade: [0, 0, 0, 0, 0], thin: true,
    views: {
      rear: [[-0.05, 0, 0], [-1, 0.15, 0], 3.7, 30], rq: [[-0.05, 0, 0], [-1, 0.4, 0.8], 3.7, 30], side: [[-0.05, 0, 0], [0, 0.08, 1], 2.4, 30], front: [[0, 0, 0], [1, 0.1, 0], 3.7, 30], fq: [[-0.05, 0, 0], [1, 0.3, 0.8], 3.7, 30], top: [[-0.05, 0, 0], [0, 1, 0.001], 4, 30], high: [[-0.05, 0, 0], [0.7, 0.75, 1], 3.7, 30],
      head: [[0.36, 0.05, 0], [0.6, 0.1, 1], 0.9, 26], feet: [[-0.1, 0, 0], [0.5, 0.3, 1], 1, 28], hips: [[-0.1, 0, 0], [-1, 0.35, 0.6], 1.3, 28],
    },
    moves: moves(5.5, 0.55), cases: cases(5.5, 0.55),
  },
  quetzalcoatlus: { // a flying reptile, not a dinosaur; here it stalks about on foot with its wings folded and never takes off
    title: 'Quetzalcoatlus', file: new URL('../../art/valley/pack/quetzalcoatlus-walk.glb', import.meta.url).href, make: (j, seed) => new Stalker(j, seed, QUETZALCOATLUS), look: FINISHED.quetzalcoatlus, circle: 0.08, radius: 5, gap: [9, 5], shade: [0.55, 1.9, 1.1, 0.3, 0.41], thin: true,
    views: {
      rear: [[0.5, 2.3, 0], [-1, 0.06, 0], 13, 28], rq: [[1.6, 2.3, 0], [-1, 0.2, 0.8], 14, 30], side: [[1.95, 2.3, 0], [0, 0.04, 1], 14, 28], front: [[1.5, 2.3, 0], [1, 0.04, 0], 13, 28], fq: [[1.8, 2.3, 0], [1, 0.12, 0.8], 14, 30], top: [[1.95, 2, 0], [0, 1, 0.001], 13, 32], high: [[1.8, 2, 0], [0.7, 0.75, 1], 14, 30],
      head: [[3.4, 4.1, 0], [0.6, 0.02, 1], 6, 28], feet: [[0.6, 0.4, 0], [0.35, 0.12, 1], 5, 26], hips: [[0, 1.7, 0], [-1, 0.04, 0.35], 5, 26], shoulders: [[1, 2, 0], [1, 0.03, 0.75], 5.5, 28],
    },
    moves: moves(0.9, 0.14), cases: cases(0.9, 0.14),
  },
  tanystropheus: { // only stands, on the lagoon's sloping bank
    title: 'Tanystropheus', file: new URL('../../art/valley/pack/tanystropheus-walk.glb', import.meta.url).href, make: (j, seed) => new Stander(j, seed, height), look: FINISHED.tanystropheus, circle: 0, radius: 3, gap: [7, 3], shade: [0.42, 2.1, 0.75, 0.32, 0.24],
    views: {
      rear: [[0, 0.3, 0], [-1, 0.12, 0], 5, 26], rq: [[0.4, 0.35, 0], [-1, 0.3, 0.8], 8, 30], side: [[0.7, 0.4, 0], [0, 0.06, 1], 11, 30], front: [[0.8, 0.4, 0], [1, 0.1, 0], 7, 26], fq: [[0.7, 0.4, 0], [1, 0.2, 0.8], 9, 30], top: [[0.7, 0.2, 0], [0, 1, 0.001], 11, 30], high: [[0.6, 0.3, 0], [0.7, 0.75, 1], 10, 30],
      head: [[3.05, 0.84, 0], [0.6, 0.06, 1], 1.6, 26], feet: [[0.5, 0.12, 0], [0.15, 0.25, 1], 3, 26], hips: [[0, 0.3, 0], [-1, 0.2, 0.35], 3, 26], neck: [[2, 0.55, 0], [0.1, 0.15, 1], 4.5, 28], tail: [[-0.9, 0.25, 0], [-0.5, 0.3, 1], 4, 30],
    },
    moves: { Stop: { speed: 0, turn: 0 } }, cases: { ...cases(0, 0) },
  },
};

const V3 = THREE.Vector3, UP = new V3(0, 1, 0);

// the approved pictures used Blender's "AgX, medium high contrast"; three.js only has plain AgX, so add the contrast after it
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { color = AgXToneMapping( color ); color = pow( max( color, 0. ), vec3( 1.32 ) ) * 1.18; return clamp( mix( vec3( dot( color, vec3( .2126, .7152, .0722 ) ) ), color, 1.12 ), 0., 1. ); }');
/** A renderer with the settings the animals' colours were approved under. Don't change them for a scene; change its lights. */
export function painter(label: string, host: HTMLElement = document.body) {
  // Three.js always asks for a see-through canvas, and soft leaf edges then let the page behind shine through as white specks. This one is opaque.
  const canvas = document.createElement('canvas'), context = canvas.getContext('webgl2', { alpha: false, antialias: true }) ?? undefined;
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true });
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1.3; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute('aria-label', label); host.prepend(renderer.domElement); return renderer;
}

export interface Model { kind: Kind; scene: THREE.Object3D; joints: Joint[] }
export interface Body { root: THREE.Object3D; bones: THREE.Bone[]; walker: Mover }
export const skins = (o: THREE.Object3D) => { const r: THREE.SkinnedMesh[] = []; o.traverse((m) => { if ((m as THREE.SkinnedMesh).isSkinnedMesh) r.push(m as THREE.SkinnedMesh); }); return r; };
/** Animals are loaded from art/valley/pack: the same files made smaller by art/valley/shared/pack.mjs. */
export const open = async (url: string) => (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)).scene;
/** Under water an animal takes on the sea's colour with depth; at the waterline its skin is dark and shining, with a broken edge of foam. Measured where the skin is after the skeleton has moved it. */
function wet(m: THREE.Material) {
  m.onBeforeCompile = (s) => {
    s.uniforms.seaLight = seaLight; s.vertexShader = `varying vec3 vSea;\n${s.vertexShader}`.replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvSea = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = `varying vec3 vSea;${BRINE}\n${s.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>
      float under = ${WATER.toFixed(2)} - vSea.y; if (under > 0.) { vec2 cq = vSea.xz * 1.5; cq += vec2(sin(cq.y * 1.3 + 1.), cos(cq.x * 1.1)) * .9; float net = pow(1. - abs(sin(cq.x) * cos(cq.y * .9)), 5.); diffuseColor.rgb *= 1.15 + 1.1 * net * exp(-under * .45) * smoothstep(.1, .5, under); }
      else diffuseColor.rgb *= mix(.62, 1., smoothstep(.02, .5, -under));
      vec2 wash = vSea.xz * 13. + sin(vSea.zx * 5.) * 1.5; float lace = .5 + .25 * sin(wash.x * 1.7 + sin(wash.y * 2.3) * 1.6) + .25 * sin(wash.y * 3.1 + sin(wash.x * 4.3) * 1.3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .80, .80), .55 * smoothstep(.012 + .030 * lace, .0, abs(under - .012)) * smoothstep(.35, .8, lace));`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      if (under < 0.) roughnessFactor *= .55; else roughnessFactor = 1.;`).replace('#include <opaque_fragment>', 'outgoingLight = watered(outgoingLight * mix(vec3(1.), vec3(.55, .92, .98), smoothstep(0., .5, -.28 - vSea.y) * (1. - freshAt(vSea))), vSea, .5);\n#include <opaque_fragment>');
  };
}
/** Land animals wade and swim in clear fresh water: below the surface they are stained at once, with a pale line round them, or they would seem to stand on a dry bed. Above it nothing changes. */
function waded(m: THREE.Material) {
  m.onBeforeCompile = (s) => {
    s.uniforms.seaLight = seaLight; s.vertexShader = `varying vec3 vSea; varying vec2 vBed; /* how thick the low plants are here, and metres above their ground */ ${BEDGLSL}\n${s.vertexShader}`.replace('#include <skinning_vertex>', `#include <skinning_vertex>\nvSea = (modelMatrix * vec4(transformed, 1.)).xyz; { vec4 bed = bedAt(vSea.xz); vBed = vec2(bed.r, ${OVER('vSea.y', 'bed')}); }`);
    s.uniforms.bedMap = shared.bedMap; s.fragmentShader = `varying vec3 vSea; varying vec2 vBed;${BRINE}\n${s.fragmentShader}`.replace('#include <opaque_fragment>', `{ float over = vBed.y; if (vBed.x > .01 && over < 2.2) { /* standing in ferns: their green light from below, and less light down among them */
        float down = .3 + .7 * smoothstep(.35, -.75, inverseTransformDirection(normal, viewMatrix).y); outgoingLight *= 1. - .45 * vBed.x * smoothstep(.45, .02, over); outgoingLight += diffuseColor.rgb * vec3(.085, .125, .032) * seaLight * vBed.x * down * smoothstep(2.2, .3, over) * smoothstep(-.05, .4, over); } }
      float sunk = ${WATER.toFixed(2)} - vSea.y; if (sunk > -.03) { outgoingLight = stained(outgoingLight, vSea - vec3(0., .7 * smoothstep(0., .03, sunk), 0.), 1.); outgoingLight = mix(outgoingLight, vec3(.42, .42, .38) * seaLight, .3 * smoothstep(.016, .0, abs(sunk)) * smoothstep(-.4, .7, sin(vSea.x * 9. + sin(vSea.z * 7.) * 2.) + .5 * sin(vSea.z * 23.))); }
      #include <opaque_fragment>`);
  };
}
export async function load(kind: Kind): Promise<Model> {
  const scene = await open(kind.file); scene.updateMatrixWorld(true);
  const parts = skins(scene), bones = parts[0].skeleton.bones;
  for (const m of parts) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; if (kind.sea !== false) (kind.sea ? wet : waded)(m.material as THREE.Material); /* false: the fact file, where there is no water */ if (kind.thin) (m.material as THREE.Material).side = THREE.FrontSide; for (const t of Object.values(m.material)) if (t instanceof THREE.Texture) t.anisotropy = 8; }
  return { kind, scene, joints: bones.map((b) => ({ name: b.name, parent: bones.indexOf(b.parent as THREE.Bone), pos: b.getWorldPosition(new V3()).toArray() })) };
}
export function copy(model: Model, seed: number): Body {
  const root = clone(model.scene), parts = skins(root), skeleton = parts[0].skeleton;
  for (const m of parts) m.skeleton = skeleton; // clone() gives every part its own: three times the work for the same bones
  return { root, bones: skeleton.bones, walker: model.kind.make(model.joints, seed) };
}
export function pose(a: Body) {
  const w = a.walker; a.bones.forEach((b, i) => { b.quaternion.fromArray(w.q[i]); b.position.fromArray(w.t[i]); b.scale.fromArray(w.s[i]); });
  a.root.position.set(w.x, w.air, w.z); a.root.quaternion.fromArray(qmul(RY(w.h), w.lay));
}
export function aim(cam: THREE.PerspectiveCamera, [at, dir, far, fov]: View, w: Mover, target = new V3()) {
  target.fromArray(at).applyAxisAngle(UP, w.h).add(new V3(w.x, 0, w.z)); cam.position.fromArray(dir).normalize().multiplyScalar(far).applyAxisAngle(UP, w.h).add(target); cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(target);
}
export const save = (c: HTMLCanvasElement, path: string) => new Promise<void>((ok, no) => c.toBlob((b) => fetch(`http://127.0.0.1:5198/${path}`, { method: 'POST', body: b!.slice(0, b!.size, 'text/plain') }).then(() => ok(), no), 'image/jpeg', 0.9));
