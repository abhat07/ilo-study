import { render, type ComponentChildren } from 'preact';
import { joinSubtopics } from './learn/points';
import { useEffect, useErrorBoundary, useState } from 'preact/hooks';
import { go, useRoute } from './ui/common';
import { hidesSidebar } from './ui/Sidebar';
import { registerSW } from 'virtual:pwa-register';
import './styles.css';
import { ensureModules, onDataChange } from './db';
import { NeuralHome } from './ui/NeuralHome';
import { ProgressPage } from './ui/Progress';
import { Settings } from './ui/Settings';
import { Upload } from './ui/Upload';
import { IloConfirm } from './ui/IloConfirm';
import { Session } from './ui/Session';
import { ModulePage } from './ui/ModulePage';
import { Learn } from './ui/Learn';
import { LectureEdit } from './ui/LectureEdit';
import { LecturePage } from './ui/LecturePage';
import { MapPage } from './ui/MapPage';
import { Boss } from './ui/Boss';
import { ReefPage } from './ui/ReefPage';
import { PlanPage } from './ui/PlanPage';
import { checkTarget } from './plan/target';
import { confetti, ModContext, themeFor, themeStyle, toast } from './ui/fun';
import { mapModule, scrubRemovedFiles } from './ingest/pipeline';
import { retireBadQuestions } from './engine/generate';
import { mendGaps } from './learn/sections';
import { relinkSplit } from './learn/split';
import { applyTheme } from './settings';
import { applyReefMotion } from './ui/motion';
import { startAutoSync } from './sync/sync';
import { DemoBanner, DemoGate } from './ui/Demo';
import { isDemo } from './mode';
import { isHomeRoute, setUpdate, updatePending } from './update';
import { Boot } from './ui/Boot';
import { Welcome } from './ui/Welcome';
import { sortedModules } from './reef/state';
import { useLive } from './ui/common';
import { Icon } from './ui/Icon';
import { CommandPalette } from './ui/CommandPalette';
import { Notepad } from './ui/Notepad';
// on Home and not mid-typing (e.g. the Add module form)
const safeToReload = () => isHomeRoute(location.hash) && !document.activeElement?.matches('input, textarea');

applyTheme();
void scrubRemovedFiles().finally(startAutoSync);
void retireBadQuestions().then(mendGaps).then(relinkSplit).catch(console.warn);

// Installed apps keep a cached copy. Check for a new version when the app is opened, every time it comes back
// to the foreground, and every 30 minutes. A new version applies only on Home (never mid-question); elsewhere a
// TopBar chip lets you reload when ready.
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    if (safeToReload()) return void updateSW(true);
    if (!updatePending()) {
      addEventListener('hashchange', () => safeToReload() && void updateSW(true));
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && safeToReload() && void updateSW(true));
    }
    setUpdate(() => void updateSW(true));
  },
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => reg.update().catch(() => {});
    setInterval(check, 30 * 60_000);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  },
});

document.body.dataset.stage = 'home';
if (isDemo()) document.body.classList.add('demo');
// New reef creatures from finished lectures (announced wherever you are)
addEventListener('reef-news', (e) => ((e as CustomEvent<string[]>).detail ?? []).forEach((m, i) => setTimeout(() => toast(m, 3200), 400 + i * 900)));
// Daily target: check after changes (debounced); celebrate the moment it's hit.
let targetTimer: ReturnType<typeof setTimeout> | undefined;
onDataChange(() => { clearTimeout(targetTimer); targetTimer = setTimeout(() => void checkTarget().catch(console.warn), 3000); });
setTimeout(() => void checkTarget().catch(console.warn), 5000);
addEventListener('target-hit', () => {
  toast('🎯 <b>Daily target hit!</b> +100 XP', 4200);
  confetti(window.innerWidth / 2, 160, 120);
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try { new Notification('🎯 Daily target hit!', { body: '+100 XP, and your target streak grows. Nice work.', icon: 'icon-192.png' }); } catch { /* some browsers only allow this from a service worker */ }
  }
});
// Ask the browser not to evict our data under storage pressure.
navigator.storage?.persist?.();

