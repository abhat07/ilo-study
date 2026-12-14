import { useEffect, useState } from 'preact/hooks';
import { fmtMin } from '../learn/progress';
import { timeText } from './LectureList';
import { byModule, db, ensureModules, notifyChange, onDataChange } from '../db';
import type { Module } from '../types';
import { dueKeys, reviewable } from '../learn/points';
import { masteryMap } from '../engine/session';
import { TopBar, go, useAi } from './common';
import { Icon } from './Icon';
import { settings } from '../settings';
import { MasteryRing, greeting, themeFor, themeStyle } from './fun';
import { Doodles, DoodleFill } from './Doodles';
import { nucleosome, ribosome } from './artHome';
import { crossingOver } from './artGenetics';
import { Ring } from './Visual';
import { QUEST_XP, loadGame, type GameState } from '../engine/game';
import { lectureOverview, nextLecture, type LectureRow } from '../learn/overview';
import { loadReef, type ReefState } from '../reef/state';
import { ReefCard } from './Reef';
import { ExamCard } from './PlanPage';
import { TargetCard } from './TargetCard';
import { uploadsComplete } from '../plan/store';
import { BriefingCard } from './Briefing';
import { EssayNudge, essayReady } from './EssayNudge';
import { WeekReportHome } from './WeekReport';
import { EmptyState } from './EmptyState';

interface CardInfo {
  m: Module;
  files: number;
  ilos: number;
  due: number;
  fresh: number;
  mastery: number;
  secure: number;
  pendingIlos: boolean;
  lectures: LectureRow[];
  complete: boolean;
}

async function load(): Promise<{ cards: CardInfo[]; stats: GameState; reef: ReefState }> {
  const mods = await ensureModules();
  const cards: CardInfo[] = [];
  const ok = await reviewable();
  for (const m of mods.sort((a, b) => a.createdAt - b.createdAt)) {
    const [files, ilos, items] = await Promise.all([byModule('files', m.id), byModule('ilos', m.id), byModule('items', m.id)]);
    const active = items.filter((i) => i.status === 'active');
    const vals = Object.values(await masteryMap(m.id));
    cards.push({
      m,
      files: files.filter((f) => f.status === 'active').length,
      ilos: ilos.length,
      due: dueKeys(active.filter(ok)).size,
      fresh: active.filter((i) => i.seenCount === 0).length,
      mastery: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0,
      secure: vals.filter((v) => v >= 0.8).length,
      pendingIlos: m.iloStatus !== 'confirmed',
      lectures: await lectureOverview(m.id),
      complete: await uploadsComplete(m.id),
    });
  }
  const stats = await loadGame();
  return { cards, stats, reef: await loadReef(stats) };
}

/** One dashboard piece; on phones the columns dissolve and `n` keeps the usual top-to-bottom order. */
const O = ({ n, grow, children }: { n: number; grow?: boolean; children: preact.ComponentChildren }) => <div class={'dash-item' + (grow ? ' grow' : '')} style={{ order: n }}>{children}</div>;

