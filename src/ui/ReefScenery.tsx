/**
 * Reef scenery (see reef/structures.ts for what each piece is and how it's earned). Drawn in the tank's
 * coordinates: W = 480 wide, the seabed at `D` (sandY), the surface at y = 0. Layers, back to front:
 *   <Backdrop>  distant reef, light shafts, surface line          (free)
 *   <Scenery>   rock rise and ledge (free), kelp (grows), earned structures, zoned left to right:
 *               kelp · vents · wreck · sea whips · pinnacle · bommie · sponges · basalt · mangroves
 *   <SandDetail> ripples and seagrass                             (free)
 *   <Glows>     night only: vents, the wreck's lamp, moonlit kelp
 * The night overlay darkens everything drawn before it, which turns the structures into silhouettes.
 */
import { rng } from '../reef/art';

const W = 480;
const f = (n: number) => n.toFixed(1);

/** `warm` (0..1): sunrise or sunset, when the low sun slants the light shafts further. */
export function Backdrop({ D, warm = 0 }: { D: number; warm?: number }) {
  return (
    <g>
      {/* two faded layers of distant reef, for depth */}
      <path d={`M 0 ${f(D - 40)} Q 70 ${f(D - 95)} 140 ${f(D - 60)} Q 220 ${f(D - 110)} 300 ${f(D - 70)} Q 380 ${f(D - 120)} ${W} ${f(D - 60)} L ${W} ${D} L 0 ${D} Z`} fill="#0c5a80" opacity="0.22" />
      <path d={`M 0 ${f(D - 12)} Q 40 ${f(D - 50)} 90 ${f(D - 30)} Q 140 ${f(D - 70)} 200 ${f(D - 40)} Q 260 ${f(D - 62)} 320 ${f(D - 35)} Q 380 ${f(D - 80)} 430 ${f(D - 45)} Q 460 ${f(D - 55)} ${W} ${f(D - 30)} L ${W} ${D} L 0 ${D} Z`} fill="#0b4d6e" opacity="0.4" />
      {/* soft light shafts and the surface */}
      {/* still and faint: the brighter, moving rays come with a 3-day streak */}
      <g transform={`skewX(${f(-22 * warm)})`}>
        <g class="rf-shafts" fill="#fff" opacity={f(0.03 + 0.025 * warm)}>
          {[70, 210, 330].map((x) => <path d={`M ${x} 0 L ${x + 28} 0 L ${x + 90} ${D} L ${x + 46} ${D} Z`} />)}
        </g>
      </g>
      <rect width={W} height="5" fill="#e0f2fe" opacity="0.07" />
      <path class="rf-surf" d={`M 0 4 Q 30 1 60 4 T 120 4 T 180 4 T 240 4 T 300 4 T 360 4 T 420 4 T ${W} 4`} fill="none" stroke="#bae6fd" stroke-width="0.8" opacity="0.45" />
    </g>
  );
}

const kelpBase = (x: number, D: number) => D - 30 + x * 0.3; // on the rocky rise at the left edge

export function Scenery({ D, kelp, has }: { D: number; kelp: number; has: Set<string> }) {
  return (
    <g>
      {/* free terrain: a rocky rise on the cool (kelp) side and a ledge on the far side */}
      <path d={`M 0 ${f(D - 34)} Q 34 ${f(D - 42)} 72 ${f(D - 18)} Q 98 ${f(D - 4)} 128 ${f(D + 6)} L 0 ${f(D + 6)} Z`} fill="#3d3656" />
      <path d={`M 372 ${f(D + 6)} Q 396 ${f(D - 20)} 428 ${f(D - 26)} Q 456 ${f(D - 32)} ${W} ${f(D - 24)} L ${W} ${f(D + 6)} Z`} fill="#3d3656" />
      <Kelp D={D} k={kelp} />
      {has.has('vents') && <Vents D={D} />}
      {has.has('wreck') && <Wreck D={D} />}
      {has.has('seawhips') && <SeaWhips D={D} />}
      {has.has('pinnacle') && <Pinnacle D={D} />}
      {has.has('bommie') && <Bommie D={D} />}
      {has.has('sponges') && <Sponges D={D} />}
      {has.has('basalt') && <Basalt D={D} />}
      {has.has('mangroves') && <Mangroves D={D} />}
    </g>
  );
}

