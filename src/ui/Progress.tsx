/** Progress: all-time totals and the last week, for all modules and one module at a time. */
import { db, ensureModules } from '../db';
import { lastDays, lecturesDone, totals, type Totals } from '../learn/tracker';
import { TopBar, useLive } from './common';
import { ModTag } from './fun';

async function load() {
  const d = await db();
  const [mods, attempts, items, sections, lectures] = await Promise.all([
    ensureModules(),
    d.getAll('attempts'),
    d.getAll('items'),
    d.getAll('sections'),
    d.getAll('lectures'),
  ]);
  const done = lecturesDone(lectures, sections, items, attempts);
  const rows = [{ name: 'All modules', short: undefined as string | undefined, ...totals(attempts, [...done.values()].reduce((s, n) => s + n, 0)) }];
  for (const m of mods.sort((a, b) => a.createdAt - b.createdAt)) {
    rows.push({
      name: m.short,
      short: m.short,
      ...totals(attempts.filter((a) => a.moduleId === m.id), done.get(m.id) ?? 0),
    });
  }
  return { rows, week: lastDays(attempts) };
}

const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)}%`);
const conf = (x: number | null) => (x === null ? '–' : `${x.toFixed(1)} / 4`);

function Row({ name, short, t }: { name: string; short?: string; t: Totals }) {
  return (
    <tr>
      <td>{short ? <ModTag short={short} /> : name}</td>
      <td>{t.minutes} min</td>
      <td>{t.answers}</td>
      <td>{t.reviews}</td>
      <td>{t.newItems}</td>
      <td>{t.lectures}</td>
      <td>{pct(t.accuracy)}</td>
      <td>{conf(t.confidence)}</td>
    </tr>
  );
}

export function ProgressPage() {
  const data = useLive(load);
  return (
    <>
      <TopBar title="Progress" back="/" />
      <div class="wrap">
        <div class="card">
          <h3>All time</h3>
          {!data ? <p class="muted">Loading…</p> : (
            <table class="spend">
              <thead>
                <tr><th>Module</th><th>Study time</th><th>Answers</th><th>Reviews</th><th>New</th><th>Lectures done</th><th>Accuracy</th><th>Confidence</th></tr>
              </thead>
              <tbody>{data.rows.map((r) => <Row key={r.name} name={r.name} short={r.short} t={r} />)}</tbody>
            </table>
          )}
          <p class="small muted">Study time counts from each answer (five minutes at most), so time on the home screen does not count. Accuracy is answers scored 70% or more. Confidence is your 1–4 pick.</p>
        </div>
        {data && (
          <div class="card">
            <h3>Last 7 days</h3>
            <table class="spend">
              <thead><tr><th>Day</th><th>Study time</th><th>Answers</th><th>Reviews</th></tr></thead>
              <tbody>
                {data.week.map((r) => (
                  <tr key={r.key}>
                    <td>{r.key}</td>
                    <td>{r.minutes} min</td>
                    <td>{r.answers}</td>
                    <td>{r.reviews}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
