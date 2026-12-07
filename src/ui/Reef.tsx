/** The reef tank (home screen and reef page) and the level-up creature picker. */
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { Coral, Creature, CreatureIcon, mix, rng } from '../reef/art';
import type { Organism } from '../reef/catalogue';
import { choosePick, offersFor, type ReefState } from '../reef/state';
import { REPAIR_GOAL } from '../engine/streak';
import { go } from './common';
import { toast } from './fun';
import { MotionChip } from './motion';
import { daysUntil } from '../reef/seasons';
import { Backdrop, Glows, SandDetail, Scenery } from './ReefScenery';
import { isNightAt } from '../reef/sun';
import { WEATHER, type Souvenir, type SouvenirKind } from '../reef/extras';
import { startSwim, type Kind, type Swim } from '../reef/swim';

const W = 480;
const f = (n: number) => n.toFixed(1);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

interface Placed { y: number; el: JSX.Element }

/** Sand creatures that stay in one spot. */
const ROOTED = new Set(['giant-clam', 'mushroom', 'garden-eels', 'moray']);

/** How a seabed creature lives: rooted or crawling, its habits (see src/reef/swim.ts), and its walking pace. Calm. */
function sandLife(org: Organism): { kind: Kind; f: string; v: number } {
  const d = org.draw;
  const fl: string[] = [];
  if (org.zone === 'plant' || ROOTED.has(org.id)) {
    if (d.kind === 'duster' || d.kind === 'xmasworm' || d.kind === 'gardeneels' || d.kind === 'clam') fl.push('hide');
    if (d.kind === 'seahorse') fl.push('sway');
    return { kind: 'fixed', f: fl.join(','), v: 0 };
  }
  let v = 4;
  switch (d.kind) {
    case 'fish': fl.push('hop'); if (org.id === 'watchman-goby') fl.push('hide'); v = 10; break;
    case 'crab': if (d.deco) fl.push('noflip'); else fl.push('hide', 'claws', 'ant'); v = 5; break;
    case 'lobster': fl.push('ant'); v = 3; break;
    case 'shrimp': fl.push('ant', ...(d.mantis ? ['strike'] : []), ...(d.claw ? ['claws'] : []), ...(org.id === 'pistol' ? ['snap'] : []), ...(org.id === 'cleaner-shrimp' ? ['cleaner'] : [])); break;
    case 'octopus': fl.push('octo', ...(d.rings ? ['rings'] : [])); break;
    case 'star': case 'urchin': fl.push('noflip', 'slow'); v = 1.2; break;
    case 'nudi': fl.push('slow', 'ant'); v = 1.5; break;
    default: fl.push('slow'); v = 1.2;
  }
  return { kind: 'crawl', f: fl.join(','), v };
}

/**
 * A swimmer, placed where it starts. src/reef/swim.ts then steers it (reading these data-* attributes): `v` is its
 * cruising speed, y0..y1 the depths it keeps to, and fish of one `group` with kind "school" shoal together.
 */
function Sw(p: { kind: Kind; org: Organism; group?: string; x: number; y: number; s: number; v: number; y0: number; y1: number; opacity?: number; f?: string; x0?: number; x1?: number; children: JSX.Element }) {
  const left = p.f?.includes('left');
  return (
    <g data-swim={p.kind} data-group={p.group ?? p.org.id} data-x={f(p.x)} data-y={f(p.y)} data-s={f(p.s)} data-v={f(p.v)} data-y0={f(p.y0)} data-y1={f(p.y1)}
      data-f={p.f} data-x0={p.x0} data-x1={p.x1} data-name={p.org.name} data-fact={p.org.fact}
      transform={`translate(${f(p.x)} ${f(p.y)}) scale(${f(left ? -p.s : p.s)} ${f(p.s)})`} opacity={p.opacity}>
      <g class="rf-flex">{p.children}</g>
    </g>
  );
}

