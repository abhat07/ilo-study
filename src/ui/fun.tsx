/** Visual flair: module themes, mastery rings, confetti, streaks. Kept out of the question content itself. */
import type { Module } from '../types';
import { createContext } from 'preact';

export const ModContext = createContext('');

export interface Theme {
  accent: string;
  accent2: string;
}

// Module colours come from the active palette (CSS variables), so they change with Settings → Look.
const THEMES: Record<string, Theme> = {
  AMB: { accent: 'var(--mod1a)', accent2: 'var(--mod1b)' },
  GEN: { accent: 'var(--mod2a)', accent2: 'var(--mod2b)' },
  BIP: { accent: 'var(--mod3a)', accent2: 'var(--mod3b)' },
};
const FALLBACK: Theme[] = [
  { accent: 'var(--mod3a)', accent2: 'var(--mod3b)' },
  { accent: 'var(--mod2a)', accent2: 'var(--mod2b)' },
  { accent: 'var(--mod1a)', accent2: 'var(--mod1b)' },
];

export function themeFor(m: Pick<Module, 'short'>): Theme {
  if (THEMES[m.short]) return THEMES[m.short];
  let h = 0;
  for (const c of m.short) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length];
}

/** The module accent darkened (or lightened in dark mode) so it holds 3:1 as a bar or ring on the card. */
export const accentStrong = (t: Theme) => `color-mix(in srgb, ${t.accent} 65%, var(--ink))`;

export function themeStyle(t: Theme): Record<string, string> {
  const a = t.accent;
  return { '--accent': a, '--accent-2': t.accent2, '--brand': a, '--brand-2': a, '--brand-3': a,
    '--brand-deep': a, '--brand-deeper': a, '--brand-soft': a, '--brand-hi': a, '--brand-tint': `color-mix(in srgb, ${a} 12%, transparent)`, '--brand-ink': '#fff', '--on-brand': '#fff', '--brand-rgb': t.accent === 'var(--mod1a)' ? 'var(--mod1a-rgb)' : 'var(--mod2a-rgb)', '--brand-3-rgb': t.accent === 'var(--mod1a)' ? 'var(--mod1a-rgb)' : 'var(--mod2a-rgb)', '--mark': `rgba(${t.accent === 'var(--mod1a)' ? 'var(--mod1a-rgb)' : 'var(--mod2a-rgb)'}, .3)` };
}

export function ModTag({ short }: { short: string }) {
  return short ? <span class="tag mod" style={themeStyle(themeFor({ short }))}>{short}</span> : null;
}

export function MasteryRing({ value, theme, size = 58 }: { value: number; theme: Theme; size?: number }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div class="ring" style={{ width: `${size}px`, height: `${size}px` }} aria-label={`Average mastery ${Math.round(value * 100)}%`}>
      <svg width={size} height={size}>
        <circle class="track" cx={size / 2} cy={size / 2} r={r} />
        <circle
          class="val"
          cx={size / 2}
          cy={size / 2}
          r={r}
          style={{ stroke: accentStrong(theme) }}
          stroke-dasharray={c}
          stroke-dashoffset={c * (1 - Math.max(0, Math.min(1, value)))}
        />
      </svg>
      <b>{Math.round(value * 100)}%</b>
    </div>
  );
}

function palette(): string[] {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string) => cs.getPropertyValue(n).trim();
  return [v('--brand'), v('--brand-2'), v('--brand-3'), v('--brand-hi'), v('--brand-deep')].filter(Boolean);
}

/** A short confetti burst from a point (or the centre-top of the screen). Respects reduced-motion via CSS. */
export function confetti(x = window.innerWidth / 2, y = window.innerHeight / 3, count = 36): void {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const host = document.createElement('div');
  host.className = 'confetti';
  host.style.left = `${x}px`;
  host.style.top = `${y}px`;
  const COLOURS = palette();
  for (let i = 0; i < Math.min(28, count); i++) {
    const p = document.createElement('i');
    const angle = Math.random() * Math.PI * 2;
    const dist = 80 + Math.random() * 160;
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist + 120}px`);
    p.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
    p.style.background = COLOURS[i % COLOURS.length];
    p.style.animationDelay = `${Math.random() * 80}ms`;
    if (i % 3 === 0) p.style.borderRadius = '50%';
    host.appendChild(p);
  }
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 1300);
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Up late';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

const PRAISE = ['Nailed it', 'Spot on', 'Yes!', 'Exactly right', 'Brilliant', 'Correct'];
export function praise(seed: number): string {
  return PRAISE[seed % PRAISE.length];
}

/** Small pop-up message at the top of the screen (level-ups, badges, XP). */
export function toast(html: string, ms = 2600): void {
  let host = document.querySelector<HTMLDivElement>('.toasts');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toasts';
    host.setAttribute('role', 'status');
    document.body.appendChild(host);
  }
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = html;
  host.appendChild(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}
