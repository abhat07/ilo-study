/** Boss quiz for a finished lecture (engine/boss.ts): 5 hardest questions, all right in one go wins a rare creature. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { byModule, db, kvGet, notifyChange } from '../db';
import { BOSS_PREFIX, BOSS_SIZE, bossStatus, pickBoss, type BossRec } from '../engine/boss';
import { endSession, startSession, type SessionCtx } from '../engine/session';
import { BOSS_CREATURES } from '../reef/catalogue';
import { syncNow } from '../sync/sync';
import type { Ilo, Item, Lecture } from '../types';
import { Spinner, TopBar, go, useLive } from './common';
import { confetti } from './fun';
import { QuestionCard } from './QuestionCard';
import { FocusMode } from './Focus';
import { Icon } from './Icon';

const winsSoFar = async () => {
  const d = await db();
  const keys = (await d.getAllKeys('kv')).map(String).filter((k) => k.startsWith(BOSS_PREFIX));
  return (await Promise.all(keys.map((k) => d.get('kv', k) as Promise<BossRec | undefined>))).filter((r) => r?.won).length;
};

/** The boss button on a finished lecture: what state the boss is in. */
export function BossButton({ lecture }: { lecture: Lecture }) {
  const rec = useLive(() => kvGet<BossRec | null>(BOSS_PREFIX + lecture.id, null), [lecture.id]);
  if (rec === undefined) return null; // still loading
  const st = bossStatus(rec ?? undefined);
  if (st === 'won') return <p class="small center"><Icon name="shield" size={14} /> Boss beaten. Its trophy lives in your reef.</p>;
  if (st === 'wait') return <p class="small center muted"><Icon name="shield" size={14} /> The boss got away today. It's back tomorrow with a fresh set.</p>;
  return (
    <button class="btn big boss-btn" style={{ marginTop: '8px' }} onClick={() => go(`/m/${lecture.moduleId}/l/${lecture.id}/boss`)}>
      <Icon name="shield" size={16} /> Fight the boss: {BOSS_SIZE} hardest questions, all right wins a rare creature
    </button>
  );
}

type Phase = 'loading' | 'intro' | 'fight' | 'won' | 'lost' | 'blocked';

