import { byModule, db } from '../db';
import { coverage, removeFile } from '../ingest/pipeline';
import { syncNow, syncSettings } from '../sync/sync';
import { toast } from './fun';
import type { SourceFile } from '../types';
import { blindSpots, calibration, estimateMastery, type MasteryEstimate } from '../engine/mastery';
import { loadTarget } from '../plan/target';
import { lectureOverview, nextLecture } from '../learn/overview';
import { isGenerating } from '../engine/generate';
import type { Ilo } from '../types';
import { Bar, go, masteryColor, useLive, useRoute } from './common';
import { LectureList } from './LectureList';
import { AimsCard, WriteAheadCard } from './PlanPage';
import { SplitCards } from './Split';
import { PapersCard } from './Papers';
import { examinedTags } from '../papers/store';
import { Icon } from './Icon';
import { ask } from './Confirm';
import { EmptyState, PageTitle } from './EmptyState';

async function load(moduleId: string) {
  const d = await db();
  const mod = await d.get('modules', moduleId);
  const [files, items, attempts, disputes, events, cov, ilos] = await Promise.all([
    byModule('files', moduleId),
    byModule('items', moduleId),
    byModule('attempts', moduleId),
    byModule('disputes', moduleId),
    byModule('events', moduleId),
    coverage(moduleId),
    byModule('ilos', moduleId),
  ]);
  const examined = await examinedTags(moduleId);
  const im = new Map(items.map((i) => [i.id, i]));
  const rows = ilos
    .sort((a, b) => a.order - b.order)
    .map((ilo) => ({
      ilo,
      m: estimateMastery(attempts.filter((a) => a.iloIds.includes(ilo.id)), im),
      cov: cov.find((c) => c.ilo.id === ilo.id),
      items: items.filter((i) => i.iloIds.includes(ilo.id) && i.status === 'active').length,
      examined: examined.get(ilo.id) ?? [],
    }));
  return { mod, files, items, attempts, disputes, events, rows, ilos, cal: calibration(attempts) };
}

function headline(rows: { m: MasteryEstimate }[]): string {
  const counted = rows.filter((r) => r.m.label !== 'No evidence');
  if (!counted.length) return "No answers yet, so the app doesn't know what you know. Start a session.";
  const secure = rows.filter((r) => r.m.label === 'Secure').length;
  const weak = rows.filter((r) => r.m.label === 'Not yet' || r.m.label === 'Shaky').length;
  return `Secure on ${secure} of ${rows.length} outcomes, shaky or not yet on ${weak}, no evidence on ${rows.length - counted.length}.`;
}