/** Lay out everything in the tank. Positions come from each creature's id, so the reef looks the same every time. */
function scene(reef: ReefState, H: number) {
  const b = reef.game.streakInfo.bleach;
  const sandY = H - 34;
  const ground: Placed[] = [];
  const waterAll: JSX.Element[] = [];
  const far: JSX.Element[] = [];
  const mid: JSX.Element[] = [];
  const nightWater: JSX.Element[] = [];

  // corals: each module grows its own species in its own stretch of reef
  const M = Math.max(1, reef.modules.length);
  reef.modules.forEach((m, mi) => {
    const r = rng('coral:' + m.id);
    const x0 = (mi / M) * W + 14, x1 = ((mi + 1) / M) * W - 14;
    const n = Math.min(14, 1 + Math.floor(m.polyps / 6));
    for (let j = 0; j < n; j++) {
      const age = m.polyps - 6 * j;
      const s = clamp(0.32 + age * 0.045, 0.32, 1.25);
      const back = j % 2 === 1;
      const x = x0 + r() * (x1 - x0);
      const y = sandY + (back ? 1 + r() * 4 : 9 + r() * 9);
      ground.push({ y, el: <g transform={`translate(${f(x)} ${f(y)})`} class="rf-grow"><Coral sp={m.coral} s={s * (back ? 0.85 : 1)} seed={m.id + j} b={b} /></g> });
    }
  });

  const sandOnes: { org: Organism; size: number; r: () => number }[] = [];
  for (const o of reef.owned) {
    const org = o.org;
    const size = org.size ?? 1;
    if (org.source === 'school') {
      // one school per module, swimming together
      const r = rng('school:' + org.id);
      const n = Math.min(o.count, 30);
      const y = 45 + r() * (sandY - 110);
      const x = 60 + r() * (W - 120);
      const v = 11 + r() * 4;
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r());
        waterAll.push(<Sw kind="school" org={org} x={x + Math.cos(a) * d * (14 + n)} y={y + Math.sin(a) * d * (6 + n * 0.4)} s={0.7 * size} v={v} y0={25} y1={sandY - 30}><Creature org={org} /></Sw>);
      }
      continue;
    }
    for (let i = 0; i < Math.min(o.count, 4); i++) {
      const r = rng(org.id + '#' + i);
      const depth = 0.8 + r() * 0.35;
      // night creatures only come out after sunset, so they live in the night layer
      const water = org.source === 'night' ? nightWater : waterAll;
      switch (org.zone) {
        case 'swim': {
          const x = 30 + r() * (W - 60);
          const y = 35 + r() * (sandY - 75);
          // depth: the ones further back are smaller, slower, paler and swim behind the kelp and coral
          const back = org.source !== 'night' && depth < 0.92;
          const el = <Sw kind={org.draw.kind === 'shark' ? 'shark' : 'fish'} org={org} x={x} y={y} s={size * (back ? depth * 0.8 : depth)} v={(org.draw.kind === 'shark' ? 7 + r() * 2 : 9 + r() * 7) * (back ? 0.75 : 1)} y0={22} y1={sandY - 22} opacity={back ? 0.72 : undefined}><Creature org={org} /></Sw>;
          (back ? mid : water).push(el);
          break;
        }
        case 'drift': {
          const x = 30 + r() * (W - 100);
          const y = 30 + r() * (sandY * 0.45);
          water.push(<Sw kind="jelly" org={org} x={x} y={y} s={size * depth} v={2} y0={18} y1={sandY * 0.7} f="noflip"><Creature org={org} /></Sw>);
          break;
        }
        case 'big': {
          const y = 50 + r() * (sandY - 130);
          const d = org.draw;
          if (org.id === 'tasselled-wobbegong') {
            // rests on the sand most of the time
            water.push(<Sw kind="rest" org={org} x={40 + r() * (W - 120)} y={sandY + 2} s={size} v={6} y0={sandY - 70} y1={sandY + 2}><Creature org={org} /></Sw>);
            break;
          }
          const kind: Kind = d.kind === 'ray' ? 'ray' : d.kind === 'turtle' ? 'turtle' : d.kind === 'shark' && !d.whale ? 'shark' : 'giant';
          const v = { ray: 7, turtle: 6, shark: 7.5, giant: 4.5 }[kind as 'ray'] + r() * 1.5;
          const flags = [d.kind === 'ray' && d.manta ? 'manta' : '', org.id === 'dugong' ? 'graze' : ''].filter(Boolean).join(',');
          water.push(<Sw kind={kind} org={org} x={r() * W} y={y} s={size} v={v} y0={kind === 'turtle' ? 12 : 40} y1={kind === 'giant' && flags ? sandY - 8 : sandY - 45} f={flags}><Creature org={org} /></Sw>);
          break;
        }
        case 'far':
          far.push(<Sw kind="far" org={org} x={r() * W} y={48} s={size} v={4} y0={36} y1={62} opacity={0.28}><Creature org={org} /></Sw>);
          break;
        case 'sand':
        case 'plant': {
          sandOnes.push({ org, size, r });
          break;
        }
      }
    }
  }
  // sand creatures: evenly spaced slots along the seabed (shuffled, a little jitter), each crawling only within its slot
  const slotW = (W - 28) / Math.max(1, sandOnes.length);
  const order = sandOnes.map((_, k) => k).sort((a, c) => rng('slot:' + sandOnes[a].org.id + a)() - rng('slot:' + sandOnes[c].org.id + c)());
  order.forEach((k, slot) => {
          const { org, size, r } = sandOnes[k];
          const x = 14 + slotW * (slot + 0.5) + (r() - 0.5) * slotW * 0.4;
          const y = sandY + 6 + r() * 20;
          const s = 1.3 * size * (0.85 + r() * 0.25);
          const { kind, f: flags, v } = sandLife(org);
          ground.push({
            y,
            el: (
              <Sw kind={kind} org={org} x={x} y={y} s={s} v={v} y0={sandY + 6} y1={sandY + 26} x0={12} x1={W - 12} f={[flags, r() < 0.5 ? 'left' : 'right'].filter(Boolean).join(',')}>
                <Creature org={org} b={b} />
              </Sw>
            ),
          });
  });
  // souvenirs: one object on the sand per 10 finished sections
  const souv = reef.souvenirs.map((s) => {
    const r = rng('souvenir:' + s.n);
    return { s, x: 24 + r() * (W - 48), y: sandY + 12 + r() * 12, flip: r() < 0.5 };
  });
  ground.sort((p, q) => p.y - q.y);
  return { ground, water: waterAll, far, mid, sandY, nightWater, souv };
}

