import { useEffect, useRef } from 'preact/hooks';
import { isHomeRoute } from '../update';

/** Length of the glow's move in styles.css (.boot-glow): it ends exactly where the welcome's first glow sits. */
const GLOW_MS = 1100;

export function Boot({ onDone }: { onDone: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onDoneRef.current();
      return;
    }
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      // The welcome takes over the glow on Home; any other page needs a fade to avoid a hard cut
      if (isHomeRoute(location.hash)) { onDoneRef.current(); return; }
      host.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' });
      window.setTimeout(() => onDoneRef.current(), 250);
    };
    const timer = window.setTimeout(finish, GLOW_MS);
    addEventListener('keydown', finish);
    addEventListener('click', finish);
    return () => {
      clearTimeout(timer);
      removeEventListener('keydown', finish);
      removeEventListener('click', finish);
    };
  }, []);

  return <div class="cortex-boot" ref={host} aria-hidden="true"><div class="welcome-orbs"><i class="boot-glow" /></div></div>;
}