/** Giant kelp: short at first, growing with finished lectures, reaching the surface (and spreading a canopy) at the end. */
function Kelp({ D, k }: { D: number; k: number }) {
  const stalks = [10, 22, 34, 46, 58, 70];
  return (
    <g>
      {stalks.map((x, i) => {
        const base = kelpBase(x, D);
        const h = (base - 6) * (0.15 + 0.85 * k) * (1 - (i % 3) * 0.06);
        const top = base - h;
        const blades = Math.floor(h / 15);
        return (
          <g data-surge={3.5 - (i % 3) * 0.5}>
            <path d={`M ${x} ${f(base)} Q ${x + 7} ${f(base - h / 2)} ${x + 2} ${f(top)}`} stroke="#6b5d22" stroke-width="1.6" fill="none" />
            {Array.from({ length: blades }, (_, j) => {
              const y = base - (j + 1) * 15;
              const side = j % 2 ? 1 : -1;
              return (
                <g transform={`translate(${f(x + 3)} ${f(y)}) rotate(${side * 35})`}>
                  <ellipse cx={side * 5} cy="0" rx="6" ry="2" fill="#9a8a30" opacity="0.92" />
                  <circle cx={side * 0.5} cy="0" r="1.1" fill="#c2a83e" />
                </g>
              );
            })}
          </g>
        );
      })}
      {k >= 0.97 && (
        <g fill="#9a8a30" opacity="0.9">
          {Array.from({ length: 12 }, (_, i) => <ellipse cx={4 + i * 8} cy={f(5 + (i % 3))} rx="7" ry="2.2" />)}
        </g>
      )}
    </g>
  );
}

function Vents({ D }: { D: number }) {
  const chim: [number, number, number][] = [[98, 46, 8], [112, 64, 10], [126, 34, 7]];
  return (
    <g>
      {chim.map(([x, h, w]) => (
        <g>
          <path d={`M ${x - w} ${f(D + 4)} L ${x - w * 0.45} ${f(D + 4 - h)} L ${x + w * 0.45} ${f(D + 4 - h)} L ${x + w} ${f(D + 4)} Z`} fill="#2a2530" />
          <ellipse cx={x} cy={f(D + 4 - h)} rx={f(w * 0.5)} ry="1.6" fill="#47404f" />
          {[0, 1, 2].map((j) => <circle class="rf-rise" cx={x} cy={f(D + 2 - h)} r={f(2 + j)} fill="#1c1820" opacity="0.45" style={{ animationDelay: `${-j * 1.4 - x * 0.03}s`, animationDuration: '5s' }} />)}
        </g>
      ))}
      {/* giant tube worms at the foot of the chimneys */}
      {[90, 94, 104, 108, 120, 132].map((x, i) => (
        <g>
          <path d={`M ${x} ${f(D + 5)} L ${x + (i % 2 ? 1 : -1)} ${f(D - 5 - (i % 3) * 2)}`} stroke="#f1f5f9" stroke-width="1.6" />
          <circle cx={x + (i % 2 ? 1 : -1)} cy={f(D - 6 - (i % 3) * 2)} r="1.6" fill="#dc2626" />
        </g>
      ))}
    </g>
  );
}

function Wreck({ D }: { D: number }) {
  const mastTop = 2, yard = D * 0.22;
  return (
    <g>
      <path d={`M 196 ${f(D - 16)} L 190 ${mastTop}`} stroke="#6b4a2f" stroke-width="3" />
      <path d={`M 176 ${f(yard + 2)} L 205 ${f(yard - 1)}`} stroke="#6b4a2f" stroke-width="2" />
      <path d={`M 190 ${mastTop + 4} L 150 ${f(D - 14)}`} stroke="#a8a29e" stroke-width="0.6" opacity="0.6" />
      <path d={`M 138 ${f(D + 6)} L 150 ${f(D - 14)} L 228 ${f(D - 22)} L 238 ${f(D + 4)} Z`} fill="#5b3b26" />
      <path d={`M 150 ${f(D - 14)} L 228 ${f(D - 22)}`} stroke="#7a5236" stroke-width="1.4" />
      {[0, 1, 2].map((i) => <path d={`M 142 ${f(D - 4 + i * 3)} L 234 ${f(D - 12 + i * 3)}`} stroke="#4a2f1e" stroke-width="0.6" />)}
      {[168, 188, 208].map((x) => <circle cx={x} cy={f(D - 10 - (x - 150) * 0.08)} r="2.2" fill="#1e293b" />)}
      {[[160, -12, '#f472b6'], [214, -18, '#fbbf24'], [176, -8, '#a3e635']].map(([x, dy, c]) => <circle cx={x as number} cy={f(D + (dy as number))} r="2.4" fill={c as string} />)}
    </g>
  );
}

