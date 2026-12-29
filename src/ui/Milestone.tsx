import { useEffect, useRef, useState } from 'preact/hooks';
import { loadValley } from '../valley/state';
import { earnedSince, milestones, seenOf, type Milestone, type Seen } from '../valley/milestone';
import { useLive } from './common';
import { stillOf } from './ValleyPick';
import { Icon } from './Icon';
import { VALLEY_SHOWN } from '../valley/shown';

let seen: Seen | undefined;
export async function startMilestones() {
  if (!VALLEY_SHOWN) return;
  try { seen = seenOf(await loadValley()); } catch (e) { console.warn(e); }
}

function Row({ m, progress }: { m: Milestone; progress: number }) {
  const n = m.answers;
  return <div class="milestone-row">
    <div class="milestone-line"><span class="reward-picture">{m.animal ? <img src={stillOf(m.animal)} alt="" /> : <Icon name="valley" size={18} />}</span>
    <span class="reward-copy"><b>{m.left} XP to {m.what}</b></span><small class="milestone-answers">About {n} {n === 1 ? 'answer' : 'answers'}</small></div>
    <span class="bar thin"><span style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} /></span>
  </div>;
}

export function MilestoneBar() {
  return VALLEY_SHOWN ? <ShownMilestoneBar /> : null;
}

function ShownMilestoneBar() {
  const value = useLive(() => loadValley().catch(() => null));
  const [from] = useState(() => seen);
  const [earned, setEarned] = useState<string[]>([]);
  const [celebrating, setCelebrating] = useState(false);
  const [progress, setProgress] = useState<number>();
  const cheered = useRef(false); // once an answer, however often the data refreshes
  useEffect(() => {
    if (!value) return;
    seen = seenOf(value);
    const names = from ? earnedSince(from, value) : [];
    if (names.length) { setEarned(names); if (!cheered.current) setCelebrating(true); cheered.current = true; }
    setProgress(milestones(value)[0]?.progress ?? 0);
  }, [value]);
  useEffect(() => {
    if (!celebrating) return;
    const t = window.setTimeout(() => setCelebrating(false), 1500);
    return () => clearTimeout(t);
  }, [celebrating]);
  if (!value) return <div class="milestone-slot" />;
  const list = milestones(value), m = list[0];
  if (!m) return <div class="milestone-slot" />;
  const width = progress ?? from?.at[m.key] ?? 0;
  const animals = earned.filter((n) => !n.startsWith('Level '));
  const title = earned.length ? `${earned.join(' and ')} ${animals.length ? 'earned' : 'reached'}` : '';
  return <div class="milestone-slot">
    {celebrating ? <div class="milestone-earned"><span class="bar thin"><span style={{ width: '100%' }} /></span><small role="status">{title}</small></div> : <>
      <Row m={m} progress={width} />
      {(title || list[1]) && <small class="milestone-then">{title && `${title}. `}{list[1] && `Then ${list[1].what}, ${list[1].left} XP away`}</small>}
    </>}
  </div>;
}

export function Nudge({ m, onStay, onEnd }: { m: Milestone; onStay: () => void; onEnd: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const done = useRef(false);
  const finish = (end: boolean) => { if (done.current) return; done.current = true; (end ? onEnd : onStay)(); };
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    return () => { if (d.open) d.close(); };
  }, []);
  const n = m.answers;
  return <dialog class="sheet milestone-dialog" aria-labelledby="milestone-nudge-title" ref={ref} onCancel={(e) => { e.preventDefault(); finish(false); ref.current?.close(); }} onClose={() => finish(false)}>
    <h2 id="milestone-nudge-title">One more push?</h2>
    <Row m={m} progress={m.progress} />
    <div class="row"><button class="btn" onClick={() => { finish(true); ref.current?.close(); }}>End anyway</button><button class="btn primary" autoFocus onClick={() => { finish(false); ref.current?.close(); }}>Do {n === 1 ? '1 more' : `${n} more`}</button></div>
  </dialog>;
}
