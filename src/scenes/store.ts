/**
 * Which scene a step has. Scenes are matched by the step's exact wording, so a reworded step never shows an old scene.
 * The computer's scenes are kept under a `simple:` key because every version of the app already syncs those: an older tab
 * drops kinds of record it doesn't know.
 */
import { db, kvGet, notifyChange } from '../db';
import type { LearnSection } from '../types';
import { CATALOGUE_V } from './catalogue';
import { type Scene, sceneProblem } from './spec';

/** null: looked at, and no scene would help this step */
export interface SceneRec { upd: number; /** the CATALOGUE_V the steps were last looked at with */ v?: number; steps: Record<string, Scene | null> }
export const sceneKey = (sectionId: string) => `simple:scene:${sectionId}`;
export const scenesFor = async (s: LearnSection) => (await kvGet<SceneRec | undefined>(sceneKey(s.id), undefined))?.steps ?? {};
/** What needs no second look: a step nothing suited is asked about again once there are new families to choose from. */
export async function settledFor(s: LearnSection) {
  const rec = await kvGet<SceneRec | undefined>(sceneKey(s.id), undefined);
  return rec ? Object.fromEntries(Object.entries(rec.steps).filter(([, x]) => x || rec.v === CATALOGUE_V)) : {};
}

/** Scenes made by hand and shipped with the app, by lecture. */
const READY: Record<string, () => Promise<{ default: unknown }>> = { 'LIFE50011-L4': () => import('./ready/genetics-l4.json') };
/** Corrections to scenes the computer chose, found by eye. null: no scene, as the one it chose would mislead. */
export const readyScenes = async (lectureId: string) => ({ ...(await import('./ready/fixes.json')).default as object, ...(await READY[lectureId]?.())?.default as object }) as Record<string, Scene | null>;

export async function sceneFor(s: LearnSection, text: string): Promise<Scene | null> {
  const ready = await readyScenes(s.lectureId), scene = (text in ready ? ready[text] : (await scenesFor(s))[text]) ?? null;
  return scene && !sceneProblem(scene, text) ? scene : null;
}

/** Save what was written for a section, dropping entries for wording the lesson no longer has. */
export async function saveScenes(s: LearnSection, made: Record<string, Scene | null>) {
  const now = new Set(s.points.map((p) => p.text)), steps = Object.fromEntries(Object.entries({ ...(await settledFor(s)), ...made }).filter(([t]) => now.has(t)));
  await (await db()).put('kv', { upd: Date.now(), v: CATALOGUE_V, steps } satisfies SceneRec, sceneKey(s.id));
  notifyChange();
}
