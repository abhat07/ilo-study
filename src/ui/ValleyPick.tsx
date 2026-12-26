/** The level-up choice: one of three animals, or sometimes landmarks. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { choosePaper, choosePick, countsOf, offerId, offersFor, paperOffers, type PaperChoice, type ValleyState } from '../valley/state';
import { Icon } from './Icon';

const STILLS = import.meta.glob('../valley/stills/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const stillOf = (id: string) => STILLS[`../valley/stills/${id}.webp`];

/** The button, and the dialog it opens. `onPicked` gets the saved id: a species, or `landmark:<id>`. */
export function ValleyPick({ state, onPicked }: { state: ValleyState; onPicked?: (id: string) => void }) {
  // worked out once when the dialog opens, so the choices can't change under the pointer
  const [open, setOpen] = useState<{ level?: number; choice?: PaperChoice; have: Map<string, number>; offers: ReturnType<typeof offersFor> }>();
  const start = () => {
    const have = countsOf(state);
    if (state.pending.length) { const level = state.pending[0]; setOpen({ level, have, offers: offersFor(level, have) }); }
    else { const choice = state.choices[0]; setOpen({ choice, have, offers: paperOffers(choice, have) }); }
  };
  const waiting = state.pending.length + state.choices.length;
  return (
    <div class="valley-pick-line">
      {waiting > 0 && <button class="btn primary" onClick={start}>Choose a reward</button>}
      {waiting > 1 && <span>{waiting} waiting</span>}
      {open && <Choices {...open} onClose={() => setOpen(undefined)} onPicked={onPicked} />}
    </div>
  );
}

function Choices({ level, choice, have, offers, onClose, onPicked }: { level?: number; choice?: PaperChoice; have: Map<string, number>; offers: ReturnType<typeof offersFor>; onClose: () => void; onPicked?: (id: string) => void }) {
  const box = useRef<HTMLDialogElement>(null), busy = useRef(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => box.current?.showModal(), []);
  const choose = async (id: string) => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (choice) await choosePaper(choice, id); else if (level !== undefined) await choosePick(level, id);
    } catch {
      busy.current = false;
      setFailed(true);
      return;
    }
    box.current?.close();
    onPicked?.(id);
  };
  return (
    <dialog class="valley-dialog" ref={box} role="dialog" aria-labelledby="valley-pick-title" onClose={onClose}>
      <button class="valley-close" aria-label="Close" onClick={() => box.current?.close()}><Icon name="close" /></button>
      <h2 id="valley-pick-title">{choice ? `${choice.pct}% in MCQ practice: choose an animal` : `Level ${level}: choose ${offers.every((o) => 'group' in o) ? 'an animal' : offers.some((o) => 'group' in o) ? 'an animal or a landmark' : 'a landmark'}`}</h2>
      {failed && <p role="alert">Your choice couldn't be saved. Please try again.</p>}
      <div class="valley-offers">
        {offers.map((o) => {
          const id = offerId(o), n = have.get(id);
          return (
            <button key={id} class="valley-offer" onClick={() => void choose(id)}>
              {'group' in o ? <img src={stillOf(o.id)} alt="" /> : <span class="valley-flag"><Icon name="flag" size={26} /></span>}
              <b>{o.name}</b>
              <small>{'group' in o ? o.group : 'Landmark'}</small>
              <span>{o.fact}</span>
              {n && <small>You have {n}: adds another</small>}
            </button>
          );
        })}
      </div>
    </dialog>
  );
}
