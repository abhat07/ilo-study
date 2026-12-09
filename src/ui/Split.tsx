/** Review a proposed split of a two-lecture transcript: approve the point, nudge it, or pick another. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { applySplit, detectBreaks, dismissSplit, pendingSplits, transcriptChunks, type SplitProposal } from '../learn/split';
import { fmtTime } from '../ingest/text';
import type { Chunk } from '../types';
import { useLive } from './common';
import { toast } from './fun';
import { Icon } from './Icon';

const where = (c: Chunk, i: number, n: number) => (c.locator.kind === 'time' ? fmtTime(c.locator.start) : `passage ${i + 1} of ${n}`);

export function SplitCards({ moduleId }: { moduleId: string }) {
  const list = useLive(async () => {
    const out = [];
    for (const p of await pendingSplits(moduleId)) {
      const chunks = await transcriptChunks(p.fileId);
      out.push({ p, chunks, cands: detectBreaks(chunks) });
    }
    return out;
  }, [moduleId]);
  if (!list?.length) return null;
  return <>{list.map((x) => <SplitCard key={x.p.fileId} {...x} />)}</>;
}

function SplitCard({ p, chunks, cands }: { p: SplitProposal; chunks: Chunk[]; cands: ReturnType<typeof detectBreaks> }) {
  const [index, setIndex] = useState(p.index);
  const [a, setA] = useState(p.lectures[0]);
  const [b, setB] = useState(p.lectures[1]);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  // the list opens (and follows) at the chosen point, not at the top of a long transcript
  useEffect(() => { listRef.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [picking, index]);
  const n = chunks.length;
  const top = new Set(cands.slice(0, 3).map((c) => c.index));
  const why = cands.find((c) => c.index === index)?.reasons ?? [];
  const at = (i: number) => Math.min(n - 1, Math.max(1, i));

  const split = async () => {
    setBusy('Splitting…');
    try {
      toast(await applySplit(p.fileId, index, a, b, setBusy), 5000);
    } catch (e) {
      toast((e as Error).message, 6000);
      setBusy('');
    }
  };

  return (
    <div class="card split-card">
      <h2><Icon name="scissors" /> Two lectures in one transcript?</h2>
      <p class="small">
        <b>{p.fileName}</b>{' '}
        {index === p.index
          ? p.detected ? 'seems to change lecture at ' : 'is named for two lectures. Best guess for where the second starts: '
          : 'You picked: second lecture starts at '}
        <b>{where(chunks[index], index, n)}</b>
        {why.length ? ` (${why.join(', ')})` : ''}.
      </p>
      <div class="split-ctx">
        <div class="small muted">End of the first part</div>
        <blockquote>…{chunks[index - 1].text.slice(-260)}</blockquote>
        <div class="small muted">Start of the second part</div>
        <blockquote>{chunks[index].text.slice(0, 260)}…</blockquote>
      </div>
      <div class="row split-nudge">
        <button class="btn sm ghost" disabled={!!busy || index <= 1} onClick={() => setIndex(at(index - 1))}>◀ Earlier</button>
        <button class="btn sm ghost" disabled={!!busy || index >= n - 1} onClick={() => setIndex(at(index + 1))}>Later ▶</button>
        <button class="btn sm ghost" disabled={!!busy} onClick={() => setPicking(!picking)} aria-expanded={picking}>{picking ? 'Hide the list' : 'Pick a different point'}</button>
      </div>
      {picking && (
        <div class="split-list" ref={listRef} role="group" aria-label="Where the second lecture starts">
          {chunks.slice(1).map((c, k) => {
            const i = k + 1;
            const cand = cands.find((x) => x.index === i);
            return (
              <button key={c.id} class={'split-pt' + (i === index ? ' on' : '')} aria-pressed={i === index} onClick={() => setIndex(i)}>
                <b>{where(c, i, n)}</b> {top.has(i) && <span title="A likely break">⭐</span>} {c.text.slice(0, 110)}…
                {cand?.reasons.length ? <small class="muted"> · {cand.reasons.join(', ')}</small> : null}
              </button>
            );
          })}
        </div>
      )}
      <div class="row split-lecs">
        <label class="small">First part → Lecture <input type="number" min={1} max={99} value={a} onInput={(e) => setA(Number(e.currentTarget.value))} /></label>
        <label class="small">Second part → Lecture <input type="number" min={1} max={99} value={b} onInput={(e) => setB(Number(e.currentTarget.value))} /></label>
      </div>
      {busy ? (
        <p class="small muted">{busy}</p>
      ) : (
        <div class="row">
          <button class="btn primary" onClick={() => void split()}><Icon name="check" /> Split here</button>
          <button class="btn ghost" onClick={() => void dismissSplit(p.fileId)}>Not two lectures</button>
        </div>
      )}
      <p class="small muted">Splitting makes two transcripts, one per lecture. Lessons you haven't started in either lecture are rewritten with their own half; questions already made from this transcript are replaced (your answers are kept).</p>
    </div>
  );
}
