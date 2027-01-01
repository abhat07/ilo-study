import { useState } from 'preact/hooks';
import { ClozeInput } from './answers';

/** A fill-the-gap sentence with a wrong term in the gap: click the wrong term, then type the right one. */
export function SpotMistake({ prompt, filler, value, onChange, onRevealed }: { prompt: string; filler: string; value: string; onChange: (s: string) => void; onRevealed: () => void }) {
  const [fine, setFine] = useState<string[]>([]);
  const [found, setFound] = useState(!!value); // a restored draft: you had already found it
  const [note, setNote] = useState('');
  const [left, right] = prompt.split('____');
  // text touching the gap ("-dependent", ".") stays plain, so the wrong term doesn't swallow it
  const glueL = left.match(/\S*$/)![0], glueR = right.match(/^\S*/)![0];

  const miss = (key: string) => {
    if (fine.length) { setFound(true); setNote('This was the wrong term. Now put it right.'); onRevealed(); return; }
    setFine([key]);
    setNote("That one's right. Keep looking: one more try.");
  };
  const words = (text: string, side: string) => text.split(/(\s+)/).map((w, i) => {
    const key = side + i;
    return !w.trim() ? w : <button type="button" key={key} class={'spot-word' + (fine.includes(key) ? ' fine' : '')} disabled={found || fine.includes(key)} onClick={() => miss(key)}>{w}</button>;
  });
  return (
    <div class="spot-mistake">
      <div class="prompt">
        {words(left.slice(0, left.length - glueL.length), 'l')}{glueL}
        {found ? <del>{filler}</del> : <button type="button" class="spot-word" onClick={() => { setFound(true); setNote('Found it. Now put it right.'); }}>{filler}</button>}
        {glueR}{words(right.slice(glueR.length), 'r')}
      </div>
      <p class="small muted" aria-live="polite">{note || 'One term here is wrong. Choose it, then put it right.'}</p>
      {found && <ClozeInput value={value} onChange={onChange} onEnter={() => {}} />}
    </div>
  );
}
