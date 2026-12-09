/** How well your confidence matches your answers, and the outcomes that feel known but aren't. */
import { blindSpots, calibrationCurve, CONF_LABEL } from '../engine/mastery';
import type { Attempt, Ilo } from '../types';
import { Icon } from './Icon';

export function CalibrationCard({ attempts, ilos }: { attempts: Attempt[]; ilos: Ilo[] }) {
  const curve = calibrationCurve(attempts);
  if (curve.reduce((n, b) => n + b.n, 0) < 10) return null;
  const spots = blindSpots(attempts, ilos.map((i) => i.id)).slice(0, 5);
  const byId = new Map(ilos.map((i) => [i.id, i]));
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return (
    <div class="card">
      <h2><Icon name="target" /> How sure vs how right</h2>
      <p class="small muted">Each bar is how often you were right when you picked that confidence. The line marks where it should be.</p>
      <div class="calib">
        {curve.map((b) => {
          const gap = b.right - b.said;
          const tone = gap < -0.1 ? 'over' : gap > 0.1 ? 'under' : 'good';
          return (
            <div class="calib-row" key={b.conf}>
              <span class="small">{CONF_LABEL[b.conf]} <span class="muted">({b.n})</span></span>
              <div class="calib-track" role="img" aria-label={`${CONF_LABEL[b.conf]}: you aim for ${pct(b.said)}, you were right ${pct(b.right)}`}>
                <div class={`calib-bar ${tone}`} style={{ width: pct(b.right) }} />
                <div class="calib-aim" style={{ left: pct(b.said) }} />
              </div>
              <span class="small">{pct(b.right)} <span class="muted">/ {pct(b.said)}</span></span>
            </div>
          );
        })}
      </div>
      {spots.length > 0 && (
        <>
          <h3 class="small" style={{ marginTop: '14px' }}>Blind spots: you feel sure, but they keep slipping</h3>
          <ul class="small">
            {spots.map((s) => (
              <li key={s.iloId}>
                <b>{s.iloId}</b> {byId.get(s.iloId)?.text} <span class="muted">· wrong {s.wrong} of {s.sure} times you were sure</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