/** Small seabed objects left by finished sections (about 16 units across). */
function SouvenirArt({ kind }: { kind: SouvenirKind }) {
  const metal = '#a8a29e', wood = '#8b5a2b', gold = '#eab308';
  switch (kind) {
    case 'bottle': return <g><path d="M -7 2 Q -7 -3 -2 -3 L 4 -3 L 6 -5 L 9 -5 L 9 -1 L 6 -1 L 4 1 Q 4 5 -2 5 Q -7 5 -7 2 Z" fill="#6ee7b7" opacity="0.75" stroke="#065f46" stroke-width="0.5" /><rect x="-4" y="-1" width="5" height="3" fill="#fef3c7" /></g>;
    case 'anchor': return <g fill="none" stroke={metal} stroke-width="1.6" stroke-linecap="round"><path d="M 0 -9 L 0 5" /><path d="M -6 1 Q 0 9 6 1" /><path d="M -3 -6 L 3 -6" /><circle cx="0" cy="-10.5" r="1.6" /></g>;
    case 'amphora': return <g><path d="M -3 -9 L 3 -9 L 2 -6 Q 7 -3 5 3 Q 3 7 0 8 Q -3 7 -5 3 Q -7 -3 -2 -6 Z" fill="#c2410c" stroke="#7c2d12" stroke-width="0.5" transform="rotate(70)" /></g>;
    case 'chest': return <g><rect x="-8" y="-4" width="16" height="9" rx="1" fill={wood} stroke="#4a2c12" stroke-width="0.6" /><path d="M -8 -4 Q 0 -10 8 -4" fill={wood} stroke="#4a2c12" stroke-width="0.6" /><rect x="-1.5" y="-3" width="3" height="3" fill={gold} />{[-5, 0, 5].map((x) => <circle cx={x} cy="-5.5" r="1" fill={gold} />)}</g>;
    case 'compass': return <g><circle r="6" fill="#d6b56b" stroke="#78350f" stroke-width="0.6" /><circle r="4.5" fill="#fef3c7" /><path d="M 0 -4 L 1 0 L 0 4 L -1 0 Z" fill="#b91c1c" /></g>;
    case 'helmet': return <g><circle cy="-2" r="7" fill="#b45309" stroke="#78350f" stroke-width="0.6" /><circle cy="-2" r="3" fill="#0f172a" opacity="0.7" stroke="#d6b56b" /><rect x="-8" y="4" width="16" height="3" rx="1" fill="#92400e" /></g>;
    case 'bell': return <g><path d="M -6 4 Q -6 -6 0 -7 Q 6 -6 6 4 Z" fill="#ca8a04" stroke="#713f12" stroke-width="0.6" /><rect x="-7" y="4" width="14" height="1.6" fill="#a16207" /><circle cy="6.5" r="1.2" fill="#713f12" /></g>;
    case 'wheel': return <g fill="none" stroke={wood} stroke-width="1.4"><circle r="6" />{[0, 45, 90, 135].map((a) => <path d="M 0 -9 L 0 9" transform={`rotate(${a})`} />)}<circle r="1.5" fill={wood} /></g>;
  }
}

