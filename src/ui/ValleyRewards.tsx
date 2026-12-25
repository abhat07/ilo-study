import type { NextReward } from '../valley/next';
import type { ValleyState } from '../valley/state';
import { Icon } from './Icon';
import { stillOf } from './ValleyPick';
import { animalFor } from '../valley/state';

export function RewardRow({ what, note, need, animal, progress, path, onOpen }: NextReward & { onOpen?: (id: string) => void }) {
  const body = <><span class="reward-picture">{animal ? <img src={stillOf(animal)} alt="" /> : <Icon name="valley" size={18} />}</span><span class="reward-copy"><b>{what}</b><small>{need}</small>{progress !== undefined && <i class="reward-progress" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} /></i>}</span><small class="reward-note">{note}</small></>;
  if (animal && onOpen) return <button type="button" class="reward-row" aria-haspopup="dialog" onClick={() => onOpen(animal)}>{body}</button>;
  return path ? <a class="reward-row" href={path}>{body}</a> : <div class="reward-row">{body}</div>;
}

const arrivalDate = (at: number, now: number) => {
  const d = new Date(at), today = new Date(now); today.setHours(0, 0, 0, 0);
  const then = new Date(at); then.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - then.getTime()) / 86_400_000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? d.toLocaleDateString('en-GB', { weekday: 'long' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

export function NewArrivals({ state, onOpen }: { state: ValleyState; onOpen?: (id: string) => void }) {
  return <section class="reward-list"><h2>New in your valley</h2>{state.recent.length ? state.recent.map((r) => {
    const animal = animalFor(r.id), body = <><span class="reward-picture">{animal ? <img src={stillOf(r.id)} alt="" /> : <Icon name="valley" size={18} />}</span><span class="reward-copy"><b>{r.name}</b><small>{r.how}</small></span><small class="reward-note">{arrivalDate(r.at, Date.now())}</small></>;
    return animal && onOpen ? <button type="button" class="reward-row" aria-haspopup="dialog" key={r.key} onClick={() => onOpen(r.id)}>{body}</button> : <a class="reward-row" href="#/valley" key={r.key}>{body}</a>;
  }) : <p class="muted">No animals yet. Finish a lecture and its animal moves in.</p>}</section>;
}

export function ComingNext({ rewards, onOpen }: { rewards: NextReward[]; onOpen?: (id: string) => void }) {
  return <section class="reward-list"><h2>Coming next <a class="reward-see-all" href="#/valley/next">See all</a></h2>{rewards.length ? rewards.slice(0, 3).map(({ key, ...r }) => <RewardRow key={key} {...r} path={r.path ?? '#/valley/next'} onOpen={onOpen} />) : <p class="muted">No rewards to earn just now.</p>}</section>;
}
