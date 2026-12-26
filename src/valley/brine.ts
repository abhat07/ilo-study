// What sea water does to everything under it: light fades with the way it travels, red first, and the water's own blue-green fills in. The sea bed, the reef, the fish and the animals all use it, so they fade alike.
import * as THREE from 'three';

/** How much daylight there is for the water to scatter: white by day, dim blue in moonlight, greyer under cloud. Set by sky.ts. */
export const seaLight = { value: new THREE.Color(1, 1, 1) };
export const BRINE = `
  uniform vec3 seaLight; const vec3 SEA_DEEP = vec3(.002, .058, .125);
  /* murk: 1 as it is; less keeps an animal easier to make out than the bed below it */
  vec3 brined(vec3 lit, vec3 at, float murk){ float u = -.28 - at.y; if (u <= 0.) return lit;
    vec3 v = cameraPosition - at; float s = length(v.xz) / length(v), way = murk * u * (1. + 1. / sqrt(1. - s * s / 1.77));
    vec3 fill = mix(vec3(.006, .150, .168), SEA_DEEP, 1. - exp(-way * .050));
    return lit * exp(-vec3(.310, .078, .070) * way) + fill * seaLight * (1. - exp(-vec3(.095, .100, .105) * way)); }`;
