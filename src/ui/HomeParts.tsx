import { useState } from 'preact/hooks';
import { byModule, db, ensureModules, notifyChange } from '../db';
import { dueKeys, reviewable } from '../learn/points';
import { endOfToday } from '../engine/scheduler';
import { masteryMap } from '../engine/session';
import { loadGame, type GameState } from '../engine/game';
import { lectureOverview, type LectureRow } from '../learn/overview';
import { loadValley, type ValleyState } from '../valley/state';
import { VALLEY_SHOWN } from '../valley/shown';
import { examDate, uploadsComplete } from '../plan/store';
import { daysToExam } from '../plan/deadline';
import { todaysLectures, type Target, type TargetModule } from '../plan/target';
import { reviewForecast } from '../plan/target';
import type { Module } from '../types';
import { REVIEWS_IN_ANKI, ankiStatus } from '../anki';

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
  /** exam date, YYYY-MM-DD ('' = none) */
  exam: string;
}

export type HomeData = Awaited<ReturnType<typeof load>>;

export interface TodayTask { key: string; short: string; label: string; minutes: number; done: boolean; path: string }
const callIt = (m: TargetModule) => (m.name && !m.name.includes(' ') ? m.name : m.short);
export const reviewLabel = (m: TargetModule) => (m.toDo ? `Start ${callIt(m)} review` : `${callIt(m)} reviews done`);
/** Time for the reviews still to do today, at your own speed. */
export const reviewMinutes = (m: TargetModule) => Math.ceil(((m.dueMinutes ?? 0) * m.toDo) / (m.dueNow || 1));
export function targetTasks(target?: Target | null): TodayTask[] {
  if (!target) return [];
  const all = target.modules.flatMap((module) => {
    const tasks: TodayTask[] = [];
    if (module.reviewGoal > 0 || module.dueNow) tasks.push({ key: `${module.id}-reviews`, short: module.short, label: REVIEWS_IN_ANKI ? `${module.short} Anki reviews` : reviewLabel(module), minutes: reviewMinutes(module), done: !module.toDo, path: REVIEWS_IN_ANKI ? '/anki' : `/m/${module.id}/review` });
    const lectures = todaysLectures(module);
    for (const l of lectures) {
      const label = l.label.startsWith(module.short) ? l.label : `${module.short} ${l.label}`;
      tasks.push({ key: `${module.id}-${l.label}`, short: module.short, label: `Learn: ${label}${l.to < 0.999 ? `, up to ${Math.round(l.to * 100)}%` : ''}`, minutes: l.minutes, done: false, path: l.path });
    }
    if (module.goal > 0 && !lectures.length) tasks.push({ key: `${module.id}-learnt`, short: module.short, label: `${callIt(module)} lectures done`, minutes: 0, done: true, path: `/m/${module.id}` });
    return tasks;
  });
  // every module's due reviews come before any new lecture
  const isReview = (t: TodayTask) => t.key.endsWith('-reviews');
  return [...all.filter(isReview), ...all.filter((t) => !isReview(t))];
}
export function targetStart(target?: Target | null) {
  const tasks = targetTasks(target);
  const first = tasks.find((task) => !task.done);
  return first ? { path: first.path, label: first.label } : undefined;
}

export function ReviewForecast({ data }: { data: HomeData }) {
  const bars = [data.cards.reduce((sum, card) => sum + card.due, 0), ...data.forecast.slice(0, 6)];
  const max = Math.max(1, ...bars);
  return <article class="card forecast-card">
    <h3>{REVIEWS_IN_ANKI ? 'Anki · due today' : 'Reviews · next 7 days'}</h3>
    <div class="mock-bars" role="img" aria-label={`Reviews due: ${bars.join(', ')}`}>
      {bars.map((value, index) => {
        const date = new Date(); date.setDate(date.getDate() + index);
        const height = Math.max(3, value / max * 110);
        return <div class={index === 0 ? 'today' : ''} key={index}><span>{value}</span><i style={{ height: `${height}px` }} /><small>{date.toLocaleDateString('en-GB', { weekday: 'short' })}</small></div>;
      })}
    </div>
  </article>;
}

export async function load(): Promise<{ cards: CardInfo[]; stats: GameState; valley?: ValleyState; forecast: number[] }> {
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
    const exam = await examDate(module.id);
    const masteryValues = Object.values(await masteryMap(module.id));

    cards.push({
      m: module,
      files: files.filter((file) => file.status === 'active').length,
      ilos: ilos.length,
      due: REVIEWS_IN_ANKI ? (ankiStatus()?.due[module.id] ?? 0) : dueKeys(activeItems.filter(canReview), endOfToday()).size,
      fresh: daysToExam(exam) < 0 ? 0 : activeItems.filter((item) => item.seenCount === 0).length,
      mastery: masteryValues.length
        ? masteryValues.reduce((sum, value) => sum + value, 0) / masteryValues.length
        : 0,
      secure: masteryValues.filter((value) => value >= 0.8).length,
      pendingIlos: module.iloStatus !== 'confirmed',
      lectures: await lectureOverview(module.id),
      complete: await uploadsComplete(module.id),
      exam,
    });
  }

  const stats = await loadGame();
  const allItems = (await Promise.all(modules.map((module) => byModule('items', module.id))))
    .flat()
    .filter((item) => item.status === 'active');

  return {
    cards,
    stats,
    valley: VALLEY_SHOWN ? await loadValley(stats) : undefined,
    forecast: reviewForecast(allItems.filter(canReview), Date.now(), 7),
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
