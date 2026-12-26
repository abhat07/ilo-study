// Day and moonlight: the sky, the one light that is sun or moon, the fill from the sky, and the haze that joins land to sky. Cloud, rain and ash dim and grey all of them together.
import * as THREE from 'three';
import { seaLight } from './brine';
import { lerp, smooth } from './motion';

const V3 = THREE.Vector3, C = (h: string) => new THREE.Color(h);
/** Haze is mixed in before the colour settings are applied. Three.js does it after, which would leave a seam between the land and the sky.
 * The air is clearer at the coast, so the sea keeps its colour far out.
 * The second part closes the view before 900 m, where drawing stops; nearer than 300 m it is next to nothing.
 * Three.js hands over the haze colour brightened for the screen, so it is paler than the sky. The bend was approved that way; only far off, and towards the coast where the open horizon would show a line, does the haze take the sky's own colour.
 * Only once: the dev server can run this file again after an edit. */
if (THREE.ShaderChunk.fog_fragment) THREE.ShaderChunk.tonemapping_fragment = `#ifdef USE_FOG
  float clear = mix( 1., .5, smoothstep( 380., 560., cameraPosition.x ) ), haze = 1. - exp( - clear * fogDensity * fogDensity * vFogDepth * vFogDepth - pow( vFogDepth / 560., 6. ) ); gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( fogColor, pow( fogColor, vec3( 2.2 ) ), max( smoothstep( 260., 620., vFogDepth ), smoothstep( 220., 520., cameraPosition.x ) ) ), haze );
#endif
${THREE.ShaderChunk.tonemapping_fragment}`;
THREE.ShaderChunk.fog_fragment = '';

interface Mood { to: THREE.Vector3; light: THREE.Color; power: number; fill: number; low: THREE.Color; mid: THREE.Color; high: THREE.Color; earth: THREE.Color; haze: number; cloud: THREE.Color; clouds: number; disc: number; stars: number; water: THREE.Color; brine: THREE.Color; shine: number }
/** `to` points at the light. The day sun matches the test viewer, where the animals' colours were approved. */
export const DAY: Mood = { to: new V3(-9, 17.2, 11).normalize(), light: C('#fff1dc'), power: 3.5, fill: 0.85, low: C('#a9bcc6'), mid: C('#86abc8'), high: C('#4a7fb5'), earth: C('#6b5f4c'), haze: 0.0019, cloud: C('#f4f1ea'), clouds: 1, disc: 1, stars: 0, water: C('#2f3626'), brine: C('#1d5360'), shine: 1 };
export const MOON: Mood = { to: new V3(13, 10, 2).normalize(), light: C('#b4cbf5'), power: 4.2, fill: 3.6, low: C('#283c55'), mid: C('#1d3450'), high: C('#0c1a30'), earth: C('#202b38'), haze: 0.0030, cloud: C('#5f7896'), clouds: 0.75, disc: 1, stars: 1, water: C('#0b1519'), brine: C('#0b2433'), shine: 1.6 };