/** Night in the app follows the real sunset (rechecked every few minutes while the reef is on screen). */
function useNight(): boolean {
  const [night, setNight] = useState(() => isNightAt(Date.now()));
  useEffect(() => {
    const t = setInterval(() => setNight(isNightAt(Date.now())), 5 * 60_000);
    return () => clearInterval(t);
  }, []);
  return night;
}

/** `live` (the full-screen reef): click the water to drop food; hover a creature to see its name and a fact. */
export function ReefTank({ reef, H = 230, onClick, onSouvenir, night: forceNight, live }: { reef: ReefState; H?: number; onClick?: () => void; onSouvenir?: (s: Souvenir) => void; night?: boolean; live?: boolean }) {
  const si = reef.game.streakInfo;
  const streak = reef.game.streak;
  const b = si.bleach;
  const { ground, water, far, mid, sandY, nightWater, souv } = useMemo(() => scene(reef, H), [reef, H]);
  const svg = useRef<SVGSVGElement>(null);
  // keep the fish swimming through data refreshes; start again only when the swimmers themselves change
  const swim = useRef<{ sig: string; sim: Swim } | null>(null);
  useEffect(() => {
    const sig = [...svg.current!.querySelectorAll<SVGGElement>('[data-swim]')].map((e) => `${e.dataset.group}@${e.dataset.x},${e.dataset.y}`).join() + sandY;
    if (swim.current?.sig === sig) return;
    swim.current?.sim.stop();
    swim.current = { sig, sim: startSwim(svg.current!, W, sandY) };
  });
  useEffect(() => () => swim.current?.sim.stop(), []);
  const [tip, setTip] = useState<{ name: string; fact: string; x: number; y: number } | null>(null);
  const tankPoint = (e: MouseEvent) => {
    const m = svg.current?.getScreenCTM();
    return m ? new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()) : null;
  };
  const feed = (e: MouseEvent) => {
    const p = tankPoint(e);
    if (p && p.y < sandY - 6) swim.current?.sim.feed(p.x, p.y);
  };
  const hover = (e: PointerEvent) => {
    const p = tankPoint(e);
    const el = p && swim.current?.sim.at(p.x, p.y);
    setTip(el ? { name: el.dataset.name ?? '', fact: el.dataset.fact ?? '', x: e.clientX, y: e.clientY } : null);
  };
  const nightNow = useNight();
  const night = forceNight ?? nightNow;
  const wx = reef.weather.level;
  const id = `rf${H}`;
  const top = mix('#1b93c9', '#5f7d8c', b * 0.6);
  const bottom = mix('#0a4d78', '#3f5866', b * 0.6);
  const r = rng('fx');
  // seasonal events switch effects on whatever the streak
  const fx = new Set(reef.season.active.map((e) => e.effect));
  const rays = streak >= 3 || fx.has('exam');
  const gold = streak >= 30 || fx.has('exam');
  const spawn = streak >= 7 || fx.has('spawn');
  const glow = streak >= 14 || fx.has('glow') || fx.has('bursts');
  return (
    <>
    {live && tip && createPortal(<div class="reef-tip" style={{
      // beside the cursor, flipping to the other side near the right or bottom edge so it's never cut off
      ...(tip.x > innerWidth - 290 ? { right: `${innerWidth - tip.x + 14}px` } : { left: `${tip.x + 14}px` }),
      ...(tip.y > innerHeight * 0.6 ? { bottom: `${innerHeight - tip.y + 14}px` } : { top: `${tip.y + 14}px` }),
    }}><b>{tip.name}</b>{tip.fact && <span>{tip.fact}</span>}</div>, svg.current!.parentElement!)}
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" class={'reef-tank' + (onClick || live ? ' clickable' : '') + (night ? ' night' : '')} onClick={live ? feed : onClick}
      onPointerMove={live ? hover : undefined} onPointerLeave={live ? () => setTip(null) : undefined} role="img"
      aria-label={`Your reef: ${reef.polyps} polyps, ${reef.creatures} creatures, ${streak}-day streak${b > 0 ? ', bleaching' : ''}${night ? ', at night' : ''}${wx ? `, ${WEATHER[wx].toLowerCase()} (${reef.weather.due} reviews overdue)` : ''}`}>
      <defs>
        <linearGradient id={`${id}-w`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color={top} />
          <stop offset="1" stop-color={bottom} />
        </linearGradient>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffd54a" stop-opacity="0.28" />
          <stop offset="0.6" stop-color="#ffd54a" stop-opacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#e9d6a4" />
          <stop offset="1" stop-color="#c9ad74" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}-w)`} />
      <g class="rf-day">
        {rays && wx < 2 && (
          <g class="rf-rays" fill="#fff">
            {[40, 150, 260, 370].map((x, i) => <path d={`M ${x} 0 L ${x + 40} 0 L ${x + 110} ${sandY} L ${x + 50} ${sandY} Z`} opacity="0.06" style={{ animationDelay: `${-i * 1.7}s` }} />)}
          </g>
        )}
        {gold && <rect width={W} height={H} fill={`url(#${id}-g)`} />}
      </g>
      <Backdrop D={sandY} />
      {far}
      {mid}
      <Scenery D={sandY} kelp={reef.kelp ?? 0} has={new Set(reef.structures ?? [])} />
      {/* live rock */}
      <path d={`M 0 ${sandY + 6} Q 40 ${sandY - 22} 90 ${sandY - 6} Q 130 ${sandY - 30} 190 ${sandY - 4} Q 250 ${sandY - 18} 300 ${sandY} Q 360 ${sandY - 26} 420 ${sandY - 4} Q 455 ${sandY - 14} ${W} ${sandY} L ${W} ${H} L 0 ${H} Z`} fill="#4d4363" />
      <g fill="#c06c8f" opacity="0.55">
        {[[60, -10], [150, -14], [250, -8], [380, -12], [440, -6]].map(([x, dy]) => <ellipse cx={x} cy={sandY + dy} rx="12" ry="4" />)}
      </g>
      <path d={`M 0 ${sandY + 10} Q 80 ${sandY + 2} 160 ${sandY + 9} T 320 ${sandY + 8} T ${W} ${sandY + 6} L ${W} ${H} L 0 ${H} Z`} fill={`url(#${id}-s)`} />
      <SandDetail D={sandY} H={H} />
      {ground.map((p) => p.el)}
      {souv.map(({ s, x, y, flip }) => (
        <g key={s.n} transform={`translate(${f(x)} ${f(y)}) scale(${flip ? -1 : 1} 1)`} class={'rf-souvenir' + (onSouvenir ? ' tappable' : '')}
          onClick={onSouvenir ? (e) => { e.stopPropagation(); onSouvenir(s); } : undefined}>
          <title>{s.memory}</title>
          <SouvenirArt kind={s.kind} />
        </g>
      ))}
      {water}
      {/* night: the water darkens, the moon shows through the surface and glowing creatures come out */}
      <g class="rf-night">
        <rect width={W} height={H} fill="#020617" opacity="0.62" />
        <ellipse cx={W * 0.78} cy="-6" rx="46" ry="22" fill="#e0f2fe" opacity="0.12" />
        <g fill="#7ff9ff">
          {Array.from({ length: 40 }, () => <circle class="rf-twinkle" cx={f(r() * W)} cy={f(r() * sandY)} r={f(0.5 + r() * 0.8)} style={{ animationDelay: `${f(-r() * 4)}s` }} />)}
        </g>
        {nightWater}
        <Glows D={sandY} kelp={reef.kelp ?? 0} has={new Set(reef.structures ?? [])} />
      </g>
      {wx >= 1 && <rect width={W} height={H} fill="#3f6212" opacity={f(0.06 + wx * 0.05)} />}
      {wx >= 1 && (
        <g fill="#d9f99d" opacity="0.5">
          {Array.from({ length: 10 + wx * 10 }, () => <circle class="rf-drift" cx={f(r() * W)} cy={f(r() * sandY)} r={f(0.5 + r() * 0.9)} style={{ animationDelay: `${f(-r() * 6)}s` }} />)}
        </g>
      )}
      {wx >= 2 && (
        <g stroke="#e0f2fe" stroke-width="0.6" opacity="0.5">
          <path d={`M 0 6 Q 60 0 120 6 T 240 6 T 360 6 T ${W} 6`} fill="none" class="rf-surf" />
          {Array.from({ length: wx * 14 }, () => { const x = r() * W; return <path class="rf-rain" d={`M ${f(x)} 0 l -3 ${f(10 + r() * 10)}`} style={{ animationDelay: `${f(-r() * 1.2)}s` }} />; })}
        </g>
      )}
      {wx >= 3 && <rect class="rf-flash" width={W} height={H} fill="#f8fafc" opacity="0" />}
      {spawn && (
        <g fill="#ffd1e8">
          {Array.from({ length: fx.has('spawn') ? 46 : 14 }, () => <circle class="rf-rise" cx={f(20 + r() * (W - 40))} cy={sandY} r={f(0.8 + r() * 1.2)} style={{ animationDelay: `${f(-r() * 9)}s`, animationDuration: `${f(7 + r() * 5)}s` }} />)}
        </g>
      )}
      {glow && (
        <g fill="#7ff9ff">
          {Array.from({ length: fx.has('glow') ? 60 : 26 }, () => <circle class="rf-twinkle" cx={f(r() * W)} cy={f(r() * sandY)} r={f(0.6 + r() * 0.9)} style={{ animationDelay: `${f(-r() * 4)}s` }} />)}
        </g>
      )}
      {fx.has('bursts') && (
        <g>
          {[[90, 50, '#7ff9ff'], [250, 34, '#ffd1e8'], [390, 60, '#c4f1a0']].map(([cx, cy, c], k) => (
            <g key={k} fill={c as string}>
              {Array.from({ length: 12 }, (_, i) => {
                const a = (i / 12) * Math.PI * 2;
                return <circle class="rf-twinkle" cx={f(Number(cx) + Math.cos(a) * 16)} cy={f(Number(cy) + Math.sin(a) * 16)} r="1.3" style={{ animationDelay: `${f(-k * 0.9 - i * 0.05)}s` }} />;
              })}
            </g>
          ))}
        </g>
      )}
      <g fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="0.7">
        {[0, 1, 2, 3, 4].map((i) => <circle class="rf-bubble" cx={W - 30 + (i % 2) * 5} cy={sandY} r={1.2 + (i % 3)} style={{ animationDelay: `${-i * 1.3}s` }} />)}
      </g>
      {b > 0 && <rect width={W} height={H} fill="#e8e4da" opacity={f(b * 0.12)} />}
    </svg>
    </>
  );
}

