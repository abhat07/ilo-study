import { useEffect, useMemo, useState } from 'preact/hooks';
import { ensureModules } from '../db';
import { lectureOverview } from '../learn/overview';
import { go, useLive } from './common';
import { REVIEWS_IN_ANKI } from '../anki';
import { VALLEY_SHOWN } from '../valley/shown';

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const rows = useLive(async () => {
    const modules = await ensureModules();
    const lectureRows = await Promise.all(modules.map(async (module) => (
      (await lectureOverview(module.id)).map((lecture) => ({
        label: `${module.short} · ${lecture.lecture.title}`,
        path: `/m/${module.id}/l/${lecture.lecture.id}`,
      }))
    )));
    return [
      ...(!REVIEWS_IN_ANKI ? modules.map((module) => ({ label: `Start a review · ${module.short}`, path: `/m/${module.id}/review` })) : []),
      ...lectureRows.flat(),
    ];
  });

  const commands = useMemo(() => [
    { label: 'Home', path: '/' },
    { label: 'Plan', path: '/plan' },
    ...(VALLEY_SHOWN ? [{ label: 'Valley', path: '/valley' }] : []),
    { label: 'Progress', path: '/progress' },
    { label: 'Settings', path: '/settings' },
    ...(rows ?? []),
  ].filter((item) => !query || item.label.toLowerCase().includes(query.toLowerCase())).slice(0, 12), [rows, query]);

  useEffect(() => {
    const show = () => {
      setOpen(true);
      setQuery('');
      setActive(0);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((value) => !value);
        setQuery('');
        setActive(0);
      } else if (open && event.key === 'Escape') {
        setOpen(false);
      } else if (open && event.key === 'ArrowDown') {
        event.preventDefault();
        setActive((value) => Math.min(commands.length - 1, value + 1));
      } else if (open && event.key === 'ArrowUp') {
        event.preventDefault();
        setActive((value) => Math.max(0, value - 1));
      } else if (open && event.key === 'Enter' && commands[active]) {
        go(commands[active].path);
        setOpen(false);
      }
    };
    addEventListener('open-command-palette', show);
    addEventListener('keydown', onKeyDown);
    return () => {
      removeEventListener('open-command-palette', show);
      removeEventListener('keydown', onKeyDown);
    };
  }, [open, commands, active]);

  if (!open) return null;
  return (
    <div class="palette-backdrop" onClick={() => setOpen(false)}>
      <div class="palette" role="dialog" aria-modal="true" aria-label="Command palette" onClick={(event) => event.stopPropagation()}>
        <input
          autoFocus
          value={query}
          placeholder="Go to a screen or search lectures…"
          onInput={(event) => {
            setQuery((event.target as HTMLInputElement).value);
            setActive(0);
          }}
        />
        {commands.map((command, index) => (
          <button
            key={command.path}
            class={index === active ? 'selected' : ''}
            onMouseEnter={() => setActive(index)}
            onClick={() => {
              go(command.path);
              setOpen(false);
            }}
          >
            {command.label}<span>↵</span>
          </button>
        ))}
        <small>↑↓ to move · Enter to open · Esc to close</small>
      </div>
    </div>
  );
}