function Screen() {
  const route = useRoute();
  useEffect(() => {
    // Passages matched offline (no key at the time) are re-matched with AI. (Mixed-review questions are only
    // written when you start a mixed review and its pool is low, not in the background: lessons have their own.)
    ensureModules().then((mods) =>
      mods
        .filter((m) => m.iloStatus === 'confirmed')
        .forEach((m) => {
          mapModule(m.id, () => {}).catch(console.warn);
          joinSubtopics(m.id).catch(console.warn); // so today's count is by subtopic
        }),
    );
  }, []);
  const parts = route.split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'settings') return <Settings />;
  if (parts[0] === 'reef') return <ReefPage />;
  if (parts[0] === 'plan') return <PlanPage />;
  if (parts[0] === 'progress') return <ProgressPage />;
  if (parts[0] === 'hub' && ['today', 'knowledge', 'progress'].includes(parts[1] ?? '')) return <NeuralHome />;
  if (parts[0] === 'm' && parts[1]) {
    const id = parts[1];
    if (parts[2] === 'upload') return <Upload key={id} moduleId={id} />;
    if (parts[2] === 'ilos') return <IloConfirm key={id} moduleId={id} />;
    if (parts[2] === 'review') return <Session key={route} moduleId={id} review />;
    if (parts[2] === 'study') return <Session key={route} moduleId={id} />;
    if (parts[2] === 'lectures') return <LectureEdit key={id} moduleId={id} />;
    if (parts[2] === 'map') return <MapPage key={id} moduleId={id} />;
    if (parts[2] === 'l' && parts[3]) {
      if (parts[4] === 'page') return <LecturePage key={route} moduleId={id} lectureId={parts[3]} />;
      if (parts[4] === 'recap') return <Session key={route} moduleId={id} lectureId={parts[3]} />;
      if (parts[4] === 'boss') return <Boss key={route} moduleId={id} lectureId={parts[3]} />;
      return <Learn key={route} moduleId={id} lectureId={parts[3]} />;
    }
    return <ModulePage key={id} moduleId={id} />;
  }
  return <NeuralHome />;
}

function Safe({ children }: { children: ComponentChildren }) {
  const [err, reset] = useErrorBoundary((e) => console.error(e));
  // any route change (browser Back included) clears the crash screen
  useEffect(() => {
    if (!err) return;
    addEventListener('hashchange', reset);
    return () => removeEventListener('hashchange', reset);
  }, [err]);
  if (err) return (
    <div class="wrap"><div class="card">
      <p>Something went wrong.</p>
      <button class="btn" onClick={() => { go('/'); reset(); }}>Back to home</button>
    </div></div>
  );
  return <>{children}</>;
}

function App() {
  const [boot, setBoot] = useState(true);
  const [welcome, setWelcome] = useState(false);
  const [welcomeLeaving, setWelcomeLeaving] = useState(false);
  const route = useRoute();
  const mods = useLive(sortedModules);
  useEffect(() => { if (!boot && isHomeRoute(location.hash)) setWelcome(true); }, [boot]);
  const top = route.split('/')[1] ?? '';
  const modId = top === 'm' ? decodeURIComponent(route.split('/')[2] ?? '') : '';
  const mod = mods?.find((m) => m.id === modId);
  return (
    <>
      {boot && <Boot onDone={() => { setBoot(false); if (isHomeRoute(location.hash)) setWelcome(true); }} />}
      <div class="app cortex-app">
        <main class="app-main" style={mod ? themeStyle(themeFor(mod)) : undefined}>
          <DemoBanner />
          <DemoGate>
            {/* Home starts building as the welcome dissolves, so its load-in plays through the fade */}
            {!((boot || (welcome && !welcomeLeaving)) && isHomeRoute(route)) && <ModContext.Provider value={mod?.short ?? ''}><Safe><Screen /></Safe></ModContext.Provider>}
          </DemoGate>
        </main>
        {!hidesSidebar(route) && <nav class="cortex-dock" aria-label="Main navigation">
          <a href="#/" aria-label="Home" data-tooltip="Home" aria-current={isHomeRoute(route) ? 'page' : undefined}><Icon name="home" /></a>
          <a href="#/plan" aria-label="Plan" data-tooltip="Plan" aria-current={top === 'plan' ? 'page' : undefined}><Icon name="plan" /></a>
          <a href="#/reef/full" aria-label="Reef" data-tooltip="Reef" aria-current={top === 'reef' ? 'page' : undefined}><Icon name="reef" /></a>
          {mods?.map((module) => (
            <a key={module.id} style={themeStyle(themeFor(module))} href={`#/m/${encodeURIComponent(module.id)}`} aria-label={module.name}
              data-tooltip={module.name} aria-current={modId === module.id ? 'page' : undefined}>
              <Icon name="book" />
              <span class="dock-module-short">{module.short}</span>
            </a>
          ))}
          <button class="dock-search" aria-label="Search (Command K)" data-tooltip="Search · ⌘K"
            onClick={() => window.dispatchEvent(new Event('open-command-palette'))}>⌘K</button>
          <a href="#/settings" aria-label="Settings" data-tooltip="Settings" aria-current={top === 'settings' ? 'page' : undefined}><Icon name="gear" /></a>
        </nav>}
      </div>
      {welcome && !boot && isHomeRoute(route) && <Welcome onLeave={() => setWelcomeLeaving(true)} onDone={() => { setWelcome(false); setWelcomeLeaving(false); }} />}
      {!boot && !(welcome && isHomeRoute(route)) && <Notepad />}
      <CommandPalette />
    </>
  );
}

// Full screen: browsers only allow it after a click or key press, so the first one after opening switches the app
// to full screen (once per launch: leave with Esc and it stays out)
const goFull = () => {
  removeEventListener('pointerdown', goFull);
  removeEventListener('keydown', goFull);
  if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
};
addEventListener('pointerdown', goFull);
addEventListener('keydown', goFull);

applyReefMotion();
render(<App />, document.getElementById('app')!);
