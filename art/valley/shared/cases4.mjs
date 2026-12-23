/** The same movement cases for every four-legged animal after the Triceratops: v is its walking pace, r its fastest turn, long stretches them for a big slow one. */
export const cases = (v, r, long = 1) => ({
  walk: [12 * long, () => ({ speed: v, turn: 0 })], slow: [12 * long, () => ({ speed: v / 2, turn: 0 })],
  turn: [16 * long, (t) => ({ speed: v * 0.9, turn: t < 8 * long ? r : -r })], spot: [12 * long, (t) => ({ speed: 0, turn: t < 9 * long ? r * 1.1 : 0 })],
  stop: [16 * long, (t) => ({ speed: t < 5 * long ? v : t < 10.5 * long ? 0 : v, turn: 0 })], idle: [12, () => ({ speed: 0, turn: 0 })],
  look: [16, (t) => ({ speed: t < 8 ? v : v * 0.9, turn: t < 8 ? 0 : r, lookYaw: Math.sin(t * 0.9) * 0.8, lookPitch: Math.sin(t * 0.63) * 0.3, jaw: t % 4 > 3 ? 0.2 : 0 })],
  blink: [0.4, () => ({ speed: 0, turn: 0 })],
});
/** Extra pose changes after each step. */
export function after(w, name, t, i) { if (name === 'blink') { w.blink = 0.3 * (1 - (i % 13) / 24); w.pose({ speed: 0, turn: 0 }); } }
