import { useEffect, useState } from 'preact/hooks';
import { ANKI_STATUS_EVENT, ankiPollState, ankiStatus, ankiDayKey, openHelper, type AnkiFile } from '../anki';

export function AnkiStatus() {
  const [status, setStatus] = useState<AnkiFile | null>(() => ankiStatus());
  const [poll, setPoll] = useState(() => ankiPollState());
  useEffect(() => { const update = () => { setStatus(ankiStatus()); setPoll(ankiPollState()); }; window.addEventListener(ANKI_STATUS_EVENT, update); return () => window.removeEventListener(ANKI_STATUS_EVENT, update); }, []);
  const due = Object.values(status?.due ?? {}).reduce((sum, n) => sum + n, 0);
  const key = ankiDayKey(Date.now());
  const done = Object.values(status?.days[key] ?? {}).reduce((sum, n) => sum + n, 0);
  const updated = status ? new Date(status.readAt ?? status.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'not yet';
  return <p class="small muted">Anki · {poll.active ? (poll.writing ? 'Writing cards…' : 'Adding cards to Anki…') : poll.failed ? 'Anki helper did not reply. Is it installed and is your Mac online?' : `updated ${updated} · ${due} due · ${done} done today${status?.problem ? ` · ${status.problem}` : ''}`} · <a href="#/anki" onClick={(e) => { e.preventDefault(); openHelper('refresh'); }}>{poll.failed ? 'Try again' : 'Refresh'}</a></p>;
}
