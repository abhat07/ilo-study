/**
 * Focus mode (press F, or the headphones button): hides everything but the question. Optional ocean sound, made in
 * the browser (filtered noise that swells like waves), so there's nothing to download. Remembered on this device.
 */
import { useEffect, useState } from 'preact/hooks';
import { Icon } from './Icon';

const KEY = 'ilo.focus';
const SOUND = 'ilo.focusSound';
const read = (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const write = (k: string, on: boolean) => { try { localStorage.setItem(k, on ? '1' : '0'); } catch { /* private mode */ } };

/** Brown noise through a low-pass filter whose volume rises and falls every ~10 s. Returns a stop function. */
function oceanSound(): () => void {
  const ctx = new AudioContext();
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; data[i] = last * 3.5; }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 420;
  const vol = ctx.createGain();
  vol.gain.value = 0.25;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.1;
  const depth = ctx.createGain();
  depth.gain.value = 0.15;
  lfo.connect(depth).connect(vol.gain);
  src.connect(lp).connect(vol).connect(ctx.destination);
  src.start();
  lfo.start();
  // browsers keep sound off until you tap or press a key (e.g. focus mode remembered from last time)
  const wake = () => void ctx.resume();
  addEventListener('pointerdown', wake, { once: true });
  addEventListener('keydown', wake, { once: true });
  return () => {
    removeEventListener('pointerdown', wake);
    removeEventListener('keydown', wake);
    void ctx.close();
  };
}

export function FocusMode() {
  const [on, setOn] = useState(read(KEY));
  const [sound, setSound] = useState(read(SOUND));
  useEffect(() => {
    document.body.classList.toggle('focus', on);
    write(KEY, on);
    return () => document.body.classList.remove('focus');
  }, [on]);
  useEffect(() => {
    write(SOUND, sound);
    if (!on || !sound) return;
    return oceanSound();
  }, [on, sound]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key.toLowerCase() !== 'f' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable || el.closest('.help-panel'))) return;
      setOn((x) => !x);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  return (
    <div class={'focus-pill' + (on ? ' on' : '')}>
      <button class="btn sm ghost" onClick={() => setOn(!on)} aria-pressed={on} title="Focus mode (F)">{on ? <><Icon name="close" size={13} /> Leave focus</> : <><Icon name="headphones" size={13} /> Focus</>} <kbd>F</kbd></button>
      {on && <button class="btn sm ghost" onClick={() => setSound(!sound)} aria-pressed={sound}>{sound ? <><Icon name="waves" size={13} /> Sound on</> : <><Icon name="speaker-off" size={13} /> Sound off</>}</button>}
    </div>
  );
}