/** Home screen: the reef at the top, with what it needs from you today. */
export function ReefCard({ reef }: { reef: ReefState }) {
  const [picking, setPicking] = useState(false);
  const [full, setFull] = useState(false);
  const g = reef.game;
  const si = g.streakInfo;
  return (
    <div class="reef-card">
      <div class="reef-wrap">
        {/* taller on a wide screen, where it fills the middle of the dashboard */}
        <ReefTank reef={reef} H={typeof matchMedia !== 'undefined' && matchMedia('(min-width: 1100px)').matches ? 430 : 250} onClick={() => go('/reef')} />
        <div class="reef-hud top">
          <span class="rchip" title="Every 50 XP lays down a polyp">🪸 {reef.polyps} polyps</span>
          <span class="rchip" title="Creatures living in your reef">🐠 {reef.creatures}</span>
          <span class="grow" />
          <span class="rchip" title={`${si.tier.name}: ${si.tier.desc}`}>🔥 {g.streak}</span>
          {si.freezes > 0 && <span class="rchip" title="Streak freezes: each one covers a missed day automatically">❄️ {si.freezes}</span>}
          <button class="rchip reef-expand" title="Full screen" aria-label="Show the reef full screen" onClick={() => setFull(true)}>⛶</button>
        </div>
        <div class="reef-hud bottom">
          <span class="rchip soft">{si.tier.name}{si.nextTier ? ` · ${si.nextTier.at - g.streak} day${si.nextTier.at - g.streak === 1 ? '' : 's'} to ${si.nextTier.name}` : ''}</span>
          <span class="grow" />
          <MotionChip />
        </div>
      </div>
      {reef.pending.length > 0 && (
        <button class="gift-btn" onClick={() => setPicking(true)}>🎁 Level up! Choose a new creature for your reef{reef.pending.length > 1 ? ` (${reef.pending.length} waiting)` : ''}</button>
      )}
      <ReefNotice reef={reef} />
      <SeasonNote reef={reef} />
      {picking && <PickModal reef={reef} onClose={() => setPicking(false)} />}
      {full && <FullReef reef={reef} onClose={() => setFull(false)} />}
    </div>
  );
}

