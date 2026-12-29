// Lighting three.js works out more finely than can be seen, done once instead. Each takes a condition in the shader's language, for where that is so.
import { ShaderChunk } from 'three';

/** Three.js's light from the sky, without looking up a mirror picture where `when` says the ground is dry: so rough a surface shows only the sky's average, which is known already. */
export const dull = (when: string) => { const c = ShaderChunk.lights_fragment_maps, a = 'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );'; if (!c.includes(a)) throw new Error('three.js changed its lighting code: dry ground needs a new way'); return c.replace(a, `vec3 iblRadiance; if (${when}) iblRadiance = getIBLIrradiance( geometryNormal ) * RECIPROCAL_PI; else iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`); };
/** Three.js's shadows, read once a point instead of five times where `when` says so: among small leaves, or from 40 m, the softer edge can't be seen. */
export const once = (when: string) => { const c = ShaderChunk.shadowmap_pars_fragment, r = c.replace(/shadow = (\(\s*texture\( shadowMap[\s\S]*?\) \* 0\.2);/, `if (${when}) shadow = texture( shadowMap, shadowCoord.xyz ); else shadow = $1;`); if (r === c) throw new Error('three.js changed its shadow code: far shadows need a new way'); return r; };
