// Which pictures the animals wear: shrunk ones far off, and the full ones, about 96 MB a kind on the graphics chip, only for the few kinds near the camera.
import * as THREE from 'three';

export const SWAP = 34; // metres from the camera to the nearest part of an animal where it changes to its light copy
const LEAD = 8, KEEP = 6; // metres before that at which its full pictures start to be sent, and how many kinds keep theirs

/** The pictures a material wears; one worn in two places comes once. */
export const worn = (m: THREE.Material) => [...new Set(Object.values(m).filter((t): t is THREE.Texture => t instanceof THREE.Texture))];

/** Which kinds need their full pictures, nearest first, and which can let go of theirs. `away`: metres to the nearest of each kind. `held`: who has them now, longest unused first. One that is needed is never let go, however many there are. */
export function hold(away: Map<string, number>, held: string[]) {
  const want = [...away].filter(([, d]) => d < SWAP + LEAD).sort((a, b) => a[1] - b[1]).map(([kind]) => kind), idle = held.filter((kind) => !want.includes(kind));
  return { want, drop: idle.slice(0, Math.max(0, want.length + idle.length - KEEP)) };
}

/** The same materials with shrunk pictures, for the light copies: at 34 m the screen can't show more. */
export async function shrink(full: THREE.MeshStandardMaterial[]) {
  const done = new Map<THREE.Texture, THREE.Texture>(), out: THREE.MeshStandardMaterial[] = [];
  for (const f of full) {
    const m = f.clone(); m.onBeforeCompile = f.onBeforeCompile; // clone() leaves it out, and swimmers need it for the sea's colour
    for (const t of worn(f)) if (!done.has(t)) {
      const im = t.image as ImageBitmap, w = Math.min(im.width, (f.name === 'body' ? 1024 : 512) / (t === f.roughnessMap ? 2 : 1));
      // 'medium' averages as the chip's own smaller copies do, so nothing jumps at the swap, and takes 2 ms a picture where 'high' takes 8
      const b = await createImageBitmap(im, { resizeWidth: w, resizeHeight: w, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const s = t.clone(); s.source = new THREE.Source(b); s.needsUpdate = true; // a new source: setting s.image would shrink the full picture too
      s.onUpdate = () => b.close(); done.set(t, s); // once sent it isn't needed here; a small picture is never let go
    }
    for (const [k, t] of Object.entries(f)) if (t instanceof THREE.Texture) Object.assign(m, { [k]: done.get(t) });
    out.push(m);
  }
  return out;
}

/** Sending one full picture to the graphics chip, as steps of up to about 6 ms to be done in order, one a frame. A colour picture goes in strips, because the browser converts it on the way: 30 ms in one go. */
export function steps(renderer: THREE.WebGLRenderer, t: THREE.Texture): (() => void)[] {
  if (t.colorSpace !== THREE.SRGBColorSpace) return [() => renderer.initTexture(t)];
  const { width, height } = t.image as ImageBitmap, from = new THREE.Texture(t.image), rows = 512;
  return Array.from({ length: Math.ceil(height / rows) }, (_, i) => () => {
    const at = new THREE.Vector2(0, i * rows), end = Math.min(height, at.y + rows);
    if (!i) { t.source.dataReady = false; renderer.initTexture(t); t.source.dataReady = true; } // only sets the space aside
    t.mipmapsAutoUpdate = end === height; renderer.copyTextureToTexture(from, t, new THREE.Box2(at, new THREE.Vector2(width, end)), at);
  });
}
