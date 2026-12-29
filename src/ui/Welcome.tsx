import { useEffect, useState } from 'preact/hooks';
import { byModule, ensureModules } from '../db';
import { loadGame } from '../engine/game';
import { loadValley } from '../valley/state';
import { VALLEY_SHOWN } from '../valley/shown';
import { examDate } from '../plan/store';
import { loadTarget } from '../plan/target';
import { settings } from '../settings';
import { examDaysText, greeting } from '../welcome';
import { useLive } from './common';
import { todayLine } from './Home';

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
    const valley = VALLEY_SHOWN ? await loadValley(game) : undefined;
    return {
      target,
      game,
      exams,
      firstExam: exams.filter((exam) => exam.date).map((exam) => exam.date).sort()[0] ?? '',
      yesterdayScore: attempts.length
        ? Math.round(attempts.reduce((sum, attempt) => sum + attempt.score, 0) / attempts.length * 100)
        : undefined,
      ...(VALLEY_SHOWN && valley ? { valleyNote: valley.creatures ? `${valley.creatures} ${valley.creatures === 1 ? 'animal' : 'animals'} in your valley` : undefined } : {}),
    };
  });

  const now = new Date();
  const enter = () => { setLeaving(true); onLeave?.(); };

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
      {/* contents fade in once the data is ready, instead of numbers popping into an empty card */}
      <div class={`welcome-inner${data ? ' ready' : ''}`}>
        <div class="welcome-date">
          Welcome to Cortex · {now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        </div>
        <h1>{greeting(now, data?.firstExam)}{settings.getName() ? `, ${settings.getName()}` : ''}</h1>
        <p class="welcome-exams">{examDaysText(now, data?.exams ?? [])}</p>

{data && <p class="welcome-today">{todayLine(data.target)}</p>}
        {data && <p class="welcome-summary">{[`${data.game.streak} day streak`, data.yesterdayScore === undefined ? '' : `yesterday ${data.yesterdayScore}%`, data.valleyNote].filter(Boolean).join(' · ')}</p>}
        <div class="welcome-actions">
          <button class="btn primary" onClick={enter}>Continue</button>
        </div>
      </div>
    </div>
  );
}
