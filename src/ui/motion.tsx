import { useState } from 'preact/hooks';

const KEY = 'ilo.reefMotion'; // Keep the earlier choice when the valley replaces the reef.
const systemReducesMotion = (): boolean => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function valleyMotion(): boolean {
  const v = localStorage.getItem(KEY);
  return v === 'on' ? true : v === 'off' ? false : !systemReducesMotion();
}

export function MotionSwitch({ onChange }: { onChange: (on: boolean) => void }) {
  const [on, setOn] = useState(valleyMotion);
  const change = () => {
    const next = !on;
    localStorage.setItem(KEY, next ? 'on' : 'off');
    setOn(next);
    onChange(next);
  };
  return <button class="btn sm" onClick={change}>{on ? 'Pause movement' : 'Let them move'}</button>;
}
