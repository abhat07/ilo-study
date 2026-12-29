import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '../src/db';
import { newCard } from '../src/engine/scheduler';
import { BRIEF_PREFIX, dayKey, todaysBriefing } from '../src/learn/briefing';
import { DAY_PREFIX } from '../src/plan/target';

it("the briefing counts the reviews left now, not this morning's goal or the computer's old headline", async () => {
  const d = await db(), now = Date.now();
  await d.put('modules', { id: 'M', short: 'GEN', name: 'Genetics', createdAt: 1, updatedAt: 1, iloStatus: 'confirmed' } as any);
  await d.put('lectures', { id: 'L', moduleId: 'M', title: 'L', iloIds: ['O'], fileIds: [], order: 1 } as any);
  await d.put('sections', { id: 'L|O', moduleId: 'M', lectureId: 'L', iloId: 'O', order: 0, points: [], chunkIds: [], itemIds: [], seenAt: 1 } as any);
  for (const [id, due] of [['a', now - 1000], ['b', now - 1000], ['c', now + 9 * 86_400_000]] as const) await d.put('items', {
    id, moduleId: 'M', lectureId: 'L', sectionId: 'L|O', pointIndex: -1, iloIds: ['O'], type: 'cloze', level: 1, status: 'active', seenCount: 1, cacheKey: id, prompt: 'p', answer: 'a',
    source: { quote: '' }, options: [], rubric: [], card: { ...newCard(), reps: 2, state: 2, due: new Date(due), last_review: new Date(now - 4 * 86_400_000) },
  } as any);
  await d.put('kv', { at: now, base: { M: 0 }, goal: { M: 1 }, lead: 'M', reviews: { M: 24 } }, DAY_PREFIX + dayKey(now));
  await d.put('kv', { upd: now, headline: 'Today: clear 24 reviews first.', tips: [], today: ['x'] }, BRIEF_PREFIX + dayKey(now));
  const b = await todaysBriefing(now);
  expect(b.headline).toContain('2 due reviews first');
  expect(b.today[0]).toContain('GEN: 2 due reviews first');
  expect(JSON.stringify({ ...b, day: '' })).not.toMatch(/\b24\b/); // not its date, which has a 24 in it on the 24th
  // the desktop widgets subtract done from goal, so that has to come to the same 2
  const { targetJson } = await import('../src/ui/targetWidget');
  const [m] = JSON.parse((await targetJson())!).modules;
  expect(m.reviewGoal - m.reviewsDone).toBe(2);
});
