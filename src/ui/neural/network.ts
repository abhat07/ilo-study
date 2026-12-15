export interface NetworkHub {
  id: 'today' | 'knowledge' | 'progress';
  x: number;
  y: number;
  radius: number;
  color: string;
  title: string;
  value: string;
  subline: string;
  action: string;
  ring: number;
}

export interface NetworkOptions {
  reduced: boolean;
  activity: number;
  hero: HTMLElement;
  stage: HTMLElement;
  hint: HTMLElement;
  getPage: (hub: NetworkHub['id']) => HTMLElement | null;
  navigate: (hub: NetworkHub['id'] | null) => void;
  onFire?: (strength: number) => void;
}

export interface NeuralNetwork {
  update(hubs: NetworkHub[], activity?: number): void;
  loadIn(): Promise<void>;
  fire(id: NetworkHub['id'], strength?: number): void;
  spike(path: SVGPathElement, color: string, duration?: number, reverse?: boolean): Promise<void>;
  open(id: NetworkHub['id']): Promise<void>;
  close(): Promise<void>;
  destroy(): void;
}

const NS = 'http://www.w3.org/2000/svg';
const ease = 'cubic-bezier(.2,.8,.2,1)';
const smooth = 'cubic-bezier(.65,0,.35,1)';

interface HubNodes extends NetworkHub {
  group: SVGGElement;
  inner: SVGGElement;
  dendrites: SVGElement[];
  ringNode: SVGCircleElement;
  ringLength: number;
  textNodes: SVGTextElement[];
}