function SeaWhips({ D }: { D: number }) {
  const cols = ['#f97316', '#fb7185', '#facc15'];
  return (
    <g>
      {[240, 244, 249, 253, 257, 261, 265].map((x, i) => {
        const h = D * (0.4 + ((i * 37) % 23) / 100);
        return (
          <g data-surge="3">
            <path d={`M ${x} ${f(D + 4)} Q ${x + (i % 2 ? 6 : -6)} ${f(D - h / 2)} ${x + (i % 2 ? 2 : -3)} ${f(D - h)}`} stroke={cols[i % 3]} stroke-width="1.4" fill="none" />
          </g>
        );
      })}
      {/* sargassum drifting at the surface */}
      {[150, 228, 300, 356].map((x, i) => (
        <g transform={`translate(${x} ${6 + (i % 2) * 3})`}>
          {[[-6, 0], [-2, 2], [2, -1], [6, 1], [0, 3]].map(([dx, dy]) => <ellipse cx={dx} cy={dy} rx="3" ry="1.5" fill="#a16207" />)}
          {[[-4, 1], [3, 0], [0, 2]].map(([dx, dy]) => <circle cx={dx} cy={dy} r="1" fill="#ca8a04" />)}
        </g>
      ))}
    </g>
  );
}

function Pinnacle({ D }: { D: number }) {
  const top = D * 0.28;
  return (
    <g>
      <path d={`M 266 ${f(D + 6)} L 276 ${f(D * 0.62)} L 282 ${f(D * 0.42)} L 291 ${f(top)} L 297 ${f(D * 0.4)} L 304 ${f(D * 0.58)} L 318 ${f(D + 6)} Z`} fill="#4b4266" />
      <path d={`M 291 ${f(top)} L 297 ${f(D * 0.4)} L 304 ${f(D * 0.58)} L 318 ${f(D + 6)} L 302 ${f(D + 6)} L 295 ${f(D * 0.5)} Z`} fill="#62587f" />
      {[[278, 0.6, '#f472b6'], [300, 0.52, '#fbbf24'], [286, 0.45, '#a3e635'], [309, 0.75, '#38bdf8'], [272, 0.8, '#fb923c']].map(([x, t, c]) => <circle cx={x as number} cy={f(D * (t as number))} r="2.6" fill={c as string} />)}
    </g>
  );
}

function Bommie({ D }: { D: number }) {
  return (
    <g>
      {[[337, 10, 18, 12, '#c8855f'], [335, 30, 14, 11, '#d99a6c'], [338, 47, 10, 9, '#e8b07a']].map(([x, dy, rx, ry, c]) => (
        <ellipse cx={x as number} cy={f(D - (dy as number))} rx={rx as number} ry={ry as number} fill={c as string} />
      ))}
      {Array.from({ length: 14 }, (_, i) => <circle cx={f(325 + ((i * 41) % 26))} cy={f(D - 6 - ((i * 17) % 48))} r="0.9" fill="#fff7ed" opacity="0.6" />)}
    </g>
  );
}

function Sponges({ D }: { D: number }) {
  const tubes: [number, number, string][] = [[358, 30, '#b45309'], [368, 52, '#a16207'], [378, 40, '#7c3aed'], [388, 24, '#be123c']];
  return (
    <g>
      {tubes.map(([x, h, c]) => (
        <g>
          <rect x={x - 4} y={f(D + 2 - h)} width="8" height={h} rx="3" fill={c} />
          <ellipse cx={x} cy={f(D + 2 - h)} rx="3.2" ry="1.4" fill="#1c1917" opacity="0.5" />
        </g>
      ))}
    </g>
  );
}

function Basalt({ D }: { D: number }) {
  const cols: [number, number][] = [[398, 30], [406, 52], [414, 74], [422, 46], [430, 28]];
  return (
    <g>
      {cols.map(([x, h]) => (
        <g>
          <rect x={x - 4} y={f(D + 2 - h)} width="8" height={h} fill="#2f2a3d" stroke="#1f1b29" stroke-width="0.5" />
          <path d={`M ${x - 4} ${f(D + 2 - h)} L ${x - 2} ${f(D - h)} L ${x + 2} ${f(D - h)} L ${x + 4} ${f(D + 2 - h)} L ${x + 2} ${f(D + 4 - h)} L ${x - 2} ${f(D + 4 - h)} Z`} fill="#4a4459" />
        </g>
      ))}
    </g>
  );
}

