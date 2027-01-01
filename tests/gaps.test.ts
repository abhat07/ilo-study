import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { __resetDbForTests, db } from '../src/db';
import { AiUnavailableError, readReply, RefusedError, setBackend } from '../src/ai/client';
import { topUpPool } from '../src/engine/generate';
import { auditQuestions } from '../src/learn/audit';
import { listGaps, tidyGaps } from '../src/learn/gaps';
import { newCard } from '../src/engine/scheduler';

beforeEach(() => { (globalThis as any).indexedDB = new IDBFactory(); __resetDbForTests(); });
afterEach(() => { setBackend(null); vi.useRealTimers(); });

const item = (id: string, prompt: string) => ({ id, moduleId: 'M', iloIds: ['O'], type: 'short', level: 1, prompt, options: [], answer: 'a', acceptedAnswers: [], steps: [], rubric: [], source: { quote: 'q' }, status: 'active', card: newCard(), seenCount: 0, createdAt: 1 }) as any;
const checked = async () => (await (await db()).getAll('items')).filter((i) => i.qualityChecked).map((i) => i.id).sort();

it('a declined question is not marked as checked: it is listed, the rest go through, and a later run finishes it', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T04:00:00Z') });
  const d = await db();
  for (let i = 0; i < 5; i++) await d.put('items', item(`q${i}`, i === 2 ? 'BAD virus question' : `fine ${i}`));
  setBackend(async (c) => { if (c.user.includes('BAD')) throw new RefusedError('declined'); return { questions: [] }; });
  await auditQuestions('M');
  expect(await checked()).toEqual(['q0', 'q1', 'q3', 'q4']);
  expect(await listGaps()).toMatchObject({ 'audit|q2': { tries: 1, what: expect.stringContaining('BAD virus question') } });
  expect(await auditQuestions('M')).toBeNull(); // not again in the same run

  vi.setSystemTime(new Date('2027-01-03T04:00:00Z'));
  await tidyGaps();
  await auditQuestions('M');
  expect((await listGaps())['audit|q2'].tries).toBe(2);

  vi.setSystemTime(new Date('2027-01-05T04:00:00Z'));
  setBackend(async () => ({ questions: [] }));
  await auditQuestions('M');
  expect(await checked()).toHaveLength(5);
  expect(await listGaps()).toEqual({});
});

it('a passage declined for review questions is listed, and the next run uses another passage', async () => {
  const d = await db(), asked: string[] = [];
  await d.put('ilos', { id: 'O', moduleId: 'M', text: 'Explain', lecture: 'L1', order: 1 });
  for (const [id, text] of [['long', 'BAD '.repeat(60)], ['short', 'fine '.repeat(30)]]) await d.put('chunks', { id, moduleId: 'M', fileId: 'f', fileName: 'a.pdf', locator: { kind: 'page', page: 1 }, text, hash: id + 'h'.repeat(30), iloIds: ['O'], status: 'active' } as any);
  setBackend(async (c) => { const bad = c.user.includes('BAD'); asked.push(bad ? 'long' : 'short'); if (bad) throw new RefusedError('declined'); return { questions: [] }; });
  await topUpPool('M', 1);
  expect(Object.values(await listGaps())).toMatchObject([{ what: 'No review questions on O from "a.pdf"' }]);
  await topUpPool('M', 1);
  expect([asked[0], asked.at(-1)]).toEqual(['long', 'short']);
});

it('an API reply that broke its format asks you to try again', async () => {
  const reply = { model: 'claude-sonnet-5-6', stop_reason: 'schema_enforcement_failed', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: '{}' }] } as any;
  const e = await readReply({ purpose: 'essay mark', tier: 'MARK', system: '', user: '', schema: {}, maxTokens: 1, expectedOutputTokens: 1 }, reply).catch((x) => x) as Error;
  expect(e).toBeInstanceOf(AiUnavailableError);
  expect(e.message).toMatch(/wrong format/);
});