/** A seasonal event on now (with progress towards its visitor), or one coming within a week. */
export function SeasonNote({ reef, full }: { reef: ReefState; full?: boolean }) {
  const now = Date.now();
  const { active, next, progress } = reef.season;
  const lines = active.map((ev) => {
    const p = progress.find((x) => x.ev.id === ev.id);
    const daysLeft = daysUntil(ev.to, now) + 1;
    return (
      <div key={ev.id} class="reef-note season">
        {ev.emoji} <b>{ev.name}</b>{full ? `: ${ev.desc}` : ''}{' '}
        {p?.earned
          ? <>The <b>{ev.visitor.name.toLowerCase()}</b> has joined your reef.</>
          : <>Reach your daily goal on {ev.need} day{ev.need === 1 ? '' : 's'} ({p?.goalDays ?? 0}/{ev.need}) in the next {daysLeft} day{daysLeft === 1 ? '' : 's'} and a rare <b>{ev.visitor.name.toLowerCase()}</b> joins your reef.</>}
      </div>
    );
  });
  if (!active.length && next && (full || daysUntil(next.from, now) <= 7)) {
    const n = daysUntil(next.from, now);
    lines.push(<div key="next" class="reef-note season soft">{next.emoji} Coming {n === 1 ? 'tomorrow' : `in ${n} days`}: <b>{next.name}</b>{full ? ` (${new Date(next.from).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}). ${next.desc}` : ''}</div>);
  }
  return lines.length ? <>{lines}</> : null;
}

