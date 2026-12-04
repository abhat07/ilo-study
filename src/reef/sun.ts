/**
 * Night for the reef: between sunset and sunrise in London (NOAA's approximate solar equations, good to a
 * few minutes). Self-contained on purpose: the Mac desktop widget runs a copy of this function itself, so the
 * reef turns to night at sunset even when the app isn't open.
 */
export function isNightAt(t: number): boolean {
  const lat = 51.5074, lon = -0.1278, rad = Math.PI / 180;
  const d = new Date(t);
  const base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const n = Math.round((base - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1;
  const g = ((2 * Math.PI) / 365) * (n - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl)) / rad;
  const rise = base + (720 - 4 * (lon + ha) - eq) * 60000;
  const set = base + (720 - 4 * (lon - ha) - eq) * 60000;
  return t < rise || t >= set;
}