export function Boss({ moduleId, lectureId }: { moduleId: string; lectureId: string }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [msg, setMsg] = useState('');
  const [picks, setPicks] = useState<Item[]>([]);
  const [k, setK] = useState(0);
  const [ilos, setIlos] = useState<Map<string, Ilo>>(new Map());
  const [lecture, setLecture] = useState<Lecture | null>(null);
  const [prize, setPrize] = useState('');
  const scores = useRef<number[]>([]);
  const ctx = useRef<SessionCtx | null>(null);
  const rec = useRef<BossRec | undefined>(undefined);

  useEffect(() => {
    (async () => {
      try {
      const d = await db();
      const L = await d.get('lectures', lectureId);
      if (!L) return go(`/m/${moduleId}`);
      setLecture(L);
      const [items, attempts, iloList] = await Promise.all([byModule('items', moduleId), byModule('attempts', moduleId), byModule('ilos', moduleId)]);
      setIlos(new Map(iloList.map((i) => [i.id, i])));
      rec.current = await kvGet<BossRec | undefined>(BOSS_PREFIX + lectureId, undefined);
      const st = bossStatus(rec.current);
      if (st !== 'ready') { setMsg(st === 'won' ? 'You already beat this boss.' : 'The boss got away today. Come back tomorrow for a fresh set.'); return setPhase('blocked'); }
      const p = pickBoss(items.filter((i) => i.lectureId === lectureId), attempts, rec.current?.used);
      if (p.length < BOSS_SIZE) { setMsg(`The boss needs ${BOSS_SIZE} questions you've already met in this lecture. Finish the lesson first.`); return setPhase('blocked'); }
      setPicks(p);
      setPhase('intro');
      } catch (e) {
        console.error(e);
        setMsg(`Couldn't load the boss: ${e instanceof Error ? e.message : String(e)}`);
        setPhase('blocked');
      }
    })();
  }, [lectureId]);

  const start = async () => {
    ctx.current = await startSession(moduleId);
    scores.current = [];
    setK(0);
    setPhase('fight');
  };

  const save = async (won: boolean) => {
    const now = Date.now();
    await (await db()).put('kv', { at: rec.current?.at ?? now, upd: now, won, used: picks.map((i) => i.id) } satisfies BossRec, BOSS_PREFIX + lectureId);
  };

  const finish = async () => {
    const won = scores.current.length === BOSS_SIZE && scores.current.every((s) => s >= 0.7);
    const before = await winsSoFar();
    await save(won);
    if (ctx.current) await endSession(ctx.current);
    notifyChange();
    void syncNow('boss');
    if (won) {
      setPrize(BOSS_CREATURES[before % BOSS_CREATURES.length].name);
      confetti(window.innerWidth / 2, 160, 140);
    }
    setPhase(won ? 'won' : 'lost');
  };

  const title = `Boss · ${lecture ? `L${lecture.number} ${lecture.title}` : ''}`;
  return (
    <div>
      <TopBar title={title} back={`/m/${moduleId}/l/${lectureId}`} />
      {phase === 'fight' && <FocusMode />}
      <div class="wrap">
        {phase === 'loading' && <div class="center muted"><Spinner /></div>}
        {phase === 'blocked' && <div class="card"><p>{msg}</p><button class="btn" onClick={() => go(`/m/${moduleId}/l/${lectureId}`)}>Back</button></div>}
        {phase === 'intro' && (
          <div class="card center boss-card">
            <div class="wr-big">⚔️</div>
            <h2>The {lecture?.title} boss</h2>
            <p>{BOSS_SIZE} of this lecture's hardest questions, picked from the ones you've missed most or are closest to forgetting.</p>
            <p class="small muted">Get all {BOSS_SIZE} right in one go to win a rare creature. Miss one and it's back tomorrow with a fresh set. Your answers count like any others.</p>
            <button class="btn primary big" onClick={() => void start()}>Fight</button>
          </div>
        )}
        {phase === 'fight' && ctx.current && picks[k] && (
          <>
            <div class="boss-hp" aria-label={`Question ${k + 1} of ${BOSS_SIZE}`}>
              {picks.map((_, i) => <span key={i} class={i < k ? (scores.current[i] >= 0.7 ? 'hit' : 'miss') : i === k ? 'now' : ''} />)}
            </div>
            <QuestionCard key={picks[k].id} ctx={ctx.current} item={picks[k]} ilos={ilos} tags={[{ icon: 'shield', text: `${k + 1} / ${BOSS_SIZE}` }]} noAddOn onXp={() => {}}
              onAnswered={(_a, m) => { scores.current[k] = m.score; if (m.score < 0.7) void save(false); /* leaving now doesn't reset the boss */ }}
              onNext={() => (k + 1 < BOSS_SIZE ? setK(k + 1) : void finish())} />
          </>
        )}
        {phase === 'won' && (
          <div class="card center boss-card">
            <div class="wr-big">🏆</div>
            <h2>Boss beaten!</h2>
            <p>All {BOSS_SIZE} right. A <b>{prize}</b> has joined your reef.</p>
            <button class="btn primary big" onClick={() => go('/reef')}>See your reef</button>
            <button class="btn ghost" style={{ marginTop: '6px', width: '100%' }} onClick={() => go(`/m/${moduleId}`)}>Back to the module</button>
          </div>
        )}
        {phase === 'lost' && (
          <div class="card center boss-card">
            <div class="wr-big">🌊</div>
            <h2>The boss got away</h2>
            <p>{scores.current.filter((s) => s >= 0.7).length} of {BOSS_SIZE} right. The ones you missed come back in your recaps, and the boss returns tomorrow with a fresh set.</p>
            <button class="btn primary big" onClick={() => go(`/m/${moduleId}`)}>Back to the module</button>
          </div>
        )}
      </div>
    </div>
  );
}
