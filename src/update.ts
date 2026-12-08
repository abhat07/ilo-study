// New app versions wait until you're on Home, so a reload never wipes a half-typed answer.
export const isHomeRoute = (hash: string): boolean => (hash.slice(1) || '/') === '/';

let pending = false;
let apply: (() => void) | null = null;
const subs = new Set<(p: boolean) => void>();

export const updatePending = (): boolean => pending;
export const applyUpdate = (): void => apply?.();
export function onUpdatePending(fn: (p: boolean) => void): () => void {
  subs.add(fn);
  return () => void subs.delete(fn);
}
export function setUpdate(fn: () => void): void {
  apply = fn;
  pending = true;
  subs.forEach((s) => s(true));
}