export function ModulePage({ moduleId }: { moduleId: string }) {
  const route = useRoute();
  const tab = route.endsWith('/know') ? 'know' : route.endsWith('/materials') ? 'materials' : 'lectures';
  const data = useLive(() => load(moduleId), [moduleId]);
  const target = useLive(loadTarget);
  const lectures = useLive(() => lectureOverview(moduleId), [moduleId]);
  if (!data) return <div class="wrap"><PageTitle title="Loading…" /></div>;
  const { mod, files, items, disputes, events, rows, cal, attempts, ilos } = data;
  const flagged = items.filter((i) => i.status === 'flagged');
  const active = files.filter((f) => f.status === 'active');
  const due = target?.modules.find((m) => m.id === moduleId)?.toDo ?? 0;
  const lecture = nextLecture(lectures ?? []);
  const spots = new Set(blindSpots(attempts, ilos.map((i) => i.id)).map((s) => s.iloId));
  const primary = due > 0 ? <button class="btn primary" onClick={() => go(`/m/${moduleId}/review`)}>Review {due}</button> : lecture ? <button class="btn primary" onClick={() => go(`/m/${moduleId}/l/${lecture.lecture.id}`)}>Continue lecture {lecture.lecture.number}</button> : null;
  return (
    <div>
      <div class="wrap">
        <header class="module-heading"><PageTitle title={mod?.name ?? ''} />{primary}</header>
        <nav class="module-tabs" role="tablist" aria-label="Module sections" onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          const tabs = [...e.currentTarget.querySelectorAll<HTMLAnchorElement>('[role="tab"]')];
          const index = tabs.indexOf(document.activeElement as HTMLAnchorElement);
          tabs[(index + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]?.focus();
        }}>
          {[['lectures', 'Lectures', ''], ['know', 'What I know', '/know'], ['materials', 'Materials', '/materials']].map(([key, label, suffix]) => <a role="tab" aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} class={tab === key ? 'active' : ''} href={`#/m/${moduleId}${suffix}`}>{label}</a>)}
        </nav>
        {tab === 'know' && <>
        <div class="card">
          <p class="small">{headline(rows)}</p>
          {cal.n >= 5 && (
            <p class="small muted">
              On average you feel {Math.round(cal.meanConf * 100)}% sure and are right {Math.round(cal.accuracy * 100)}% of the time
              {cal.meanConf - cal.accuracy > 0.1 ? ' — you tend to be overconfident.' : cal.accuracy - cal.meanConf > 0.1 ? ' — you know more than you think.' : ' — well calibrated.'}
            </p>
          )}
          <details class="muted small">
            <summary>How this is judged</summary>
            Mastery uses first attempts most, then time since a correct answer, confidence, and application to new scenarios.
          </details>
          <button class="btn" onClick={() => go(`/m/${moduleId}/study`)}>Practise this module</button>
          {isGenerating(moduleId) && <p class="small muted">Writing new questions in the background…</p>}
        </div>
        <MasteryOverview rows={rows} />

        <div class="group-label">Outcomes</div>
        {rows.length === 0 ? (
          <div class="group"><EmptyState icon="target" text="No confirmed ILOs yet." action={<button class="btn sm" onClick={() => go(`/m/${moduleId}/ilos`)}>Edit ILOs</button>} /></div>
        ) : (
            <div class="group">{rows.map((r) => <IloRow key={r.ilo.id} {...r} blind={spots.has(r.ilo.id)} />)}</div>
        )}

        {flagged.length > 0 && (
          <>
            <details class="card"><summary>Held back ({flagged.length})</summary><p class="small muted">These questions are paused because their source changed. Your past answers are kept; new questions are made from the new version.</p>
              {flagged.slice(0, 20).map((i) => <div key={i.id} class="group-row small"><span>{i.prompt.slice(0, 90)}</span><i class="muted">{i.flagReason}</i></div>)}
            </details>
          </>
        )}
        {disputes.length > 0 && <details class="card"><summary>Disputed marks ({disputes.length})</summary>{disputes.map((d) => <div key={d.id} class="group-row small">“{d.reason}” <span class="muted">{new Date(d.at).toLocaleDateString('en-GB')}</span></div>)}</details>}
        </>}

        {tab === 'lectures' && <><SplitCards moduleId={moduleId} /><LectureList moduleId={moduleId} /></>}

        {tab === 'materials' && <>
          <div class="row module-actions"><button class="btn" onClick={() => go(`/m/${moduleId}/upload`)}>Upload</button><button class="btn" onClick={() => go(`/m/${moduleId}/ilos`)}>Edit ILOs</button></div>
          <div class="group-label">Files ({active.length})</div>
          <div class="group">
            {active.length === 0 && <EmptyState icon="folder" text="No files yet." action={<button class="btn sm" onClick={() => go(`/m/${moduleId}/upload`)}>Upload</button>} />}
            {active.map((f) => <div key={f.id} class="group-row small"><span><b>{f.name}</b><span class="muted"> · {f.chunkCount} passages{f.ocrCount ? `, ${f.ocrCount} with OCR text` : ''}{f.version > 1 ? `, version ${f.version}` : ''}</span></span><span class="row-end">{f.hasIlos && <span class="tag ok">ILOs</span>}<button class="quiet-danger" onClick={() => confirmRemove(f)} aria-label={`Remove ${f.name}`}>Remove</button></span></div>)}
            {events.length > 0 && <details class="group-row col small"><summary>Upload history</summary><ul>{events.sort((a,b) => b.at-a.at).map((e) => <li key={e.id}>{new Date(e.at).toLocaleDateString('en-GB')} · {e.fileName}: {e.summary}</li>)}</ul></details>}
          </div>
          <AimsCard moduleId={moduleId} /><PapersCard moduleId={moduleId} /><WriteAheadCard moduleId={moduleId} />
        </>}
      </div>
    </div>
  );
}

