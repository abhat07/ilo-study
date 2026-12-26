import { sortedModules } from '../db';
import { useLive } from './common';
import { Icon, type IconName } from './Icon';
import { themeFor, themeStyle } from './fun';

/** Study routes that take the whole window (the back button is how you leave): no sidebar there. */
export const hidesSidebar = (route: string): boolean => {
  if (/^\/m\/[^/]+\/(review|study)(?:\/|$)/.test(route)) return true;
  if (route === '/mcq' || route.startsWith('/mcq/') || route === '/quick' || route.startsWith('/quick/')) return true;
  const lesson = route.match(/^\/m\/[^/]+\/l\/[^/]+(?:\/([^/]+))?/);
  return !!lesson && lesson[1] !== 'page';
};

function Item({ href, icon, label, title, on }: { href: string; icon: IconName; label: string; title?: string; on: boolean }) {
  return (
    <a class="side-item" href={'#' + href} title={title} aria-current={on ? 'page' : undefined}>
      <Icon name={icon} size={17} />
      <span>{label}</span>
    </a>
  );
}

export function Sidebar({ route }: { route: string }) {
  const mods = useLive(sortedModules);
  const top = route.split('/')[1] ?? '';
  const modId = top === 'm' ? decodeURIComponent(route.split('/')[2] ?? '') : '';
  return (
    <nav class="sidebar" aria-label="Main">
      <div class="side-scroll">
        <Item href="/" icon="home" label="Home" on={route === '/' || route === ''} />
        <Item href="/mcq" icon="bolt" label="MCQ practice" on={top === 'mcq' || top === 'quick'} />
        <Item href="/plan" icon="plan" label="Plan" on={top === 'plan'} />
        <Item href="/progress" icon="chart" label="Progress" on={top === 'progress'} />
        <Item href="/valley" icon="valley" label="Valley" on={top === 'valley'} />
        {!!mods?.length && <div class="side-h">Modules</div>}
        {mods?.map((m) => (
          <a key={m.id} class="side-item" style={themeStyle(themeFor(m))} href={`#/m/${encodeURIComponent(m.id)}`} title={m.name} aria-current={modId === m.id ? 'page' : undefined}><i class="side-dot" /><span class="side-name">{m.name}</span><span class="side-short">{m.short}</span></a>
        ))}
        <Item href="/add-module" icon="plus" label="Add a module" on={top === 'add-module'} />
      </div>
      <div class="side-foot">
        <Item href="/settings" icon="gear" label="Settings" on={top === 'settings'} />
      </div>
    </nav>
  );
}