export function Home() {
  const [data, setData] = useState<Awaited<ReturnType<typeof load>>>();
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setData(undefined); // only on first load and retry; data-change refreshes keep the dashboard on screen
    let alive = true;
    let timer: number | undefined;
    const run = () => {
      setLoadError(false);
      load().then((result) => {
        if (alive) setData(result);
      }).catch((error) => {
        console.error('Could not load the home screen', error);
        if (alive) setLoadError(true);
      });
    };
    run();
    const off = onDataChange(() => {
      clearTimeout(timer);
      timer = window.setTimeout(run, 150);
    });
    return () => {
      alive = false;
      off();
      clearTimeout(timer);
    };
  }, [retry]);
  const ai = useAi();
  const [adding, setAdding] = useState(false);
  const stats = data?.stats;
  return (
    <>
      <div class="has-doodles home-page">
      <Doodles />
      <TopBar title="ILO Study">
        <button class="btn sm ghost" onClick={() => go('/progress')}><Icon name="chart" size={13} /> Progress</button>
      </TopBar>
      {!data ? (
        <div class="wrap home-dash">
          {loadError ? (
            <EmptyState icon="cloud-alert" text="Home data could not be loaded." action={<button class="btn sm" onClick={() => setRetry((n) => n + 1)}>Try again</button>} />
          ) : (
            <EmptyState icon="sync" text="Loading your home screen…" />
          )}
        </div>
      ) : (
      <div class="wrap home-dash">
        {/* wide screens: three columns that each fit the window; what is left at the foot of a column shows a diagram */}
        <div class="dash-col c1">
        <div class="area a-plan">
          <O n={1}><EssayNudge ready={!!data && essayReady(data.cards)} /></O>
          <O n={2} grow><TargetCard /></O>
          <O n={8}>
        {ai && !ai.ready && ai.reason !== 'offline' && (
          <div class="notice small">
            {ai.message} {ai.reason !== 'cap-reached' && <a href="#/settings">Open settings</a>}
          </div>
        )}
          </O>
        </div>
        <div class="area a-me">
          <O n={5}>
        <div class="hero">
          <h2>{greeting()}{settings.getName() ? `, ${settings.getName()}` : ''}</h2>
          <p>
            {!stats ? '…' : stats.studiedToday
              ? 'You have already studied today. Another short round keeps it fresh.'
              : stats.streak > 0
                ? `Keep your ${stats.streak}-day streak alive: one short session is enough.`
                : 'Pick a module and press Start. 10–15 minutes is all it takes.'}
          </p>
          {stats && (
            <div class="lvl">
              <div class="badge-lv" title="Level">{stats.level.level}</div>
              <div class="meta">
                <div class="top"><span>{stats.level.title}</span><span>{stats.xp - stats.level.floor} / {stats.level.next - stats.level.floor} XP</span></div>
                <div class="bar"><span style={{ width: `${stats.level.progress * 100}%` }} /></div>
              </div>
            </div>
          )}
          <div class="stats">
            <div class="stat"><b><span>🔥</span> {stats?.streak ?? 0}</b><span>day streak{stats && stats.streakInfo.freezes > 0 ? ` · ❄️${stats.streakInfo.freezes}` : ''}</span></div>
            <div class="stat"><b>{stats?.goal.done ?? 0}<small style={{ fontSize: '0.8rem', opacity: 0.8 }}>/{stats?.goal.target ?? 20}</small></b><span>daily goal</span></div>
            <div class="stat"><b>+{stats?.todayXp ?? 0}</b><span>XP today</span></div>
          </div>
        </div>
          </O>
        </div>
        <div class="area a-badges">
          <O n={11}>{stats && <BadgeShelf g={stats} />}</O>
        </div>
          <DoodleFill art={ribosome} delay={0.4} />
        </div>
        <div class="dash-col c2">
        <div class="area a-reef">
          <O n={4}>{data && <ReefCard reef={data.reef} />}</O>
        </div>
        <div class="area a-mods">
          <O n={9} grow>
            {data?.cards.map((c) => <ModuleCard key={c.m.id} c={c} />)}
            {adding ? <AddModule onDone={() => setAdding(false)} /> : (
              <button class="btn ghost sm" onClick={() => setAdding(true)}><Icon name="plus" /> Add a module</button>
            )}
          </O>
        </div>
          <DoodleFill art={crossingOver} delay={0.8} />
        </div>
        <div class="dash-col c3">
        <div class="area a-info">
          <O n={3}><BriefingCard /></O>
          <O n={7}><ExamCard /></O>
          <O n={6}><WeekReportHome /></O>
        </div>
        <div class="area a-quests">
          <O n={10}>{stats && <Quests g={stats} />}</O>
        </div>
          <DoodleFill art={nucleosome} delay={1.2} />
        </div>
      </div>
      )}
      </div>
    </>
  );
}

function ModuleCard({ c }: { c: CardInfo }) {
  const theme = themeFor(c.m);
  const ready = !c.pendingIlos && c.ilos > 0;
  let status: preact.ComponentChildren;
  let action: { label: preact.ComponentChildren; path: string };
  if (c.files === 0) {
    status = <span class="muted">No material yet. Upload slides, transcripts and the ILO list.</span>;
    action = { label: <><Icon name="upload" /> Upload material</>, path: `/m/${c.m.id}/upload` };
  } else if (!ready) {
    status = <span class="muted">Check and confirm the ILOs so questions can be made.</span>;
    action = { label: <><Icon name="check" /> Confirm ILOs</>, path: `/m/${c.m.id}/ilos` };
  } else {
    const nl = nextLecture(c.lectures);
    const doneN = c.lectures.filter((r) => r.st.done).length;
    const withIlos = c.lectures.filter((r) => r.lecture.iloIds.length).length;
    const recapDue = c.lectures.reduce((n, r) => n + r.st.due, 0);
    status = (
      <>
        <div class="pill-row">
          <span class="pill"><Icon name="book" size={13} /> {doneN}/{withIlos} lectures complete</span>
          {recapDue > 0 && <span class="pill hot"><Icon name="clock" size={13} /> {recapDue} recap due</span>}
          <span class="pill"><Icon name="target" size={13} /> {c.secure}/{c.ilos} ILOs secure</span>
        </div>
        {c.lectures.length > 0 && (
          <div class="mini-rings" aria-label="Lecture progress">
            {c.lectures.filter((r) => r.lecture.iloIds.length).map((r) => (
              <button key={r.lecture.id} class={'mr' + (nl?.lecture.id === r.lecture.id ? ' now' : '')} title={`${r.lecture.title}: ${Math.round(r.st.frac * 100)}% · ${timeText(r)}`} onClick={() => go(`/m/${c.m.id}/l/${r.lecture.id}`)}>
                <Ring value={r.st.frac} size={34} stroke={4} label={r.lecture.number ? String(r.lecture.number) : '•'} />
              </button>
            ))}
          </div>
        )}
      </>
    );
    action = nl
      ? { label: `▶  ${nl.st.started ? 'Continue' : 'Start'} L${nl.lecture.number} · ${nl.lecture.title} · ≈${fmtMin(nl.st.started ? nl.mins.left : nl.mins.total)}`, path: `/m/${c.m.id}/l/${nl.lecture.id}` }
      : { label: recapDue ? <><Icon name="repeat" /> Recap ({recapDue} due)</> : <><Icon name="repeat" /> Mixed review</>, path: `/m/${c.m.id}/study` };
  }
  return (
    <div class="card module-card" style={themeStyle(theme)}>
      <a class="head" href={`#/m/${c.m.id}`} title="Lectures, progress, upload and mixed review">
        <div class="emoji" aria-hidden="true">{theme.emoji}</div>
        <div style={{ minWidth: '0px' }}>
          <div class="code">{c.m.id === c.m.short ? c.m.id : `${c.m.id} · ${c.m.short}`}</div>
          <h2>{c.m.name}</h2>
        </div>
        {ready && <MasteryRing value={c.mastery} theme={theme} />}
      </a>
      <div class="status">{status}</div>
      <button class="btn primary big" onClick={() => go(action.path)}>{action.label}</button>
      {c.files > 0 && (
        <div class="row" style={{ marginTop: '10px' }}>
          <button class="btn sm" onClick={() => go(`/m/${c.m.id}/upload`)}><Icon name="upload" /> Upload</button>
          <button class="btn sm" onClick={() => go(`/m/${c.m.id}`)}><Icon name="book" /> Lectures & progress</button>
          {ready && <button class="btn sm" onClick={() => go(`/m/${c.m.id}/study`)}><Icon name="repeat" /> Mixed review</button>}
        </div>
      )}
    </div>
  );
}

