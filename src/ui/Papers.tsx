/** Module page: past papers. Upload, see what was read, and "I've sat it" once you've done it as a mock. */
import { useRef, useState } from 'preact/hooks';
import { db } from '../db';
import { addPaper, figureOf, markSat, papersFor, paperLabel, removePaper, type PaperRec } from '../papers/store';
import { toast } from './fun';
import { Spinner, useLive } from './common';
import { Icon } from './Icon';
import { ask } from './Confirm';
import { themeFor, themeStyle } from './fun';

// toasts show HTML: a paper's title comes from the document, so it's escaped
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function PapersCard({ moduleId }: { moduleId: string }) {
  const data = useLive(async () => ({ papers: await papersFor(moduleId), mod: await (await db()).get('modules', moduleId) }), [moduleId]);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!data) return <div class="center"><Spinner /></div>;
  const short = data.mod?.short ?? moduleId;
  const upload = async (files: FileList | null) => {
    setErr('');
    setBusy(true);
    try {
      for (const f of [...(files ?? [])]) {
        const p = await addPaper(moduleId, f);
        toast(`${esc(paperLabel(p, short))}: ${p.mcqs.length} multiple-choice, ${p.essays.length} essay${p.essays.length === 1 ? '' : 's'} read`);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  return (
    <>
      <div class="group-label"><Icon name="doc" size={13} /> Past papers</div>
      <details class="small muted group-note"><summary>How papers are used</summary>
        Used for the <b>style</b> of the exam, not its topics: future papers can test quite different content. Each paper
        is read once to learn how questions are asked and marked, and every new lesson and review question follows that
        style. Papers stay <b>unseen</b> so you can sit them as mocks: nothing from a paper is shown until you tap
        "I've sat it", then its multiple-choice questions join mixed review and the outcomes it examined get a tag.
      </details>
      {data.papers.length > 0 && <div class="group">{data.papers.map((p) => <PaperRow key={p.id} p={p} short={short} />)}</div>}
      <input ref={input} type="file" accept=".docx" multiple hidden onChange={(e) => void upload(e.currentTarget.files)} />
      <button class="btn" disabled={busy} onClick={() => input.current?.click()}>{busy ? <><Spinner /> Reading…</> : '＋ Upload a past paper (.docx, answers highlighted)'}</button>
      {err && <p class="small notice">{err}</p>}
    </>
  );
}

function PaperRow({ p, short }: { p: PaperRec; short: string }) {
  const answered = p.mcqs.filter((m) => m.correct.length).length;
  const sat = !!p.sat;
  const sit = async () => {
    if (!(await ask({
      title: `Mark ${paperLabel(p, short)} as sat?`,
      body: `Its ${answered} multiple-choice questions join your mixed review and the outcomes it examined get a tag. Do this after you've done it as a mock.`,
      confirm: 'Mark as sat',
    }))) return;
    const n = await markSat(p, short);
    toast(`${n} questions from ${esc(paperLabel(p, short))} added to review`);
  };
  const remove = async () => {
    if (!(await ask({ title: `Remove ${paperLabel(p, short)}${sat ? ' and its questions in review' : ''}?`, confirm: 'Remove', destructive: true }))) return;
    await removePaper(p);
  };
  return (
    <div class="group-row paper-row mod-edge" style={themeStyle(themeFor({ short }))}>
      <div>
        <b>{paperLabel(p, short)}</b> <span class="small muted">{p.fileName}</span>
        <div class="small">
          {p.mcqs.length} multiple-choice ({answered} with answers) · {p.essays.length} essay{p.essays.length === 1 ? '' : 's'}
          {p.figs.length > 0 && ` · ${p.figs.length} figures`}
        </div>
        <div class="small">
          {p.guide ? <span class="tag ok">style guide ready</span> : <span class="tag">style guide: your computer reads it on its next run</span>}
          {sat ? <span class="tag ok">sat {new Date(p.sat!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · in review</span> : <span class="tag warn">kept unseen for a mock</span>}
        </div>
        {sat && p.figs.length > 0 && <details class="small"><summary>Figures</summary>{p.figs.map((f) => <PaperFigure key={f} paperId={p.id} ref_={f} />)}</details>}
      </div>
      <div class="row">
        {!sat && <button class="btn sm" onClick={sit}>I've sat it</button>}
        <button class="quiet-danger" onClick={remove}>Remove</button>
      </div>
    </div>
  );
}

export function PaperFigure({ paperId, ref_ }: { paperId: string; ref_: string }) {
  const fig = useLive(() => figureOf(paperId, ref_), [paperId, ref_]);
  if (fig === undefined) return null;
  return <img class="paper-fig" src={fig.data} alt="Figure from the past paper" />;
}