function Mangroves({ D }: { D: number }) {
  return (
    <g>
      <rect x="430" y="-6" width="50" height="9" fill="#3b2616" />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const x = 436 + i * 8;
        const end = D * (0.3 + (i % 3) * 0.06);
        return <path d={`M ${x} 2 Q ${x - 12} ${f(end * 0.55)} ${x - 4 + (i % 2) * 3} ${f(end)}`} stroke="#4a3020" stroke-width="2.6" fill="none" />;
      })}
      {[[440, 0.2], [452, 0.26], [466, 0.18]].map(([x, t]) => <circle cx={x} cy={f(D * t)} r="1.4" fill="#e7e5e4" opacity="0.7" />)}
    </g>
  );
}

/** Free sand detail in front: ripples and a few patches of seagrass. */
export function SandDetail({ D, H }: { D: number; H: number }) {
  return (
    <g>
      <g stroke="#a8915c" stroke-width="0.7" fill="none" opacity="0.55">
        {[[150, 16], [210, 22], [260, 14], [320, 20], [180, 26], [300, 27]].map(([x, dy]) => dy < H - D ? <path d={`M ${x} ${f(D + dy)} q 6 -2 12 0 t 12 0`} /> : null)}
      </g>
      {[134, 296, 362].map((x, k) => (
        <g data-surge="7">
          {[0, 1, 2, 3, 4].map((i) => <path d={`M ${x + i * 2} ${f(D + 12)} q ${i % 2 ? 3 : -3} -6 ${i % 2 ? 1 : -1} ${f(-10 - (i % 3) * 3)}`} stroke="#4f8a3c" stroke-width="1.1" fill="none" />)}
        </g>
      ))}
    </g>
  );
}

/** Night only (drawn above the dark overlay): glowing vents, the wreck's lamp, moonlight on the kelp. */
export function Glows({ D, kelp, has }: { D: number; kelp: number; has: Set<string> }) {
  return (
    <g>
      {[10, 34, 58].map((x) => {
        const base = kelpBase(x, D);
        const top = base - (base - 6) * (0.15 + 0.85 * kelp);
        return <path d={`M ${x + 2} ${f(top)} L ${x + 4} ${f(top + 14)}`} stroke="#e0f2fe" stroke-width="0.8" opacity="0.35" />;
      })}
      {has.has('vents') && [[98, 46], [112, 64], [126, 34]].map(([x, h]) => <ellipse class="rf-twinkle" cx={x} cy={f(D + 3 - h)} rx="5" ry="3" fill="#fb923c" opacity="0.6" />)}
      {has.has('wreck') && <circle class="rf-twinkle" cx="226" cy={f(D - 26)} r="2.6" fill="#fde68a" />}
    </g>
  );
}

/**
 * Open water life far off in the haze (scenery, not creatures you've earned): now and then a distant shoal crosses
 * left to right, and a pair of larger fish comes back the other way, each with a long gap between passes.
 */
export function Midwater({ D }: { D: number }) {
  const r = rng('midwater');
  const fish = 'M -3 0 Q 0 -1.4 3 0 Q 0 1.4 -3 0 Z M -2.6 0 L -5 -1.4 L -5 1.4 Z';
  return (
    <g fill="#0a3a57" opacity="0.5">
      <g transform={`translate(0 ${f(D * 0.42)})`}>
        <g class="rf-mw-a">
          {Array.from({ length: 18 }, (_, i) => {
            const a = r() * Math.PI * 2, d = Math.sqrt(r());
            return <g transform={`translate(${f(Math.cos(a) * d * 24)} ${f(Math.sin(a) * d * 8)})`}><path class="rf-bob" d={fish} style={{ animationDelay: `${f(-r() * 3)}s` }} /></g>;
          })}
        </g>
      </g>
      <g transform={`translate(0 ${f(D * 0.28)})`}>
        <g class="rf-mw-b">
          <path d={fish} transform="scale(-2.6 2.6)" />
          <path d={fish} transform="translate(22 6) scale(-2.3 2.3)" />
        </g>
      </g>
    </g>
  );
}
