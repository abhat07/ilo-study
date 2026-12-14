import { useEffect, useState } from 'preact/hooks';
import { byModule, ensureModules } from '../db';
import { loadGame } from '../engine/game';
import { loadReef } from '../reef/state';
import { examDate } from '../plan/store';
import { fmtLectures, loadTarget } from '../plan/target';
import { settings } from '../settings';
import { examDaysText, greeting } from '../welcome';
import { go, useLive } from './common';

const FACTS = [
  'Mitochondria have their own genome, inherited maternally in humans.',
  'A mature human red blood cell has no nucleus.',
  'Enzymes lower activation energy; they do not change reaction equilibrium.',
  'DNA polymerases add nucleotides to a growing strand in the 5′ to 3′ direction.',
];

export function Welcome({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const data = useLive(async () => {
    const [target, game, modules] = await Promise.all([loadTarget(), loadGame(), ensureModules()]);
    const exams = await Promise.all(modules.map(async (module) => ({
      label: module.short,
      date: await examDate(module.id),
    })));

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(0, 0, 0, 0);
    const tomorrow = new Date(yesterday);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const attempts = (await Promise.all(modules.map((module) => byModule('attempts', module.id))))
      .flat()
      .filter((attempt) => attempt.at >= yesterday.getTime() && attempt.at < tomorrow.getTime() && !attempt.elaboration);
    const reef = await loadReef(game);

    return {
      target,
      game,
      exams,
      firstExam: exams.filter((exam) => exam.date).map((exam) => exam.date).sort()[0] ?? '',
      yesterdayScore: attempts.length
        ? Math.round(attempts.reduce((sum, attempt) => sum + attempt.score, 0) / attempts.length * 100)
        : undefined,
      reefNote: reef.creatures ? `${reef.creatures} creatures in the reef` : undefined,
    };
  });

  const now = new Date();
  const startModule = data?.target?.modules[0];
  const startPath = startModule && (startModule.dueNow
    ? `/m/${startModule.id}/study`
    : startModule.next?.path ?? `/m/${startModule.id}/study`);
  const enter = () => setLeaving(true);
  const dayIndex = Math.floor(now.getTime() / 86_400_000);

  useEffect(() => {
    if (!leaving) return;
    const timeout = window.setTimeout(onDone, 300);
    return () => window.clearTimeout(timeout);
  }, [leaving, onDone]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || !startPath) return;
      go(startPath);
      enter();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [startPath]);

  return (
    <div class={`cortex-welcome${leaving ? ' entered' : ''}`} id="welcome">
      <div class="welcome-orbs" aria-hidden="true"><i /><i /><i /></div>
      <div class="welcome-inner">
        <div class="welcome-date">
          {now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        </div>
        <h1>{greeting(now, data?.firstExam)}{settings.getName() ? `, ${settings.getName()}` : ''}</h1>
        <p class="welcome-exams"><span class="welcome-dot" />{examDaysText(now, data?.exams ?? [])}</p>

        <section class="glass-card welcome-today">
          <h2>Today</h2>
          {data?.target?.modules.map((module) => (
            <div key={module.id}>
              {module.reviewGoal > 0 && (
                <div class="welcome-task">
                  <span class={`welcome-tick${module.reviewsHit ? ' done' : ''}`}>{module.reviewsHit ? '✓' : ''}</span>
                  <span>{module.short} · {module.reviewsDone}/{module.reviewGoal} reviews</span>
                  <small>{module.reviewGoal} min</small>
                </div>
              )}
              {module.goal > 0 && (
                <div class="welcome-task">
                  <span class={`welcome-tick${module.doneToday >= module.goal ? ' done' : ''}`}>{module.doneToday >= module.goal ? '✓' : ''}</span>
                  <span>{module.next?.label ?? `${module.short} lectures`} · {fmtLectures(module.doneToday)} / {fmtLectures(module.goal)}</span>
                  <small>{Math.max(5, Math.round(module.goal * 20))} min</small>
                </div>
              )}
            </div>
          ))}
          <div class="welcome-total">
            Total · {data?.target
              ? data.target.modules.reduce((sum, module) => sum + module.reviewGoal + (module.goal > 0 ? Math.max(5, Math.round(module.goal * 20)) : 0), 0)
              : '…'} min
          </div>
        </section>

        <div class="welcome-stats">
          <div class="glass-card"><b>{data?.game.streak ?? '—'}</b><small>day streak</small></div>
          {data?.yesterdayScore !== undefined && (
            <div class="glass-card"><b>{data.yesterdayScore}%</b><small>yesterday’s score</small></div>
          )}
          {data?.reefNote && <div class="glass-card"><b>Reef</b><small>{data.reefNote}</small></div>}
        </div>

        <p class="welcome-fact"><b>Biology fact</b> · {FACTS[((dayIndex % FACTS.length) + FACTS.length) % FACTS.length]}</p>
        <div class="welcome-actions">
          <button class="btn primary" onClick={() => { if (startPath) go(startPath); enter(); }}>Start studying</button>
          <button class="btn" onClick={enter}>Dashboard</button>
        </div>
      </div>
    </div>
  );
}
