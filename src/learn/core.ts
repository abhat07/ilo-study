/**
 * Core concepts: big, overarching ideas an essay could be built on. The write-ahead computer (subscription) picks
 * them across a whole module from the ILO wording, how much teaching each gets and what the lecturer stressed, with
 * the exam's essay style as a guide (style only: which topics past papers asked never decides). Questions on a core
 * concept are reviewed more often (scheduler CORE_RETENTION) and get more, deeper extra questions (pickTargets).
 * It asks again only when the module's ILOs or lessons change; every run flags new questions on core concepts.
 */
import { byModule, db, kvGet, kvSet, notifyChange } from '../db';
import { callJSON, orSkip } from '../ai/client';
import { styleGuide } from '../papers/store';

const KEY = 'core:';

const SCHEMA = {
  type: 'object',
  properties: { core: { type: 'array', items: { type: 'string' } } },
  required: ['core'],
  additionalProperties: false,
};

export const CORE_SYSTEM = `You pick the core concepts of a second-year Biological Sciences module: the big, overarching ideas that tie a lot of the module together and that a whole exam essay could be built on (e.g. a central mechanism, a unifying principle, a major technique and its uses). Detailed facts, single examples, definitions and narrow methods are not core, however often they appear. Judge from each learning outcome's wording, how much teaching it gets (the number of ideas its lesson teaches) and what the lecturer stressed. Never judge from which topics past exams asked about. Be selective: usually 1-2 per lecture and at most about one in five outcomes. Return their ids.`;

/** Returns how many questions changed core status (null: the module has no ILOs yet). */
export async function markCore(moduleId: string): Promise<number | null> {
  const [ilos, sections, items] = await Promise.all([byModule('ilos', moduleId), byModule('sections', moduleId), byModule('items', moduleId)]);
  if (!ilos.length) return null;
  const ideas = new Map<string, { n: number; stressed: number }>();
  for (const s of sections) {
    const cur = ideas.get(s.iloId) ?? { n: 0, stressed: 0 };
    ideas.set(s.iloId, { n: cur.n + s.points.length, stressed: cur.stressed + s.points.filter((p) => p.stressed).length });
  }
  // v2: picks moved to the stronger model, so every module is asked again once
  const sig = 'v2|' + ilos.map((i) => `${i.id}:${ideas.get(i.id)?.n ?? 0}`).sort().join(',');
  let rec = await kvGet<{ sig: string; ids: string[] } | undefined>(KEY + moduleId, undefined);
  if (rec?.sig !== sig) {
    const style = await styleGuide(moduleId);
    const out = await orSkip(callJSON<{ core: string[] }>({
      purpose: 'core concepts',
      tier: 'MARK', // on the writer's subscription: Haiku's whole-module picks were too narrow
      system: CORE_SYSTEM,
      user: ilos
        .sort((a, b) => a.order - b.order)
        .map((i) => { const x = ideas.get(i.id); return `${i.id} [${i.lecture || 'no lecture'}; ${x ? `lesson teaches ${x.n} ideas, ${x.stressed} stressed` : 'no lesson yet'}] ${i.text}`; })
        .join('\n') + (style ? `\n\nHow this module's exam assesses (style only):\n${style}` : ''),
      schema: SCHEMA,
      maxTokens: 4000,
      expectedOutputTokens: 200,
      effort: 'medium',
    }), { core: [] });
    const known = new Set(ilos.map((i) => i.id));
    rec = { sig, ids: (out.core ?? []).filter((id) => known.has(id)) };
    await kvSet(KEY + moduleId, { ...rec, upd: Date.now() }); // synced (newest wins): the computer starts each run from the synced copy
  }
  const core = new Set(rec.ids);
  const d = await db();
  let n = 0;
  for (const it of items) {
    if (it.status === 'retired' || it.paper) continue;
    const want = core.has(it.iloIds[0]);
    if (!!it.core === want) continue;
    const { core: _, ...rest } = it;
    await d.put('items', { ...rest, ...(want ? { core: true } : {}), editedAt: Date.now() });
    n++;
  }
  if (n) notifyChange();
  return n;
}
