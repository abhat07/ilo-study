// What sea water does to everything under it: light fades with the way it travels, red first, and the water's own blue-green fills in. The sea bed, the reef, the fish and the animals all use it, so they fade alike.
import * as THREE from 'three';

/** How much daylight there is for the water to scatter: white by day, dim blue in moonlight, greyer under cloud. Set by sky.ts. */
export const seaLight = { value: new THREE.Color(1, 1, 1) };
export const BRINE = `
  uniform vec3 seaLight; const vec3 SEA_DEEP = vec3(.002, .058, .125);
  /* how much of the water is fresh: the river is left of its mouth, the lagoon behind the beach */
  float freshAt(vec3 at){ return max(smoothstep(590., 550., at.x), smoothstep(34., 40., at.z)); }
  /* the river is stained like tea: blue goes first, so pale sand looks amber, then all of it goes dark. The lagoon is a dull pale green */
  vec3 stained(vec3 lit, vec3 at, float murk){ float u = -.28 - at.y; if (u <= 0.) return lit;
    vec3 v = cameraPosition - at; float s = length(v.xz) / length(v), way = murk * u * (1. + 1. / sqrt(1. - s * s / 1.77)), still = max(smoothstep(528., 552., at.x) * smoothstep(33., 41., at.z), .6 * smoothstep(565., 615., at.x)); /* thin silt out at sea is milky green */
    vec3 fill = mix(mix(vec3(.080, .058, .024), vec3(.016, .024, .014), 1. - exp(-way * .75)), vec3(.105, .165, .105), still);
    return lit * exp(-mix(vec3(.50, .60, .98), vec3(.62, .30, .55), still) * way) + fill * seaLight * (1. - exp(-mix(.50, .55, still) * way)); }
  /* murk: 1 as it is; less keeps an animal easier to make out than the bed below it */
  vec3 brined(vec3 lit, vec3 at, float murk){ float u = -.28 - at.y; if (u <= 0.) return lit;
    vec3 v = cameraPosition - at; float s = length(v.xz) / length(v), way = murk * u * (1. + 1. / sqrt(1. - s * s / 1.77));
    vec3 fill = mix(vec3(.006, .150, .168), SEA_DEEP, 1. - exp(-way * .050));
    return lit * exp(-vec3(.310, .078, .070) * way) + fill * seaLight * (1. - exp(-vec3(.095, .100, .105) * way)); }
  /* whichever water this is under */
  vec3 watered(vec3 lit, vec3 at, float murk){ float f = freshAt(at); return f < .01 ? brined(lit, at, murk) : f > .99 ? stained(lit, at, murk) : mix(brined(lit, at, murk), stained(lit, at, murk), f); }`;