/** The one thing the streak needs from you today, if anything. */
export function ReefNotice({ reef }: { reef: ReefState }) {
  const g = reef.game;
  const si = g.streakInfo;
  if (si.repair) {
    return (
      <div class="reef-note repair">
        🩹 Your <b>{si.repair.saved}-day streak</b> broke. Save it with a big day: answer <b>{REPAIR_GOAL}</b> questions today ({si.repair.done}/{REPAIR_GOAL}).
        <div class="bar thin"><span style={{ width: `${Math.min(100, (si.repair.done / REPAIR_GOAL) * 100)}%` }} /></div>
      </div>
    );
  }
  if (reef.weather.level >= 2) {
    return <div class="reef-note bleach">{reef.weather.level === 3 ? '⛈️' : '🌧️'} {WEATHER[reef.weather.level]} over your reef: {reef.weather.due} reviews are overdue. Clear them (any session) and the water clears.</div>;
  }
  if (si.bleach > 0) {
    return <div class="reef-note bleach">🤍 Your coral is bleaching after {si.missedInARow} missed day{si.missedInARow === 1 ? '' : 's'}. Answer anything today and the colour comes straight back.</div>;
  }
  if (!si.studiedToday && g.streak > 0) {
    return <div class="reef-note">🔥 Answer one question today to keep your {g.streak}-day streak{si.boostToday > 0 ? `, and reach your daily goal for +${Math.round(si.boostToday * 100)}% XP` : ''}.</div>;
  }
  if (si.studiedToday && si.boostToday > 0) {
    return <div class="reef-note ok">⚡ Streak boost: +{Math.round(si.boostToday * 100)}% XP today {g.goal.done >= g.goal.target ? `(+${g.boostXpToday} XP so far)` : `once you reach your daily goal (${g.goal.done}/${g.goal.target})`}.</div>;
  }
  return null;
}

