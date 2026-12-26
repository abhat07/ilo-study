// The larger things that happen between kinds: each must come to an end whoever is there.
import { expect, it } from 'vitest';
import { homesFor } from '../src/valley/herd';
import { SCENES } from '../src/valley/scenes';
import { living, valley } from './helpers/valleyLife';

it.each(SCENES.map((s) => [s.name, s] as const))('"%s" comes to an end with everyone, with only its hunter and with only its herd', (name, scene) => {
  const all = valley(living(['forest', 'bend', 'plain', 'coast'][scene.area])), cast = scene.cast(all) ?? all.members.filter((m) => m.kind === 'triceratops'), kinds = [...new Set(cast.map((m) => m.kind))];
  for (const who of [kinds, kinds.slice(0, 1), kinds.slice(1)]) {
    if (!who.length || (!who.includes('sarcosuchus') && name === 'something slides into the river')) continue; // nobody else has a part in that one
    const homes = homesFor((k) => (who.includes(k) ? 99 : 0)), h = valley(homes); h.drama.want = name; while (h.time < 1200 && !h.drama.log.length) h.step(1 / 60);
    expect(h.drama.log[0]?.name).toBe(name); expect(h.drama.log[0].ended - h.drama.log[0].began).toBeLessThan(200); expect(h.members.every((m) => !m.doing.duel && !m.doing.step)).toBe(true);
  }
}, 600_000);

it('plays one scene at a time where the camera looks, and leaves six minutes or more between two of them', () => {
  const h = valley(living('plain')); h.drama.place = { x: 322, z: 66 }; while (h.time < 1500) h.step(1 / 30);
  expect(h.drama.log.length).toBeGreaterThan(1); h.drama.log.slice(1).forEach((l, i) => expect(l.began - h.drama.log[i].ended).toBeGreaterThan(355));
}, 600_000);
