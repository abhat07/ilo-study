import { useState } from 'preact/hooks';
import { byModule, db, ensureModules, notifyChange } from '../db';
import { dueKeys, reviewable } from '../learn/points';
import { masteryMap } from '../engine/session';
import { QUEST_XP, loadGame, type GameState } from '../engine/game';
import { lectureOverview, type LectureRow } from '../learn/overview';
import { loadReef, type ReefState } from '../reef/state';
import { uploadsComplete } from '../plan/store';
import { reviewForecast } from '../plan/target';
import type { Module } from '../types';
import { Icon } from './Icon';

export interface CardInfo {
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

export async function load(): Promise<{ cards: CardInfo[]; stats: GameState; reef: ReefState; forecast: number[] }> {
  const modules = await ensureModules();
  const cards: CardInfo[] = [];
  const canReview = await reviewable();

  for (const module of modules.sort((a, b) => a.createdAt - b.createdAt)) {
    const [files, ilos, items] = await Promise.all([
      byModule('files', module.id),
      byModule('ilos', module.id),
      byModule('items', module.id),
    ]);
    const activeItems = items.filter((item) => item.status === 'active');
    const masteryValues = Object.values(await masteryMap(module.id));

    cards.push({
      m: module,
      files: files.filter((file) => file.status === 'active').length,
      ilos: ilos.length,
      due: dueKeys(activeItems.filter(canReview)).size,
      fresh: activeItems.filter((item) => item.seenCount === 0).length,
      mastery: masteryValues.length
        ? masteryValues.reduce((sum, value) => sum + value, 0) / masteryValues.length
        : 0,
      secure: masteryValues.filter((value) => value >= 0.8).length,
      pendingIlos: module.iloStatus !== 'confirmed',
      lectures: await lectureOverview(module.id),
      complete: await uploadsComplete(module.id),
    });
  }

  const stats = await loadGame();
  const allItems = (await Promise.all(modules.map((module) => byModule('items', module.id))))
    .flat()
    .filter((item) => item.status === 'active');

  return {
    cards,
    stats,
    reef: await loadReef(stats),
    forecast: reviewForecast(allItems, Date.now(), 7),
  };
}

export function AddModule({ onDone }: { onDone: () => void }) {
  const [id, setId] = useState('');
  const [short, setShort] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const save = async () => {
    const code = id.trim().toUpperCase();
    const sh = short.trim().toUpperCase();
    if (!code || !sh || !name.trim()) {
      setErr('Fill in all three fields.');
      return;
    }
    if (!/^[A-Z0-9]{2,8}$/.test(sh)) {
      setErr('Short name: 2–8 letters or digits, e.g. BIP.');
      return;
    }
    const d = await db();
    if (await d.get('modules', code)) {
      setErr('That module code already exists.');
      return;
    }
    await d.put('modules', { id: code, short: sh, name: name.trim(), createdAt: Date.now(), updatedAt: Date.now(), iloStatus: 'none' });
    notifyChange();
    onDone();
  };
  return (
    <div class="card">
      <h2>Add a module</h2>
      <label class="field">Module code</label>
      <input
        type="text"
        placeholder="LIFE50025"
        value={id}
        onInput={(event) => setId(event.currentTarget.value)}
      />
      <label class="field">Short name (used in ILO ids)</label>
      <input
        type="text"
        placeholder="BIP"
        value={short}
        onInput={(event) => setShort(event.currentTarget.value)}
      />
      <label class="field">Full name</label>
      <input
        type="text"
        placeholder="Bioinformatics & Programming"
        value={name}
        onInput={(event) => setName(event.currentTarget.value)}
      />
      {err && <div class="err" style={{ marginTop: '8px' }}>{err}</div>}
      <div class="row" style={{ marginTop: '12px' }}>
        <button class="btn primary" onClick={save}>
          Add
        </button>
        <button class="btn" onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export function Quests({ g }: { g: GameState }) {
  const done = g.quests.filter((q) => q.done).length;
  return (
    <div class="card">
      <div class="row spread">
        <h2><Icon name="flag" /> Daily quests</h2>
        <span class="tag">{done}/3 · +{QUEST_XP} XP each</span>
      </div>
      {g.quests.map((q) => (
        <div key={q.id} class={'quest' + (q.done ? ' done' : '')}>
          <span class="qe">
            {q.done ? <Icon name="check" size={18} /> : q.emoji}
          </span>
          <div class="qb">
            <div class="small" style={{ fontWeight: 700 }}>
              {q.label}
            </div>
            <div class="bar">
              <span style={{ width: `${(q.progress / q.target) * 100}%` }} />
            </div>
          </div>
          <span class="qx">
            {q.progress}/{q.target}
          </span>
        </div>
      ))}
      <p class="muted small" style={{ marginBottom: '0px' }}>New quests every day.</p>
    </div>
  );
}

export function BadgeShelf({ g }: { g: GameState }) {
  const earned = g.badges.filter((b) => b.earned).length;
  return (
    <div class="card">
      <div class="row spread">
        <h2><Icon name="trophy" /> Badges</h2>
        <span class="tag">{earned}/{g.badges.length}</span>
      </div>
      <div class="badges">
        {g.badges.map((b) => (
          <div key={b.id} class={'bdg ' + (b.earned ? 'earned' : 'locked')} title={b.desc}>
            <div class="be">
              {b.earned ? b.emoji : <Icon name="lock" size={20} />}
            </div>
            <div class="bn">{b.name}</div>
          </div>
        ))}
      </div>
      <p class="muted small badge-hint" style={{ marginBottom: '0px' }}>Hover or long-press a badge to see how to earn it.</p>
    </div>
  );
}
