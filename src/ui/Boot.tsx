import { useEffect, useRef } from 'preact/hooks';
const GLOW_MS = 1000;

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
      host.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
      window.setTimeout(() => onDoneRef.current(), 220);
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

  return <div class="cortex-boot" ref={host} aria-hidden="true"><span>Cortex</span></div>;
}
