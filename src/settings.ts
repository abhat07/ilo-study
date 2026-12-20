import { isDemo } from './mode';
/**
 * Small device-only settings. Kept in localStorage so they can be read synchronously.
 * The API key is NEVER included in exports and never leaves the device except in the
 * request header sent to the model provider.
 */
const K = {
  apiKey: 'ilo.apiKey',
  cap: 'ilo.capGBP',
  notice: 'ilo.dataNoticeAcceptedAt',
  mock: 'ilo.mock',
  name: 'ilo.name',
  theme: 'ilo.theme',
  appearance: 'ilo.appearance', // also read by the inline script in index.html: keep both in sync
  wait: 'ilo.waitForComputer',
  intro: 'ilo.introDay',
  demoIntro: 'ilo.demoIntroDay',
};

export const THEMES = ['brass', 'clay', 'sage', 'tide', 'ember'] as const;
export type Appearance = 'system' | 'light' | 'dark';
export const APPEARANCES: Appearance[] = ['system', 'light', 'dark'];
/** The scheme to show for a choice, given whether the Mac is in dark mode. */
export const resolveScheme = (a: Appearance, systemDark: boolean): 'light' | 'dark' => (a === 'system' ? (systemDark ? 'dark' : 'light') : a);
export type ThemeName = (typeof THEMES)[number];

export const settings = {
  getApiKey(): string {
    return localStorage.getItem(K.apiKey) ?? '';
  },
  setApiKey(key: string): void {
    localStorage.setItem(K.apiKey, key.trim());
  },
  removeApiKey(): void {
    localStorage.removeItem(K.apiKey);
  },
  getCap(): number | null {
    const v = localStorage.getItem(K.cap);
    return v === null ? null : Number(v);
  },
  setCap(gbp: number): void {
    localStorage.setItem(K.cap, String(Math.max(0, gbp)));
  },
  /** Optional first name for the greeting. Stored only on this device. */
  getName(): string {
    return localStorage.getItem(K.name) ?? '';
  },
  setName(name: string): void {
    localStorage.setItem(K.name, name.trim().slice(0, 40));
  },
  getTheme(): ThemeName {
    const t = localStorage.getItem(K.theme) as ThemeName | null;
    return t && (THEMES as readonly string[]).includes(t) ? t : 'brass';
  },
  setTheme(t: ThemeName): void {
    localStorage.setItem(K.theme, t);
    applyTheme();
  },
  getAppearance(): Appearance {
    const a = localStorage.getItem(K.appearance) as Appearance | null;
    return a && APPEARANCES.includes(a) ? a : 'system';
  },
  setAppearance(a: Appearance): void {
    localStorage.setItem(K.appearance, a);
    applyTheme();
  },
  noticeAccepted(): boolean {
    return !!localStorage.getItem(K.notice);
  },
  acceptNotice(): void {
    localStorage.setItem(K.notice, new Date().toISOString());
  },
  /**
   * "Let my computer write lessons": lessons and new questions are left for the write-ahead script
   * (Claude Code on your computer, paid by your Claude subscription) instead of the API. On unless turned off;
   * always off in demo mode, where the fake AI writes everything.
   */
  waitForComputer(): boolean {
    return !this.mock() && localStorage.getItem(K.wait) !== '0';
  },
  setWaitForComputer(on: boolean): void {
    localStorage.setItem(K.wait, on ? '1' : '0');
  },
  /** The welcome appears once per local day; this flag is device-only. */
  introPlayedToday(): boolean {
    return localStorage.getItem(isDemo() ? K.demoIntro : K.intro) === new Date().toDateString();
  },
  markIntroPlayed(): void {
    localStorage.setItem(isDemo() ? K.demoIntro : K.intro, new Date().toDateString());
  },
  /** Development only: answers come from a local fake model so the app can be tested without an API key. */
  mock(): boolean {
    return isDemo() || (import.meta.env.DEV && localStorage.getItem(K.mock) === '1');
  },
  /** Settings that are safe to include in a backup file (no API key). */
  exportable(): Record<string, string | null> {
    return { cap: localStorage.getItem(K.cap), notice: localStorage.getItem(K.notice), name: localStorage.getItem(K.name), theme: localStorage.getItem(K.theme), wait: localStorage.getItem(K.wait) };
  },
  importExportable(v: Record<string, string | null>): void {
    if (v.cap != null) localStorage.setItem(K.cap, v.cap);
    if (v.notice != null) localStorage.setItem(K.notice, v.notice);
    if (v.name != null) localStorage.setItem(K.name, v.name);
    if (v.theme != null) localStorage.setItem(K.theme, v.theme);
    if (v.wait != null) localStorage.setItem(K.wait, v.wait);
  },
};

const darkQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
let watching = false;
/** Apply the chosen palette and light/dark scheme to <html>, and the browser UI colour. */
export function applyTheme(): void {
  const root = document.documentElement;
  root.dataset.theme = settings.getTheme();
  root.dataset.scheme = resolveScheme(settings.getAppearance(), !!darkQuery?.matches);
  if (darkQuery && !watching) {
    watching = true;
    darkQuery.addEventListener('change', () => { if (settings.getAppearance() === 'system') applyTheme(); });
  }
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg || '#070a14');
}

export function maskKey(key: string): string {
  if (!key) return '';
  return key.slice(0, 7) + '…' + key.slice(-4);
}
