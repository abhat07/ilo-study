import { greeting } from '../welcome';
import { settings } from '../settings';
import { TARGET_XP } from '../plan/target';
import type { ReefState } from '../reef/state';
import type { ComponentChildren } from 'preact';
import { themeFor } from './fun';

interface ExamPill { short: string; date: string }

export function NeuralHero({
  now, exams, streak, todayXp, yesterday, reef, aiMessage,
  summary,
}: {
  now: Date;
  exams: ExamPill[];
  streak: number;
  todayXp: number;
  yesterday?: number;
  reef?: ReefState;
  aiMessage?: string;
  summary: ComponentChildren;
}) {
  const firstExam = exams.filter((exam) => exam.date).sort((a, b) => a.date.localeCompare(b.date))[0]?.date;
  const reefAlert = reef && (reef.pending.length > 0 || reef.weather.level > 0 || reef.game.streakInfo.bleach > 0);
  return <header class="neural-hero" id="neural-hero">
    <div class="neural-hero-left">
      <div class="neural-stamp"><i />
        <span>{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · {now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
      </div>
      <h1>{greeting(now, firstExam)}{settings.getName() ? `, ${settings.getName()}` : ''}.</h1>
      <p class="neural-summary">{summary}</p>
      <div class="neural-eeg">
        <small>Today’s activity</small>
        <svg viewBox="0 0 360 34" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="neural-eeg-gradient"><stop offset="0" stop-color="var(--brand-3)" stop-opacity="0"/><stop offset=".3" stop-color="var(--brand-3)"/><stop offset=".7" stop-color="var(--brand)"/><stop offset="1" stop-color="var(--bad)"/></linearGradient></defs><path /></svg>
      </div>
    </div>
    <div class="neural-hero-right">
      <div class="neural-exams">
        {exams.filter((exam) => exam.date).map((exam) => {
          const [year, month, day] = exam.date.split('-').map(Number);
          const date = new Date(year, month - 1, day);
          const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          const left = Math.round((date.getTime() - today.getTime()) / 86_400_000), days = Math.max(0, left);
          const circumference = 2 * Math.PI * 13;
          const style = { '--exam-color': themeFor({ short: exam.short }).accent } as any;
          return <div class="neural-exam" key={exam.short} style={style}>
            <svg viewBox="0 0 34 34" aria-hidden="true"><circle class="track" cx="17" cy="17" r="13"/><circle cx="17" cy="17" r="13" stroke-dasharray={`${circumference * (1 - Math.min(1, days / 60))} ${circumference}`} /></svg>
            <div><b>{exam.short} · {left < 0 ? 'done' : left === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'}`}</b><small>{date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</small></div>
          </div>;
        })}
      </div>
      <div class="neural-readouts">
        <div><b data-count={streak}>0</b><small>day streak</small></div>
        <div><b data-count={todayXp}>0</b><small>/ {TARGET_XP} XP today</small></div>
        {yesterday !== undefined && <div><b data-count={yesterday} data-suffix="%">0</b><small>right yesterday</small></div>}
      </div>
      <div class="neural-hero-chips">
        <button class="chip" onClick={() => dispatchEvent(new Event('open-command-palette'))}>Search <kbd>⌘K</kbd></button>
        {reefAlert && <a class="chip neural-reef-alert" href="#/reef">{reef.pending.length ? 'Choose a reef creature' : 'Reef needs attention'}</a>}
        {aiMessage && <a class="chip" href="#/settings">{aiMessage}</a>}
      </div>
    </div>
  </header>;
}