function AddModule({ onDone }: { onDone: () => void }) {
  const [id, setId] = useState('');
  const [short, setShort] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const save = async () => {
    const code = id.trim().toUpperCase();
    const sh = short.trim().toUpperCase();
    if (!code || !sh || !name.trim()) return setErr('Fill in all three fields.');
    if (!/^[A-Z0-9]{2,8}$/.test(sh)) return setErr('Short name: 2–8 letters or digits, e.g. BIP.');
    const d = await db();
    if (await d.get('modules', code)) return setErr('That module code already exists.');
    await d.put('modules', { id: code, short: sh, name: name.trim(), createdAt: Date.now(), updatedAt: Date.now(), iloStatus: 'none' });
    notifyChange();
    onDone();
  };
  return (
    <div class="card">
      <h2>Add a module</h2>
      <label class="field">Module code</label>
      <input type="text" placeholder="LIFE50025" value={id} onInput={(e) => setId(e.currentTarget.value)} />
      <label class="field">Short name (used in ILO ids)</label>
      <input type="text" placeholder="BIP" value={short} onInput={(e) => setShort(e.currentTarget.value)} />
      <label class="field">Full name</label>
      <input type="text" placeholder="Bioinformatics & Programming" value={name} onInput={(e) => setName(e.currentTarget.value)} />
      {err && <div class="err" style={{ marginTop: '8px' }}>{err}</div>}
      <div class="row" style={{ marginTop: '12px' }}>
        <button class="btn primary" onClick={save}>Add</button>
        <button class="btn" onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}

function Quests({ g }: { g: GameState }) {
  const done = g.quests.filter((q) => q.done).length;
  return (
    <div class="card">
      <div class="row spread"><h2><Icon name="flag" /> Daily quests</h2><span class="tag">{done}/3 · +{QUEST_XP} XP each</span></div>
      {g.quests.map((q) => (
        <div key={q.id} class={'quest' + (q.done ? ' done' : '')}>
          <span class="qe">{q.done ? <Icon name="check" size={18} /> : q.emoji}</span>
          <div class="qb">
            <div class="small" style={{ fontWeight: 700 }}>{q.label}</div>
            <div class="bar"><span style={{ width: `${(q.progress / q.target) * 100}%` }} /></div>
          </div>
          <span class="qx">{q.progress}/{q.target}</span>
        </div>
      ))}
      <p class="muted small" style={{ marginBottom: '0px' }}>New quests every day.</p>
    </div>
  );
}

function BadgeShelf({ g }: { g: GameState }) {
  const earned = g.badges.filter((b) => b.earned).length;
  return (
    <div class="card">
      <div class="row spread"><h2><Icon name="trophy" /> Badges</h2><span class="tag">{earned}/{g.badges.length}</span></div>
      <div class="badges">
        {g.badges.map((b) => (
          <div key={b.id} class={'bdg ' + (b.earned ? 'earned' : 'locked')} title={b.desc}>
            <div class="be">{b.earned ? b.emoji : <Icon name="lock" size={20} />}</div>
            <div class="bn">{b.name}</div>
          </div>
        ))}
      </div>
      <p class="muted small badge-hint" style={{ marginBottom: '0px' }}>Hover or long-press a badge to see how to earn it.</p>
    </div>
  );
}
