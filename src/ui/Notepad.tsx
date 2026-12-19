import { useEffect, useRef, useState } from 'preact/hooks';
import { addNote, allNotes, deleteNote, type Note } from '../notes';
import { draft, useLive, useSync } from './common';
import { Icon } from './Icon';

const DRAFT = 'notepad';
const STATUS: Record<Exclude<Note['status'], 'deleted'>, string> = {
  open: 'Waiting for the Mac', ready: 'Ready to check', answered: 'Answered', failed: 'Couldn’t do it',
};

/** The notepad button in the top right corner of every screen. */
export function Notepad() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLElement | null>(null);
  const toggle = () => {
    if (!open) before.current = document.activeElement as HTMLElement | null;
    else before.current?.focus();
    setOpen(!open);
  };
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return (
    <div class="notepad" ref={root}>
      {/* mouse down doesn't take the focus, so closing can hand it back to the answer you were typing */}
      <button class="notepad-btn" aria-label="Notepad" title="Notepad: jot down a problem or an idea for the app" aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()} onClick={toggle}>
        <Icon name="note" />
      </button>
      {open && <Panel onClose={toggle} />}
    </div>
  );
}

function Panel({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState(draft.get(DRAFT) ?? '');
  const notes = useLive(allNotes);
  const local = useSync().state === 'off';
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus(), []);
  const write = (t: string) => { setText(t); draft.set(DRAFT, t); };
  const add = async () => {
    if (!text.trim()) return;
    write(''); // first, so a double press can't add it twice
    try { await addNote(text, location.hash); } catch { write(text); }
    box.current?.focus();
  };
  const keys = (e: KeyboardEvent) => {
    e.stopPropagation(); // the app's own shortcuts (1–4, Enter, F, ⌘K, arrows) listen on the window
    if (e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void add(); }
  };
  return (
    <div class="notepad-panel" role="dialog" aria-label="Notepad" onKeyDown={keys}>
      <textarea ref={box} aria-label="New note" placeholder="Something broken, or a small thing you’d like?" value={text}
        onInput={(e) => write((e.target as HTMLTextAreaElement).value)} />
      <div class="row">
        <span class="small muted grow">{local ? 'Sync is off, so notes stay on this device.' : 'Your Mac picks these up on its next run.'}</span>
        <button class="btn sm primary" disabled={!text.trim()} title="⌘ Enter" onClick={() => void add()}>Add</button>
      </div>
      {!!notes?.length && (
        <ul>
          {notes.map((n) => (
            <li key={n.key}>
              <div class="notepad-text">{n.text}</div>
              {n.reply && <div class="notepad-text small muted">{n.reply}</div>}
              <div class="row small muted">
                <span class="grow">{STATUS[n.status as keyof typeof STATUS]}{n.branch && ` · ${n.branch}`}</span>
                <button class="notepad-del" aria-label="Delete this note" title="Delete" onClick={() => void deleteNote(n)}><Icon name="trash" size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