function IloRow({ ilo, m, cov, items, examined, blind }: { ilo: Ilo; m: MasteryEstimate; cov?: { chunks: number; thin: boolean }; items: number; examined: number[]; blind?: boolean }) {
  return (
    <div class="group-row col">
      <div class="row spread">
        <span class="ilo-id">{ilo.id}{ilo.lecture ? ` · ${ilo.lecture}` : ''}{examined.length > 0 && <span class="tag" title="Examined in a past paper you've sat. Future papers can differ, so this is for information only.">examined {examined.join(', ')}</span>}</span>
        <span class={'tag ' + (m.label === 'Secure' ? 'ok' : m.label === 'Not yet' ? 'bad' : m.label === 'No evidence' ? '' : 'warn')}>{m.label}</span>{blind && <span class="tag warn" title="You feel sure but often get this wrong">Blind spot</span>}
      </div>
      <div class="small" style={{ margin: '4px 0' }}>{ilo.text}</div>
      <Bar value={m.value} color={masteryColor(m.value)} />
      <details style={{ marginTop: '4px' }}>
        <summary class="small">Evidence ({m.evidence})</summary>
        <ul class="small">{m.explanation.map((e) => <li key={e}>{e}</li>)}</ul>
        <div class="small muted">
          {cov?.chunks ?? 0} passages in your material · {items} questions available
          {cov?.thin && <span class="tag warn"> thin coverage</span>}
        </div>
      </details>
    </div>
  );
}

async function confirmRemove(f: SourceFile) {
  const synced = syncSettings.configured();
  const ok = await ask({
    title: `Remove “${f.name}”?`,
    confirm: 'Remove',
    destructive: true,
    body:
    `Its ${f.chunkCount} passages and any questions built on them will stop being used. Your past answers are kept.` +
      (synced ? '\n\nIt will also be removed on your other devices, and its PDF deleted from your sync repository.' : '') +
      '\n\nYou can upload it again later.',
  });
  if (!ok) return;
  const r = await removeFile(f.id);
  toast(`Removed ${f.name}: ${r.questions} question${r.questions === 1 ? '' : 's'} retired`);
  if (synced) void syncNow('file removed');
}

const LABELS = ['Secure', 'Getting there', 'Shaky', 'Not yet', 'No evidence'] as const;

/** At-a-glance chart: how many ILOs sit at each mastery level, and which lectures need work. */
function MasteryOverview({ rows }: { rows: { ilo: Ilo; m: MasteryEstimate; cov?: { chunks: number; thin: boolean } }[] }) {
  if (!rows.length) return null;
  const counts = LABELS.map((l) => rows.filter((r) => r.m.label === l).length);
  const colours = ['var(--ok)', 'var(--warn)', 'var(--brand)', 'var(--miss)', 'var(--muted)'];
  const byLecture = new Map<string, number[]>();
  for (const r of rows) {
    const k = r.ilo.lecture || 'Other';
    byLecture.set(k, [...(byLecture.get(k) ?? []), r.m.value]);
  }
  const lectures = [...byLecture].map(([k, v]) => ({ k, avg: v.reduce((a, b) => a + b, 0) / v.length, n: v.length }));
  lectures.sort((a, b) => a.k.localeCompare(b.k, undefined, { numeric: true }));
  return (
    <div class="card">
      <h2>Overview</h2>
      <div class="stack-bar" role="img" aria-label={LABELS.map((l, i) => `${counts[i]} ${l}`).join(', ')}>
        {counts.map((c, i) => (c ? <span style={{ flex: c, background: colours[i] }} title={`${c} ${LABELS[i]}`} /> : null))}
      </div>
      <div class="legend small">
        {LABELS.map((l, i) => <span key={l}><i style={{ background: colours[i] }} />{l} <b>{counts[i]}</b></span>)}
      </div>
      {lectures.length > 1 && (
        <div class="lecture-bars">
          {lectures.map((x) => (
            <div key={x.k} class="lb">
              <span class="small" title={x.k}>{x.k.replace(/_/g, ' ')}</span>
              <Bar value={x.avg} thin color={masteryColor(x.avg)} />
              <span class="small muted">{Math.round(x.avg * 100)}%</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