export function PickModal({ reef, onClose }: { reef: ReefState; onClose: () => void }) {
  const level = reef.pending[0];
  const ownedPicks = new Set(reef.owned.filter((o) => o.org.source === 'pick').map((o) => o.org.id));
  const offers = level ? offersFor(level, ownedPicks) : [];
  const choose = async (o: Organism) => {
    await choosePick(level, o.id);
    toast(`✨ <b>${o.name}</b> moved into your reef`);
    if (reef.pending.length <= 1) onClose();
  };
  if (!level) return null;
  return (
    <div class="modal-back" onClick={onClose}>
      <div class="modal card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Choose a creature">
        <div class="row spread">
          <h2>🎁 Level {level}: choose a creature</h2>
          <button class="btn sm ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p class="small muted" style={{ marginTop: '0px' }}>It joins your reef for good. {reef.pending.length > 1 ? `${reef.pending.length - 1} more to choose after this.` : ''}</p>
        <div class="pick-grid">
          {offers.map((o) => (
            <button key={o.id + level} class="pick" onClick={() => void choose(o)}>
              <CreatureIcon org={o} size={96} />
              <b>{o.name}</b>
              <i class="small muted">{o.latin}</i>
              <span class="small">{o.fact}</span>
              {ownedPicks.has(o.id) && <span class="tag">you have one: adds another</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The reef sized to the window, so it fills it edge to edge. */
export const tankH = () => Math.round((480 * innerHeight) / Math.max(1, innerWidth));

/** Dashboard: the reef in true full screen (Esc, a click or ✕ returns). */
export function FullReef({ reef, onClose }: { reef: ReefState; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [showX, setShowX] = useState(false);
  const [H, setH] = useState(tankH());
  const close = () => { if (document.fullscreenElement === box.current) void document.exitFullscreen().catch(() => {}); onClose(); };
  useEffect(() => {
    void box.current?.requestFullscreen?.().catch(() => {});
    const off = () => { if (document.fullscreenElement !== box.current) onClose(); };
    const resize = () => setH(tankH());
    let hide = 0;
    const move = () => { setShowX(true); clearTimeout(hide); hide = window.setTimeout(() => setShowX(false), 1800); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('fullscreenchange', off);
    addEventListener('resize', resize);
    addEventListener('mousemove', move);
    addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('fullscreenchange', off);
      removeEventListener('resize', resize);
      removeEventListener('mousemove', move);
      removeEventListener('keydown', esc);
      clearTimeout(hide);
    };
  }, []);
  // on <body>, so no card's animation can trap it inside the tile
  return createPortal(
    <div class="full-reef" ref={box}>
      <ReefTank reef={reef} H={H} live />
      <button class={'full-reef-x' + (showX ? ' on' : '')} onClick={(e) => { e.stopPropagation(); close(); }} aria-label="Exit full screen">✕</button>
    </div>,
    document.body,
  );
}
