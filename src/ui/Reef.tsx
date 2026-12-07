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

const W = 480;
const f = (n: number) => n.toFixed(1);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

interface Placed { y: number; el: JSX.Element }

/** Sand creatures that stay in one spot (they sway instead of crawling). */
const ROOTED = new Set(['giant-clam', 'mushroom', 'garden-eels']);

/**
 * A swimmer's loop: out along a wandering line through two waypoints at different depths, a short pause and a
 * smooth turn at the far end, then back by another route. It tilts nose-up or nose-down as it climbs or dives, and
 * (unless bob is off) wiggles a little as it swims. `dy` is how far up or down it may wander. Same every time (seeded).
 */
function Swimmer(p: { x: number; y: number; dx: number; dur: number; delay: number; scale: number; opacity?: number; children: JSX.Element; bob?: boolean; dy?: number; seed?: string }) {
  const r = rng('roam:' + (p.seed ?? `${p.x}:${p.y}`));
  const wy = p.dy ?? 22;
  const [y1, y2, y3] = [(r() - 0.5) * 2 * wy, (r() - 0.5) * 2 * wy, (r() - 0.5) * 2 * wy];
  // nose angle on each leg (a leg's horizontal travel, then its rise or fall)
  const tilt = (run: number, rise: number) => clamp((Math.atan2(rise, Math.abs(run)) * 180) / Math.PI, -18, 18);
  const vars = {
    '--dx': `${f(p.dx)}px`, '--y1': `${f(y1)}px`, '--y2': `${f(y2)}px`, '--y3': `${f(y3)}px`,
    '--t1': `${f(tilt(p.dx * 0.45, y1))}deg`, '--t2': `${f(tilt(p.dx * 0.55, y2 - y1))}deg`,
    '--t3': `${f(tilt(p.dx * 0.5, y3 - y2))}deg`, '--t4': `${f(tilt(p.dx * 0.5, -y3))}deg`,
  };
  const timing = { animationDuration: `${f(p.dur * 2)}s`, animationDelay: `${f(p.delay)}s` };
  return (
    <g transform={`translate(${f(p.x)} ${f(p.y)})`} opacity={p.opacity}>
      <g class="rf-roam" style={{ ...vars, ...timing }}>
        <g class="rf-face" style={timing}>
          <g class="rf-tilt" style={{ ...vars, ...timing }}>
            <g class={p.bob === false ? undefined : 'rf-wiggle'} style={{ animationDelay: `${f(p.delay / 3)}s`, animationDuration: `${f(0.9 + r() * 0.6)}s` }}>
              <g transform={`scale(${f(p.scale)})`}>{p.children}</g>
            </g>
          </g>
        </g>
      </g>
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
      const fish: JSX.Element[] = [];
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r());
        const fx = Math.cos(a) * d * (20 + n * 1.6), fy = Math.sin(a) * d * (9 + n * 0.5);
        fish.push(<g transform={`translate(${f(fx)} ${f(fy)})`}><g class="rf-bob" style={{ animationDelay: `${f(-r() * 3)}s` }}><g transform="scale(0.7)"><Creature org={org} /></g></g></g>);
      }
      const y = 45 + r() * (sandY - 110);
      const span = 120 + r() * 140;
      const x = 40 + r() * (W - 80 - span);
      waterAll.push(<Swimmer x={x} y={y} dx={span} dur={span / 9} delay={-r() * 30} scale={1} bob={false} dy={14} seed={org.id}>{<g>{fish}</g>}</Swimmer>);
      continue;
    }
    for (let i = 0; i < Math.min(o.count, 4); i++) {
      const r = rng(org.id + '#' + i);
      const depth = 0.8 + r() * 0.35;
      // night creatures only come out after sunset, so they live in the night layer
      const water = org.source === 'night' ? nightWater : waterAll;
      switch (org.zone) {
        case 'swim': {
          const span = 60 + r() * 170;
          const x = 15 + r() * (W - 30 - span);
          const y = 35 + r() * (sandY - 75);
          water.push(<Swimmer x={x} y={y} dx={span} dur={span / (5 + r() * 6)} delay={-r() * 40} scale={size * depth} dy={Math.min(30, y - 20, sandY - 30 - y)} seed={org.id + i}><Creature org={org} /></Swimmer>);
          break;
        }
        case 'drift': {
          const x = 30 + r() * (W - 100);
          const y = 30 + r() * (sandY * 0.45);
          water.push(
            <g transform={`translate(${f(x)} ${f(y)})`}>
              <g class="rf-swim" style={{ '--dx': `${f(30 + r() * 40)}px`, animationDuration: `${f(25 + r() * 20)}s`, animationDelay: `${f(-r() * 30)}s` }}>
                <g class="rf-drift" style={{ animationDelay: `${f(-r() * 6)}s` }}><g transform={`scale(${f(size * depth)})`}><Creature org={org} /></g></g>
              </g>
            </g>,
          );
          break;
        }
        case 'big': {
          const y = 50 + r() * (sandY - 130);
          water.push(<Swimmer x={-90} y={y} dx={W + 180} dur={55 + r() * 30} delay={-r() * 80} scale={size} bob={false} dy={18} seed={org.id + i}><Creature org={org} /></Swimmer>);
          break;
        }
        case 'far':
          far.push(<Swimmer x={-140} y={48} dx={W + 280} dur={140} delay={-r() * 140} scale={size} opacity={0.28} bob={false} dy={8} seed={org.id}><Creature org={org} /></Swimmer>);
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
          const sx = 1.3 * size * (0.85 + r() * 0.25) * (r() < 0.5 ? -1 : 1);
          const delay = -r() * 5;
          // plants and animals fixed to one spot sway; everything else on the sand creeps to and fro, towards the middle
          const sway = org.zone === 'plant' || ROOTED.has(org.id);
          const crawl = { '--dx': `${f((x < W / 2 ? 1 : -1) * Math.sign(sx) * Math.min(slotW * 0.3, 6 + r() * 12))}px`, animationDuration: `${f(9 + r() * 10)}s`, animationDelay: `${f(-r() * 20)}s` };
          ground.push({
            y,
            el: (
              <g transform={`translate(${f(x)} ${f(y)}) scale(${f(sx)} ${f(1.3 * size * 0.95)})`}>
                {sway ? (
                  <g class="rf-sway" style={{ animationDelay: `${f(delay)}s` }}><Creature org={org} b={b} /></g>
                ) : (
                  <g class="rf-swim" style={crawl}><g class="rf-bob" style={{ animationDelay: `${f(delay)}s` }}><Creature org={org} b={b} /></g></g>
                )}
              </g>
            ),
          });
  });
  // souvenirs: one object on the sand per 10 finished sections
  const souv = reef.souvenirs.map((s) => {
    const r = rng('souvenir:' + s.n);
    return { s, x: 24 + r() * (W - 48), y: sandY + 12 + r() * 12, flip: r() < 0.5 };
  });
  ground.sort((p, q) => p.y - q.y);
  return { ground, water: waterAll, far, sandY, nightWater, souv };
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

export function ReefTank({ reef, H = 230, onClick, onSouvenir, night: forceNight }: { reef: ReefState; H?: number; onClick?: () => void; onSouvenir?: (s: Souvenir) => void; night?: boolean }) {
  const si = reef.game.streakInfo;
  const streak = reef.game.streak;
  const b = si.bleach;
  const { ground, water, far, sandY, nightWater, souv } = useMemo(() => scene(reef, H), [reef, H]);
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
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" class={'reef-tank' + (onClick ? ' clickable' : '') + (night ? ' night' : '')} onClick={onClick} role="img"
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
    <div class="full-reef" ref={box} onClick={close}>
      <ReefTank reef={reef} H={H} />
      <button class={'full-reef-x' + (showX ? ' on' : '')} onClick={(e) => { e.stopPropagation(); close(); }} aria-label="Exit full screen">✕</button>
    </div>,
    document.body,
  );
}
