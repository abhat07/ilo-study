import { useEffect, useState } from 'preact/hooks';
import { byModule, ensureModules } from '../db';
import { loadGame } from '../engine/game';
import { loadReef } from '../reef/state';
import { examDate } from '../plan/store';
import { fmtLectures, loadTarget, learnMinutes } from '../plan/target';
import { fmtMin } from '../learn/progress';
import { targetMetrics } from './neural/summary';
import { settings } from '../settings';
import { examDaysText, greeting } from '../welcome';
import { useLive } from './common';

const FACTS = [
  'Mitochondria have their own genome, inherited maternally in humans.',
  'A mature human red blood cell has no nucleus.',
  'Enzymes lower activation energy; they do not change reaction equilibrium.',
  'DNA polymerases add nucleotides to a growing strand in the 5′ to 3′ direction.',
];

export function Welcome({ onDone, onLeave }: { onDone: () => void; onLeave?: () => void }) {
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
  const enter = () => { setLeaving(true); onLeave?.(); };
  const dayIndex = Math.floor(now.getTime() / 86_400_000);

  useEffect(() => {
    if (!leaving) return;
    const timeout = window.setTimeout(onDone, 800);
    return () => window.clearTimeout(timeout);
  }, [leaving, onDone]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return;
      enter();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  return (
    <div class={`cortex-welcome${leaving ? ' entered' : ''}`} id="welcome">
      <div class="welcome-orbs" aria-hidden="true"><i /><i /><i /></div>
      {/* contents fade in once the data is ready, instead of numbers popping into an empty card */}
      <div class={`welcome-inner${data ? ' ready' : ''}`}>
        <div class="welcome-date">
          {now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        </div>
        <h1>{greeting(now, data?.firstExam)}{settings.getName() ? `, ${settings.getName()}` : ''}</h1>
        <p class="welcome-exams"><span class="welcome-dot" />{examDaysText(now, data?.exams ?? [])}</p>

        <section class="glass-card welcome-today">
          <h2>Today</h2>
          {data?.target?.modules.map((module) => (
            <div key={module.id}>
              {(module.reviewGoal > 0 || module.toDo > 0) && (
                <div class="welcome-task">
                  <span class={`welcome-tick${module.toDo ? '' : ' done'}`}>{module.toDo ? '' : '✓'}</span>
                  <span>{module.short} · {module.toDo ? `${module.toDo} review${module.toDo === 1 ? '' : 's'} to do` : 'reviews done'}</span>
                  {module.toDo > 0 && <small>{module.toDo} min</small>}
                </div>
              )}
              {module.goal > 0 && (
                <div class="welcome-task">
                  <span class={`welcome-tick${module.doneToday >= module.goal ? ' done' : ''}`}>{module.doneToday >= module.goal ? '✓' : ''}</span>
                  <span>{module.next?.label ?? `${module.short} lectures`} · {fmtLectures(module.doneToday)} / {fmtLectures(module.goal)}</span>
                  <small>{fmtMin(learnMinutes(module))}</small>
                </div>
              )}
            </div>
          ))}
          <div class="welcome-total">
            Total · {data?.target
              ? (targetMetrics(data.target).minutes ? fmtMin(targetMetrics(data.target).minutes) : '0 min')
              : '…'}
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
          <button class="btn primary" onClick={enter}>Continue</button>
        </div>
      </div>
    </div>
  );
}