const SKY = `
  uniform vec3 low, mid, high, cloud, to, glow; uniform float clouds, disc, stars, time, over, aurora, meteors; varying vec3 dir;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = 0., w = .5; for (int i = 0; i < 6; i++) { a += w * n(p); p = p * 2.03 + 17.; w *= .5; } return a; }
  void main(){
    vec3 d = normalize(dir); float y = max(d.y, 0.), s = max(dot(d, to), 0.);
    vec3 c = mix(low, mid, smoothstep(.0, .22, y)); c = mix(c, high, smoothstep(.12, .75, y)); c += glow * (pow(s, 6.) * .10 + pow(s, 60.) * .22);
    if (stars > 0. && d.y > 0.) { vec3 q = d * 210.; vec3 g = floor(q), f = fract(q) - .5; float r = h(g.xy + g.z * 7.3); c += stars * step(.9935, r) * smoothstep(.34, .05, length(f)) * (r - .993) * 260. * vec3(.8, .9, 1.) * smoothstep(.02, .3, y); }
    if (aurora * stars > 0. && d.y > 0.) { float a = atan(d.x, -d.z) * 2.6, fold = n(vec2(a * 1.3 + time * .02, time * .03)), foot = .008 + .05 * fold, ray = .45 + .55 * n(vec2(a * 16. + fold * 7., time * .22)), up = y - foot;
      c += aurora * stars * smoothstep(0., .02, up) * exp(-max(up, 0.) * 7.) * ray * smoothstep(.25, .6, n(vec2(a * .8 - time * .015, 4.))) * mix(vec3(.05, .62, .30), vec3(.30, .16, .52), smoothstep(.06, .26, up)) * .85; }
    if (meteors * stars > 0. && d.y > 0.) for (int i = 0; i < 2; i++) { float beat = time / 4.4 + float(i) * .5, id = floor(beat) + float(i) * 91., t = fract(beat) * 4.4; if (t < .9) {
      vec2 at = vec2(atan(d.x, -d.z), d.y), from = vec2(h(vec2(id, 1.)) * .9 - .45, .07 + .12 * h(vec2(id, 2.))), way = normalize(vec2(h(vec2(id, 3.)) < .5 ? -1. : 1., -.15 - .3 * h(vec2(id, 4.)))), q = at - from; float k = dot(q, way), head = t * .3, back = head - k;
      c += meteors * stars * vec3(1., .95, .84) * 2.6 * smoothstep(.0022, .0004, abs(q.x * way.y - q.y * way.x)) * step(0., back) * smoothstep(.13, 0., back) * step(0., k) * smoothstep(.9, .55, t); } }
    vec2 p = d.xz / (y + .16) * 1.15 + vec2(time * .004, 0.); float m = fbm(p * vec2(1., 1.7)), k = smoothstep(.47 - .45 * over, .78 - .34 * over, m) * clouds * smoothstep(.015, .20, y), lit = smoothstep(.75, .35, fbm(p * vec2(1., 1.7) + to.xz * .16));
    c = mix(c, cloud * mix(.62, 1.05, lit) + glow * pow(s, 10.) * .25, k * .85);
    float a = acos(min(1., dot(d, to))); c += glow * disc * smoothstep(.0215, .0190, a) * (1. - k * .7) * (stars > 0. ? 3.2 * (.78 + .22 * n(d.xy * 90.)) : 9.);
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
export class Sky {
  readonly light = new THREE.DirectionalLight(0xffffff, 1); readonly dome: THREE.Mesh; readonly water = { value: new THREE.Color() }; readonly brine = { value: new THREE.Color() }; readonly shine = { value: 1 }; night = 0; private want = 0; /** 0 clear, 1 cloud, 2 rain, 3 ash, as in extras.ts. */ weather = 0; private due = 0; private envs: THREE.Texture[];
  private u = { low: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, high: { value: new THREE.Color() }, cloud: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, to: { value: new V3() }, clouds: { value: 1 }, disc: { value: 1 }, stars: { value: 0 }, time: { value: 0 }, over: { value: 0 }, aurora: { value: 0 }, meteors: { value: 0 } };
  constructor(renderer: THREE.WebGLRenderer, private scene: THREE.Scene) {
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 dir; void main(){ dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }', fragmentShader: SKY }));
    this.dome.renderOrder = 2; /* last of the solid things, so clouds hidden by trees are never worked out */ this.dome.frustumCulled = false; const l = this.light; l.castShadow = true; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.03; l.shadow.radius = 2.2; l.shadow.mapSize.set(4096, 4096); scene.add(l, l.target); scene.fog = new THREE.FogExp2(0, 0.004);
    const gen = new THREE.PMREMGenerator(renderer); this.envs = [DAY, MOON].map((m) => { // what the sky and the ground around throw onto things
      this.paint(m, m, 0); this.u.disc.value = 0; const s = new THREE.Scene(), below = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12, 0, Math.PI * 2, Math.PI * 0.505, Math.PI / 2), new THREE.MeshBasicMaterial({ color: m.earth, side: THREE.BackSide, fog: false })); s.add(this.dome, below); const t = gen.fromScene(s, 0.02, 0.1, 1000).texture; s.remove(this.dome); return t; }); gen.dispose();
    scene.add(this.dome); this.set(0);
  }
  private paint(a: Mood, b: Mood, t: number) { const u = this.u; for (const k of ['low', 'mid', 'high', 'cloud'] as const) u[k].value.copy(a[k]).lerp(b[k], t); u.clouds.value = lerp(a.clouds, b.clouds, t); u.stars.value = lerp(a.stars, b.stars, t); u.disc.value = 1; const m = t < 0.5 ? a : b; u.to.value.copy(m.to); u.glow.value.copy(m.light); }
  /** 0 is day, 1 is moonlight. Halfway, the sun has faded out and the moon has not yet come up. */
  set(night: number) {
    this.night = this.want = night; const m = night < 0.5 ? DAY : MOON, up = smooth(0, 0.42, Math.abs(night - 0.5)); this.paint(DAY, MOON, smooth(0, 1, night)); this.u.disc.value = up; this.u.glow.value.multiplyScalar(up);
    this.light.color.copy(m.light); this.light.intensity = m.power * up; this.scene.environment = this.envs[night < 0.5 ? 0 : 1]; this.scene.environmentIntensity = m.fill * lerp(0.75, 1, up); const f = this.scene.fog as THREE.FogExp2; f.color.copy(this.u.low.value); f.density = lerp(DAY.haze, MOON.haze, night); this.water.value.copy(DAY.water).lerp(MOON.water, night); this.brine.value.copy(DAY.brine).lerp(MOON.brine, night); this.shine.value = m.shine * up; seaLight.value.setRGB(lerp(1, 0.10, night), lerp(1, 0.17, night), lerp(1, 0.27, night)).multiplyScalar(lerp(0.6, 1, up));
    const w = this.weather; this.u.over.value = 0; if (!w) return; // clear skies stay exactly as approved
    const grey = Math.min(1, w * 0.5), ash = smooth(2, 3, w), u = this.u, shade = (c: THREE.Color) => (night ? c.multiply(C('#ffffff').lerp(C('#3f5063'), smooth(0, 1, night))) : c); /* moonlit cloud is dark blue-grey */ this.u.over.value = lerp(grey, 0.8, ash);
    for (const [k, rain, dust, much] of [['low', '#a3adb1', '#a3988b', 0.85], ['mid', '#8f9ba1', '#8f857a', 0.85], ['high', '#7f8b92', '#7b736b', 0.8], ['cloud', '#a9b1b5', '#8d837a', 0.75]] as const) u[k].value.lerp(shade(C(rain).lerp(C(dust), ash)), grey * much);
    u.disc.value *= 1 - grey; u.stars.value *= 1 - grey; u.glow.value.multiplyScalar(1 - 0.8 * grey);
    this.light.intensity *= 1 - (night < 0.5 ? 0.5 : 0.25) * grey; this.light.color.lerp(C(ash > 0.5 ? '#e6cfb4' : '#dfe6ea').multiplyScalar(night < 0.5 ? 1 : 0.8), 0.6 * grey); this.scene.environmentIntensity *= 1 - 0.1 * grey; f.color.copy(u.low.value); f.density *= 1 + 0.12 * grey + 0.2 * ash; this.shine.value *= 1 - 0.6 * grey; seaLight.value.multiplyScalar(1 - 0.35 * grey);
  }
  /** Weather to change to, over a few seconds; `now` skips the change. */
  forecast(level: number, now = false) { this.due = level; if (now) { this.weather = level; const w = this.want; this.set(this.night); this.want = w; } }
  /** Lights in the night sky for a season (seasons.ts). */
  season(aurora: boolean, meteors: boolean) { this.u.aurora.value = +aurora; this.u.meteors.value = +meteors; }
  go(night: number) { this.want = night; }
  get towards() { return this.night < 0.5 ? DAY.to : MOON.to; }
  step(dt: number, eye: THREE.Vector3) { this.u.time.value += dt; this.dome.position.copy(eye); if (this.due !== this.weather) { const d = dt / 2.5; this.weather = Math.abs(this.due - this.weather) <= d ? this.due : this.weather + Math.sign(this.due - this.weather) * d; const w = this.want; this.set(this.night); this.want = w; } if (this.want !== this.night) { const w = this.want, d = Math.sign(w - this.night) * dt / 3.2; this.set(Math.abs(w - this.night) <= Math.abs(d) ? w : this.night + d); this.want = w; } }
}