// mulberry32: the seed must live outside the returned function or every call gives the same number
const seeded = (initial: number) => {
  let seed = initial | 0;
  return () => {
  seed = seed + 0x6d2b79f5 | 0;
  let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
  value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
  return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
};

export function createNetwork(svg: SVGSVGElement, source: NetworkHub[], options: NetworkOptions): NeuralNetwork {
  const random = seeded(11);
  const hubs: HubNodes[] = [];
  const animations = new Set<Animation>();
  const timers = new Set<number>();
  const transientNodes = new Set<Element>();
  const ambientPulseNodes = new Set<Element>();
  const bodyNodes = new Set<HTMLElement>();
  const rafIds = new Set<number>();
  let busy = false;
  let current: HubNodes | null = null;
  let disposed = false;
  let eegBoost = 0;
  let eegTime = 0;
  let eegAmplitude = 1 + Math.min(6, Math.max(0, options.activity) / 5);
  let membrane: HTMLDivElement | null = null;
  let membraneAnimation: Animation | null = null;
  let openAnimations: Animation[] = [];
  let synapseSvg: SVGSVGElement | null = null;

  const element = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent: Element = svg): SVGElementTagNameMap[K] => {
    const node = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
    parent.append(node);
    return node;
  };
  const animate = (node: Element, frames: Keyframe[], timing: number | KeyframeAnimationOptions) => {
    const animation = (node as Element & { animate: (frames: Keyframe[], timing: number | KeyframeAnimationOptions) => Animation }).animate(frames, timing);
    animations.add(animation);
    animation.onfinish = () => animations.delete(animation);
    animation.oncancel = () => animations.delete(animation);
    return animation;
  };
  const later = (callback: () => void, delay: number) => {
    const timer = window.setTimeout(() => { timers.delete(timer); if (!disposed) callback(); }, delay);
    timers.add(timer);
    return timer;
  };
  const requestFrame = (callback: FrameRequestCallback) => {
    const id = requestAnimationFrame((time) => {
      rafIds.delete(id);
      if (!disposed) callback(time);
    });
    rafIds.add(id);
    return id;
  };
  const wait = (delay: number) => new Promise<void>((resolve) => later(resolve, delay));
  const hubFor = (id: NetworkHub['id']) => hubs.find((hub) => hub.id === id)!;

  function update(nextHubs: NetworkHub[], activity?: number) {
    if (activity !== undefined) eegAmplitude = 1 + Math.min(6, Math.max(0, activity) / 5);
    nextHubs.forEach((next) => {
      const hub = hubs.find((candidate) => candidate.id === next.id);
      if (!hub) return;
      Object.assign(hub, next);
      hub.group.setAttribute('aria-label', `${hub.title}: ${hub.value}, ${hub.subline}`);
      hub.textNodes.forEach((node, index) => { node.textContent = [hub.title, hub.value, hub.subline, hub.action][index]; });
      if (!busy) hub.ringNode.setAttribute('stroke-dasharray', `${hub.ringLength * Math.max(0, Math.min(1, hub.ring))} ${hub.ringLength}`);
    });
  }

  function build() {
    svg.replaceChildren();
    hubs.length = 0;
    const defs = element('defs', {});
    source.forEach((hub) => {
      const gradient = element('radialGradient', { id: `neural-gradient-${hub.id}` }, defs);
      element('stop', { offset: 0, 'stop-color': hub.color, 'stop-opacity': .55 }, gradient);
      element('stop', { offset: 1, 'stop-color': hub.color, 'stop-opacity': 0 }, gradient);
    });

    const field = element('g', { id: 'neural-field' });
    const points: { x: number; y: number }[] = [];
    for (let index = 0; index < 28; index++) {
      let x = 0;
      let y = 0;
      let tries = 0;
      do {
        x = 20 + random() * 960;
        y = 10 + random() * 540;
      } while (++tries < 200 && source.some((hub) => Math.hypot(hub.x - x, hub.y - y) < hub.radius + 70));
      points.push({ x, y });
    }
    points.forEach((point, index) => {
      for (let next = index + 1; next < points.length; next++) {
        const other = points[next];
        if (Math.hypot(other.x - point.x, other.y - point.y) >= 150) continue;
        const path = element('path', {
          class: 'neural-draw neural-field-link', pathLength: 1,
          d: `M${point.x} ${point.y} Q${(point.x + other.x) / 2 + (random() - .5) * 40} ${(point.y + other.y) / 2 + (random() - .5) * 40} ${other.x} ${other.y}`,
        }, field);
        if (random() < .35) addPulse(path, 1.6, 3 + random() * 4, random() * 4, field, '#9cc0ff', false, .55, true);
      }
      const neuron = element('g', { class: 'neural-small-neuron' }, field);
      for (let branch = 0; branch < 4; branch++) {
        const angle = random() * Math.PI * 2;
        const length = 10 + random() * 16;
        element('path', {
          class: 'neural-draw', pathLength: 1,
          d: `M${point.x} ${point.y} q${Math.cos(angle) * length * .6} ${Math.sin(angle) * length * .6 + 4} ${Math.cos(angle) * length} ${Math.sin(angle) * length}`,
        }, neuron);
      }
      element('circle', { cx: point.x, cy: point.y, r: 2.5 + random() * 2.5 }, neuron);
    });

    const axons = element('g', { id: 'neural-axons' });
    const pairs: [number, number][] = [[0, 1], [0, 2], [1, 2]];
    pairs.forEach(([fromIndex, toIndex], index) => {
      const from = source[fromIndex];
      const to = source[toIndex];
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const x1 = from.x + Math.cos(angle) * from.radius;
      const y1 = from.y + Math.sin(angle) * from.radius;
      const x2 = to.x - Math.cos(angle) * to.radius;
      const y2 = to.y - Math.sin(angle) * to.radius;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const nx = -(y2 - y1);
      const ny = x2 - x1;
      const length = Math.hypot(nx, ny);
      const bend = index === 2 ? 46 : -34;
      const d = `M${x1} ${y1} C${mx + nx / length * bend - (x2 - x1) * .2} ${my + ny / length * bend - (y2 - y1) * .2} ${mx - nx / length * bend * .6 + (x2 - x1) * .2} ${my - ny / length * bend * .6 + (y2 - y1) * .2} ${x2} ${y2}`;
      const gradient = element('linearGradient', { id: `neural-axon-gradient-${index}`, gradientUnits: 'userSpaceOnUse', x1, y1, x2, y2 }, defs);
      element('stop', { offset: 0, 'stop-color': from.color }, gradient);
      element('stop', { offset: 1, 'stop-color': to.color }, gradient);
      element('path', { class: 'neural-draw neural-axon-glow', pathLength: 1, d, stroke: `url(#neural-axon-gradient-${index})` }, axons);
      const path = element('path', { class: 'neural-draw neural-axon', pathLength: 1, d, stroke: `url(#neural-axon-gradient-${index})`, id: `neural-axon-${index}` }, axons);
      path.dataset.from = String(fromIndex);
      path.dataset.to = String(toIndex);
      const pathLength = path.getTotalLength();
      for (let t = .18; t < .9; t += .16) {
        const pointOnAxon = path.getPointAtLength(pathLength * t);
        element('circle', { class: 'neural-bead', cx: pointOnAxon.x, cy: pointOnAxon.y, r: 2.2, fill: from.color, opacity: 0 }, axons);
      }
    });

    source.forEach((hub) => {
      const group = element('g', { class: 'neural-hub', tabindex: 0, role: 'button', 'aria-label': `${hub.title}: ${hub.value}, ${hub.subline}` });
      const dendrites: SVGElement[] = [];
      for (let branch = 0; branch < 11; branch++) {
        const angle = branch / 11 * Math.PI * 2 + random() * .3 + hubs.length;
        const sx = hub.x + Math.cos(angle) * (hub.radius - 4);
        const sy = hub.y + Math.sin(angle) * (hub.radius - 4);
        const length = 40 + random() * 60;
        const bend = (random() - .5) * .9;
        const ex = sx + Math.cos(angle + bend) * length;
        const ey = sy + Math.sin(angle + bend) * length;
        dendrites.push(element('path', {
          class: 'neural-draw neural-dendrite', pathLength: 1, stroke: hub.color,
          d: `M${sx} ${sy} Q${sx + Math.cos(angle) * length * .55} ${sy + Math.sin(angle) * length * .55} ${ex} ${ey}`,
        }, group));
        const forkAngle = angle + bend + (random() < .5 ? .6 : -.6);
        const forkLength = 14 + random() * 22;
        dendrites.push(element('path', {
          class: 'neural-draw neural-dendrite', pathLength: 1, stroke: hub.color,
          d: `M${(sx + ex) / 2 + Math.cos(angle) * 8} ${(sy + ey) / 2 + Math.sin(angle) * 8} l${Math.cos(forkAngle) * forkLength} ${Math.sin(forkAngle) * forkLength}`,
        }, group));
        dendrites.push(element('circle', { class: 'neural-tip', cx: ex, cy: ey, r: 2, fill: hub.color, opacity: 0 }, group));
      }
      const inner = element('g', { class: 'neural-inner' }, group);
      element('circle', { class: 'neural-soma-glow', cx: hub.x, cy: hub.y, r: hub.radius * 1.6, fill: `url(#neural-gradient-${hub.id})` }, inner);
      element('circle', { class: 'neural-soma', cx: hub.x, cy: hub.y, r: hub.radius, stroke: hub.color }, inner);
      const ringRadius = hub.radius - 12;
      const ringLength = 2 * Math.PI * ringRadius;
      element('circle', { class: 'neural-track', cx: hub.x, cy: hub.y, r: ringRadius }, inner);
      const initialRing = options.reduced ? ringLength * hub.ring : 0;
      const ringNode = element('circle', { class: 'neural-ring', cx: hub.x, cy: hub.y, r: ringRadius, stroke: hub.color, 'stroke-dasharray': `${initialRing} ${ringLength}`, transform: `rotate(-90 ${hub.x} ${hub.y})` }, inner);
      const textNodes = [
        makeText(hub.title, 'neural-k', hub.x, hub.y - 30, inner),
        makeText(hub.value, 'neural-v', hub.x, hub.y + 6, inner),
        makeText(hub.subline, 'neural-s', hub.x, hub.y + 28, inner),
        makeText(hub.action, 'neural-go', hub.x, hub.y + 52, inner, hub.color),
      ];
      const instance: HubNodes = { ...hub, group, inner, dendrites, ringNode, ringLength, textNodes };
      hubs.push(instance);
      group.addEventListener('mouseenter', () => { if (!busy) fire(hub.id); });
      group.addEventListener('focus', () => { if (!busy) fire(hub.id); });
      group.addEventListener('click', () => { void open(hub.id); });
      group.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); void open(hub.id); }
      });
    });
  }

  function makeText(text: string, className: string, x: number, y: number, parent: Element, color?: string) {
    const node = element('text', { class: className, x, y, ...(color ? { fill: color } : {}) }, parent);
    node.textContent = text;
    return node;
  }

  function addPulse(path: SVGPathElement, radius: number, duration: number, delay: number, parent: Element, color: string, reverse: boolean, opacity = 1, persistent = false) {
    if (!path.id) path.id = `neural-pulse-path-${Math.random().toString(36).slice(2)}`;
    // no SVG blur filter here: re-blurring every moving pulse each frame is what made it stutter on Retina
    const pulse = element('circle', { r: radius, fill: color, opacity: 0 }, parent);
    transientNodes.add(pulse);
    if (persistent) ambientPulseNodes.add(pulse);
    const frames = Array.from({ length: 61 }, (_, index) => {
      const t = reverse ? 1 - index / 60 : index / 60;
      const point = path.getPointAtLength(path.getTotalLength() * t);
      const alpha = index < 6 ? opacity * index / 6 : index > 53 ? opacity * (60 - index) / 7 : opacity;
      return { transform: `translate(${point.x}px,${point.y}px)`, opacity: alpha };
    });
    const animation = animate(pulse, frames, { duration: duration * 1000, delay: delay * 1000, iterations: Infinity, easing: 'linear' });
    animation.oncancel = () => { animations.delete(animation); pulse.remove(); transientNodes.delete(pulse); ambientPulseNodes.delete(pulse); };
    return pulse;
  }

  function fire(id: NetworkHub['id'], strength = 1) {
    if (disposed) return;
    const hub = hubFor(id);
    options.onFire?.(strength);
    if (options.reduced) return;
    for (let index = 0; index < (strength > 1 ? 3 : 1); index++) {
      const flare = element('circle', { class: 'neural-fire', cx: hub.x, cy: hub.y, r: hub.radius, stroke: hub.color }, svg);
      transientNodes.add(flare);
      const animation = animate(flare, [
        { r: hub.radius, opacity: .9, strokeWidth: 3 },
        { r: hub.radius * (1.8 + index * .5), opacity: 0, strokeWidth: 1 },
      ], { duration: 700 + index * 200, delay: index * 120, easing: 'ease-out', fill: 'both' });
      animation.onfinish = () => { animations.delete(animation); flare.remove(); transientNodes.delete(flare); };
    }
    hub.dendrites.forEach((dendrite, index) => animate(dendrite, [
      { opacity: .45 }, { opacity: 1, strokeWidth: 2.6 }, { opacity: .45 },
    ], { duration: 600, delay: index * 6 }));
  }

  function spike(path: SVGPathElement, color: string, duration = 520, reverse = false) {
    const length = path.getTotalLength();
    const dot = element('g', {}, svg);
    transientNodes.add(dot);
    element('circle', { r: 10, fill: color, opacity: .18 }, dot);
    element('circle', { r: 4, fill: color }, dot);
    const frames = Array.from({ length: 21 }, (_, index) => {
      const t = reverse ? 1 - index / 20 : index / 20;
      const point = path.getPointAtLength(length * t);
      return { transform: `translate(${point.x}px,${point.y}px)` };
    });
    const animation = animate(dot, frames, { duration, easing: 'ease-in' });
    animation.onfinish = () => { animations.delete(animation); dot.remove(); transientNodes.delete(dot); };
    return animation.finished.then(() => undefined, () => undefined);
  }

  function somaPoint(hub: HubNodes): [number, number, number] {
    const matrix = svg.getScreenCTM();
    if (!matrix) return [innerWidth / 2, innerHeight / 2, hub.radius];
    const point = new DOMPoint(hub.x, hub.y).matrixTransform(matrix);
    const radius = hub.radius * Math.hypot(matrix.a, matrix.b);
    return [point.x, point.y, radius];
  }

  function ensureMembrane() {
    if (membrane) return membrane;
    membrane = document.createElement('div');
    membrane.className = 'neural-membrane';
    document.body.append(membrane);
    bodyNodes.add(membrane);
    return membrane;
  }

  function ensureSynapses() {
    if (synapseSvg) return synapseSvg;
    synapseSvg = document.createElementNS(NS, 'svg');
    synapseSvg.setAttribute('class', 'neural-synapses');
    synapseSvg.setAttribute('viewBox', `0 0 ${innerWidth} ${innerHeight}`);
    document.body.append(synapseSvg);
    bodyNodes.add(synapseSvg as unknown as HTMLElement);
    return synapseSvg;
  }

  function fireTraffic() {
    [[0, false], [1, false], [2, false], [0, true], [1, true], [2, true]].forEach(([index, reverse], order) => {
      const path = svg.querySelector<SVGPathElement>(`#neural-axon-${index}`);
      if (!path) return;
      const targetIndex = reverse ? Number(path.dataset.from) : Number(path.dataset.to);
      addPulse(path, reverse ? 3 : 4, reverse ? 3.4 : 2.6, order * .5, svg.querySelector('#neural-axons')!, hubs[targetIndex].color, !!reverse, 1, true);
    });
  }

  async function loadIn() {
    if (disposed || options.reduced) return;
    busy = true;
    const allDrawables = svg.querySelectorAll<SVGElement>('.neural-draw');
    allDrawables.forEach((node) => { node.style.strokeDashoffset = '1'; });
    hubs.forEach((hub) => { hub.inner.style.opacity = '0'; hub.textNodes.forEach((node) => { node.style.opacity = '0'; }); });
    heroEntrance(options.hero);
    later(() => countUp(options.hero), 700);

    hubs.forEach((hub, index) => {
      const nucleation = animate(hub.inner, [
        { opacity: 0, transform: 'scale(.2)' },
        { opacity: 1, transform: 'scale(1.08)', offset: .7 },
        { opacity: 1, transform: 'scale(1)' },
      ], { duration: 650, delay: 150 + index * 180, easing: ease, fill: 'forwards' });
      nucleation.onfinish = () => { hub.inner.style.opacity = '1'; nucleation.cancel(); };
      later(() => fire(hub.id, .5), 450 + index * 180);
      hub.dendrites.forEach((dendrite, branch) => {
        if (dendrite.tagName === 'circle') animate(dendrite, [{ opacity: 0 }, { opacity: .6 }], { duration: 300, delay: 800 + index * 120 + branch * 12, fill: 'forwards' });
        else animate(dendrite, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 700, delay: 500 + index * 120 + branch * 12, easing: 'ease-out', fill: 'forwards' });
      });
    });
    svg.querySelectorAll<SVGElement>('#neural-field .neural-draw').forEach((node, index) => animate(node, [
      { strokeDashoffset: 1 }, { strokeDashoffset: 0 },
    ], { duration: 900, delay: 300 + index % 40 * 25, easing: 'ease-out', fill: 'forwards' }));
    svg.querySelectorAll<SVGElement>('#neural-axons .neural-draw').forEach((node) => animate(node, [
      { strokeDashoffset: 1 }, { strokeDashoffset: 0 },
    ], { duration: 700, delay: 1000, easing: 'ease-in-out', fill: 'forwards' }));
    svg.querySelectorAll<SVGCircleElement>('.neural-bead').forEach((bead, index) => animate(bead, [
      { opacity: 0 }, { opacity: .5 },
    ], { duration: 300, delay: 1350 + index * 40, fill: 'forwards' }));

    await wait(1700);
    if (disposed) return;
    fire('today', 2);
    const paths = [0, 1].map((index) => svg.querySelector<SVGPathElement>(`#neural-axon-${index}`)!);
    await Promise.all(paths.map((path) => spike(path, hubs[0].color, 420)));
    fire('knowledge', 1.5);
    fire('progress', 1.5);
    hubs.forEach((hub, index) => {
      hub.textNodes.forEach((node, textIndex) => animate(node, [
        { opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' },
      ], { duration: 400, delay: index * 60 + textIndex * 70, easing: ease, fill: 'forwards' }));
      animate(hub.ringNode, [
        { strokeDasharray: `0 ${hub.ringLength}` },
        { strokeDasharray: `${hub.ringLength * hub.ring} ${hub.ringLength}` },
      ], { duration: 1100, delay: 200 + index * 80, easing: ease, fill: 'forwards' });
    });
    fireTraffic();
    await wait(500);
    busy = false;
  }

  async function synapse(card: HTMLElement, hub: HubNodes, x: number, y: number, delay: number) {
    await wait(delay);
    if (disposed || !synapseSvg) return;
    const bounds = card.getBoundingClientRect();
    const tx = Math.min(Math.max(x, bounds.left + 36), bounds.right - 36);
    const ty = y < bounds.top ? bounds.top : y > bounds.bottom ? bounds.bottom : bounds.top;
    card.dataset.contactX = String(tx - bounds.left);
    card.dataset.contactY = String(ty - bounds.top);
    const d = `M${x} ${y} C${x} ${y + (ty - y) * .55} ${tx} ${ty - (ty - y) * .45} ${tx} ${ty}`;
    const halo = element('path', { d, stroke: hub.color, 'stroke-width': 4, opacity: .08, pathLength: 1, class: 'neural-synapse-line' }, synapseSvg);
    const line = element('path', { d, stroke: hub.color, 'stroke-width': 1.2, opacity: .7, pathLength: 1, class: 'neural-synapse-line' }, synapseSvg);
    const length = line.getTotalLength();
    const tip = element('g', {}, synapseSvg);
    element('circle', { r: 6, fill: hub.color, opacity: .3 }, tip);
    element('circle', { r: 2.2, fill: '#fff' }, tip);
    const grow = { duration: 720, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'both' as FillMode };
    animate(line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], grow);
    animate(halo, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], grow);
    const along = Array.from({ length: 31 }, (_, index) => {
      const t = index / 30;
      const eased = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const point = line.getPointAtLength(length * eased);
      return { transform: `translate(${point.x}px,${point.y}px)` };
    });
    await animate(tip, along, { duration: 720, easing: 'linear', fill: 'both' }).finished.catch(() => {});
    if (disposed) return;
    animate(tip, [{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'both' });
    const bouton = element('g', { transform: `translate(${tx} ${ty})` }, synapseSvg);
    const haloNode = element('circle', { r: 12, fill: hub.color, opacity: 0 }, bouton);
    const core = element('circle', { r: 3.5, fill: hub.color }, bouton);
    animate(core, [{ transform: 'scale(0)' }, { transform: 'scale(1.5)', offset: .5 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out', fill: 'both' });
    animate(haloNode, [{ opacity: .45, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(1.8)' }], { duration: 700, easing: 'ease-out', fill: 'both' });
    vesicles(tx, ty, hub.color, ty === bounds.top ? Math.PI / 2 : -Math.PI / 2);
    const cx = tx - bounds.left;
    const cy = ty - bounds.top;
    const radius = Math.hypot(Math.max(cx, bounds.width - cx), Math.max(cy, bounds.height - cy));
    card.style.opacity = '';
    animate(card, [{ clipPath: `circle(0px at ${cx}px ${cy}px)` }, { clipPath: `circle(${radius}px at ${cx}px ${cy}px)` }], {
      duration: 820, delay: 60, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both',
    });
    animate(card, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 60, easing: 'ease-out', fill: 'both' });
    const flash = document.createElement('i');
    flash.className = 'neural-card-flash';
    flash.style.setProperty('--hub-color', hub.color);
    card.append(flash);
    animate(flash, [{ opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 0 }], { duration: 1300, delay: 120, easing: 'ease-out', fill: 'both' }).onfinish = () => flash.remove();
    [...card.children].filter((child) => child !== flash).forEach((child, index) => animate(child, [
      { opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' },
    ], { duration: 520, delay: 320 + index * 90, easing: ease, fill: 'both' }));
    await wait(650);
    const retract = { duration: 600, easing: 'cubic-bezier(.55,0,.45,1)', fill: 'both' as FillMode };
    animate(line, [{ strokeDashoffset: 0, opacity: .7 }, { strokeDashoffset: -1, opacity: 0 }], retract);
    animate(halo, [{ strokeDashoffset: 0, opacity: .08 }, { strokeDashoffset: -1, opacity: 0 }], retract);
    await animate(bouton, [{ opacity: 1 }, { opacity: 0 }], { duration: 500, delay: 200, fill: 'both' }).finished.catch(() => {});
    line.remove(); halo.remove(); tip.remove(); bouton.remove();
  }

  function vesicles(x: number, y: number, color: string, direction: number) {
    for (let index = 0; index < 8; index++) {
      const vesicle = document.createElement('i');
      vesicle.className = 'neural-vesicle';
      const size = 2 + random() * 2.5;
      Object.assign(vesicle.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px`, background: color });
      document.body.append(vesicle);
      bodyNodes.add(vesicle);
      const angle = direction + (random() - .5) * 2.2;
      const distance = 12 + random() * 26;
      const animation = animate(vesicle, [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: `translate(${Math.cos(angle) * distance}px,${Math.sin(angle) * distance}px) scale(.3)`, opacity: 0 },
      ], { duration: 520 + random() * 380, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'both' });
      animation.onfinish = () => { animations.delete(animation); vesicle.remove(); bodyNodes.delete(vesicle); };
    }
  }

  async function open(id: NetworkHub['id']) {
    if (disposed || current || busy) return;
    if (options.reduced) {
      options.navigate(id);
      return;
    }
    busy = true;
    const hub = hubFor(id);
    current = hub;
    const [px, py, radius] = somaPoint(hub);
    options.hint.style.opacity = '0';
    const axonPaths = [...svg.querySelectorAll<SVGPathElement>('#neural-axons .neural-axon')];
    axonPaths.forEach((path) => {
      const from = hubs[Number(path.dataset.from)];
      const to = hubs[Number(path.dataset.to)];
      if (to === hub) void spike(path, from.color, 560);
      else if (from === hub) void spike(path, to.color, 560, true);
    });
    hubs.filter((other) => other !== hub).forEach((other) => fire(other.id, .8));
    const recede = { duration: 900, delay: 150, easing: smooth, fill: 'both' as FillMode };
    openAnimations = [
      animate(options.stage, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.05)', opacity: .25 }], recede),
      animate(options.hero, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-12px)', opacity: 0 }], { ...recede, duration: 600 }),
      ...hubs.filter((other) => other !== hub).map((other) => animate(other.group, [{ opacity: 1 }, { opacity: .2 }], recede)),
      animate(hub.inner, [{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }], { duration: 700, delay: 300, easing: smooth, fill: 'both' }),
    ];
    await wait(520);
    if (disposed) return;
    fire(hub.id, 2.5);
    await wait(100);
    const maxRadius = Math.hypot(Math.max(px, innerWidth - px), Math.max(py, innerHeight - py));
    const membraneNode = ensureMembrane();
    Object.assign(membraneNode.style, { left: `${px - radius}px`, top: `${py - radius}px`, width: `${radius * 2}px`, height: `${radius * 2}px` });
    membraneNode.style.setProperty('--hub-color', hub.color);
    membraneAnimation = animate(membraneNode, [
      { transform: 'scale(1)', opacity: 0 },
      { transform: 'scale(1.08)', opacity: 1, offset: .1 },
      { transform: `scale(${maxRadius / radius * 1.08})`, opacity: 1 },
    ], { duration: 1000, easing: smooth, fill: 'both' });
    await wait(530);
    if (disposed) return;
    options.navigate(id);
    let page: HTMLElement | null = null;
    for (let attempt = 0; attempt < 20 && !page && !disposed; attempt++) {
      await wait(25);
      page = options.getPage(id);
    }
    if (!page || disposed) return;
    page.style.setProperty('--hub-color', hub.color);
    page.style.setProperty('--px', `${px}px`);
    page.style.setProperty('--py', `${py}px`);
    page.classList.add('open');
    animate(page, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out', fill: 'both' });
    // the page's own layer sits behind the cards, so lines show only in the gaps, never across card text
    const own = page.querySelector<SVGSVGElement>('svg.neural-synapses');
    if (own) {
      own.setAttribute('viewBox', `0 0 ${innerWidth} ${innerHeight}`);
      synapseSvg = own;
    }
    const synapses = own ?? ensureSynapses();
    synapses.replaceChildren();
    const cards = [...page.querySelectorAll<HTMLElement>('.neural-card')];
    cards.forEach((card) => { card.style.opacity = '0'; });
    const tag = page.querySelector<HTMLElement>('.neural-page-top i');
    const tagBounds = tag?.getBoundingClientRect();
    const originX = tagBounds ? tagBounds.left + tagBounds.width / 2 : px;
    const originY = tagBounds ? tagBounds.top + tagBounds.height / 2 : py;
    if (tag) animate(tag, [{ transform: 'scale(3)', boxShadow: `0 0 40px ${hub.color}` }, { transform: 'scale(1)' }], { duration: 700, easing: ease });
    await Promise.all(cards.map((card, index) => synapse(card, hub, originX, originY, 260 + index * 160)));
    busy = false;
  }

  async function close() {
    if (disposed || busy) return;
    if (options.reduced) {
      options.navigate(null);
      return;
    }
    if (!current) return;
    busy = true;
    const hub = current;
    const page = options.getPage(hub.id);
    if (page) {
      const cards = [...page.querySelectorAll<HTMLElement>('.neural-card')].reverse();
      await Promise.all(cards.map((card, index) => {
        const bounds = card.getBoundingClientRect();
        const x = Number(card.dataset.contactX) || 30;
        const y = Number(card.dataset.contactY) || 0;
        const radius = Math.hypot(Math.max(x, bounds.width - x), Math.max(y, bounds.height - y));
        card.getAnimations().forEach((animation) => animation.cancel());
        [...card.children].forEach((child) => child.getAnimations().forEach((animation) => animation.cancel()));
        return animate(card, [
          { clipPath: `circle(${radius}px at ${x}px ${y}px)`, opacity: 1 },
          { clipPath: `circle(0px at ${x}px ${y}px)`, opacity: .4 },
        ], { duration: 480, delay: index * 70, easing: 'cubic-bezier(.6,0,.4,1)', fill: 'both' }).finished.catch(() => {});
      }));
      await animate(page, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'both' }).finished.catch(() => {});
    }
    options.navigate(null);
    const membraneAnim = membraneAnimation;
    if (membraneAnim) { membraneAnim.updatePlaybackRate(1.25); membraneAnim.reverse(); }
    openAnimations.forEach((animation) => { animation.updatePlaybackRate(1.1); animation.reverse(); });
    if (membraneAnim) await membraneAnim.finished.catch(() => {});
    membraneAnim?.cancel();
    openAnimations.forEach((animation) => animation.cancel());
    openAnimations = [];
    membrane?.remove();
    membrane = null;
    // the page's own layer belongs to Preact: empty it, only remove the fallback layer this engine added to body
    if (synapseSvg?.parentNode === document.body) synapseSvg.remove();
    else synapseSvg?.replaceChildren();
    if (synapseSvg) bodyNodes.delete(synapseSvg as unknown as HTMLElement);
    synapseSvg = null;
    transientNodes.forEach((node) => { if (!ambientPulseNodes.has(node)) node.remove(); });
    transientNodes.clear();
    ambientPulseNodes.forEach((node) => transientNodes.add(node));
    fire(hub.id, 1.5);
    options.hint.style.opacity = '1';
    current = null;
    busy = false;
  }

  function renderEegFrame() {
    if (disposed) return;
    eegTime += .045;
    eegBoost *= .96;
    const path = options.hero.querySelector<SVGPathElement>('.neural-eeg path');
    if (path) {
      let d = '';
      for (let x = 0; x <= 360; x += 3) {
        const ratio = x / 360;
        const y = 17 + Math.sin(x * .09 + eegTime * 3) * 3 * eegAmplitude + Math.sin(x * .23 - eegTime * 5) * 2 * eegAmplitude
          + Math.sin(x * .55 + eegTime * 9) * (1 + eegBoost * 8) * Math.exp(-Math.pow((ratio - .75) * 4, 2));
        d += `${x ? 'L' : 'M'}${x} ${y.toFixed(1)}`;
      }
      path.setAttribute('d', d);
    }
    requestFrame(renderEegFrame);
  }

  /** The header writes itself on: date and greeting wipe in left to right, the summary rises, the brainwave
   *  draws across, then the exam pills, readouts and chips slide in one by one and the exam rings fill.
   *  Only clip-path, transform and opacity move, so it stays smooth. */
  function heroEntrance(hero: HTMLElement) {
    const wipe = (node: Element | null, delay: number, duration = 900) => node && animate(node, [
      { clipPath: 'inset(-20% 100% -20% 0)', transform: 'translateX(-10px)', opacity: .2 },
      { clipPath: 'inset(-20% 0% -20% 0)', transform: 'none', opacity: 1 },
    ], { duration, delay, easing: ease, fill: 'both' });
    wipe(hero.querySelector('.neural-stamp'), 150, 700);
    wipe(hero.querySelector('h1'), 300, 1100);
    const summary = hero.querySelector('.neural-summary');
    if (summary) animate(summary, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: 750, easing: ease, fill: 'both' });
    wipe(hero.querySelector('.neural-eeg'), 950, 1300);
    const right = hero.querySelectorAll<HTMLElement>('.neural-exam, .neural-readouts > *, .neural-hero-chips > *');
    right.forEach((node, index) => animate(node, [
      { opacity: 0, transform: 'translateX(26px) scale(.96)' },
      { opacity: 1, transform: 'none' },
    ], { duration: 650, delay: 600 + index * 90, easing: ease, fill: 'both' }));
    hero.querySelectorAll<SVGCircleElement>('.neural-exam circle:not(.track)').forEach((ring, index) => {
      const target = ring.getAttribute('stroke-dasharray') ?? '';
      const total = target.split(' ')[1] ?? '0';
      animate(ring, [{ strokeDasharray: `0 ${total}` }, { strokeDasharray: target }], { duration: 1200, delay: 900 + index * 120, easing: ease, fill: 'backwards' });
    });
  }

  function countUp(root: HTMLElement) {
    root.querySelectorAll<HTMLElement>('[data-count]').forEach((node) => {
      const value = Number(node.dataset.count ?? 0);
      const suffix = node.dataset.suffix ?? '';
      if (options.reduced) {
        node.textContent = `${value}${suffix}`;
        return;
      }
      const start = performance.now();
      const step = (now: number) => {
        if (disposed) return;
        const progress = Math.min(1, (now - start) / 900);
        const eased = 1 - Math.pow(1 - progress, 3);
        node.textContent = `${Math.round(value * eased)}${suffix}`;
        if (progress < 1) requestAnimationFrame(step);
      };
      requestFrame(step);
    });
  }

  function destroy() {
    if (disposed) return;
    disposed = true;
    rafIds.forEach(cancelAnimationFrame);
    rafIds.clear();
    timers.forEach(clearTimeout);
    timers.clear();
    animations.forEach((animation) => animation.cancel());
    animations.clear();
    transientNodes.forEach((node) => node.remove());
    transientNodes.clear();
    ambientPulseNodes.clear();
    bodyNodes.forEach((node) => node.remove());
    bodyNodes.clear();
    svg.replaceChildren();
  }

  build();
  if (!options.reduced) requestFrame(renderEegFrame);
  if (options.reduced || location.hash.startsWith('#/hub/')) countUp(options.hero);
  return { update, loadIn, fire, spike, open, close, destroy };
}
