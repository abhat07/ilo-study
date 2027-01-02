import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db, ensureModules } from '../src/db';
import { applySnapshot, exportSnapshot, syncOnce } from '../src/sync/sync';
import { mergeSnapshots } from '../src/sync/merge';
import { ConflictError, MemoryRemote } from '../src/sync/remote';
import { newCard, review } from '../src/engine/scheduler';
import { applyRemark, disputeMark } from '../src/engine/session';
import { pointCards } from '../src/learn/points';
import type { Attempt, Ilo, Item, Module } from '../src/types';

/** Each "device" is its own IndexedDB. */
const devices = new Map<string, IDBFactory>();
function use(name: string) {
  if (!devices.has(name)) devices.set(name, new IDBFactory());
  (globalThis as any).indexedDB = devices.get(name);
  __resetDbForTests();
}

const T0 = new Date('2026-11-20T10:00:00Z').getTime();
const mod: Module = { id: 'LIFE50016', short: 'AMB', name: 'Applied Molecular Biology', createdAt: T0, updatedAt: T0, ilosAt: T0, iloStatus: 'confirmed' };
const ilo = (n: number, text: string): Ilo => ({ id: `AMB-0${n}`, moduleId: mod.id, text, lecture: '', order: n });
function item(id: string, createdAt = T0, cacheKey = 'k-' + id): Item {
  return {
    id, moduleId: mod.id, iloIds: ['AMB-01'], type: 'cloze', level: 1, transfer: false, prompt: 'p ' + id, options: [], correctIndex: 0,
    distractorWhy: [], answer: 'x', acceptedAnswers: [], steps: [], explanation: '', rubric: [], elaborationPrompt: '', elaborationAnswer: '',
    beyondMaterials: '', source: { chunkId: 'c1', fileName: 'L1.pdf', locator: { kind: 'page', page: 1 }, quote: '', chunkHash: 'h' },
    cacheKey, model: 'm', createdAt, status: 'active', card: newCard(new Date(createdAt)), seenCount: 0,
  };
}
/** Answer a question the way the app does: store the attempt and advance the item's schedule. */
async function answer(itemId: string, id: string, at: number, score: number) {
  const d = await db();
  const it = (await d.get('items', itemId))!;
  const a: Attempt = {
    id, itemId, moduleId: mod.id, iloIds: it.iloIds, sessionId: 's-' + id, at, confidence: 3, response: 'r', score,
    firstExposure: it.seenCount === 0, transfer: false, level: 1, durationMs: 1000, mark: { by: 'auto', score },
  };
  await d.put('attempts', a);
  await d.put('items', { ...it, seenCount: it.seenCount + 1, card: review(it.card, score, 3, new Date(at)) });
}
const count = async (store: 'items' | 'attempts' | 'ilos') => (await (await db()).getAll(store)).length;
async function gzipSnapshot(value: unknown): Promise<Uint8Array> {
  const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

describe('sync across devices', () => {
  let remote: MemoryRemote;
  beforeEach(() => {
    devices.clear();
    remote = new MemoryRemote();
  });

  it('refuses an incomplete remote snapshot without changing local data', async () => {
    use('mac');
    const d = await db();
    await d.put('modules', mod);
    await remote.put('sync/data.json.gz', await gzipSnapshot({ app: 'ilo-study', v: 1, at: T0, stores: { modules: [] } }), null, 'truncated snapshot');

    await expect(syncOnce(remote, 'mac')).rejects.toThrow('Invalid sync snapshot: store “files” is missing or is not a list.');
    expect((await d.get('modules', mod.id))?.name).toBe(mod.name);
    expect(await d.getAll('items')).toEqual([]);
  });

  it('accepts and merges a valid remote snapshot', async () => {
    use('mac');
    const d = await db();
    await d.put('modules', mod);
    await d.put('ilos', ilo(1, 'Describe PCR'));
    await syncOnce(remote, 'mac');

    use('phone');
    await expect(syncOnce(remote, 'phone')).resolves.toMatchObject({ pulled: expect.any(Number) });
    expect((await (await db()).get('modules', mod.id))?.name).toBe(mod.name);
    expect(await count('ilos')).toBe(1);
  });

  it('copies everything to a new device', async () => {
    use('mac');
    const d = await db();
    await d.put('modules', mod);
    await d.put('ilos', ilo(1, 'Describe PCR'));
    await d.put('items', item('q1'));
    await answer('q1', 'a1', T0 + 1000, 1);
    const r1 = await syncOnce(remote, 'mac');
    expect(r1.pushed).toBe(true);

    use('phone');
    const r2 = await syncOnce(remote, 'phone');
    expect(r2.pulled).toBeGreaterThan(0);
    expect(await count('items')).toBe(1);
    expect(await count('attempts')).toBe(1);
    expect((await (await db()).get('items', 'q1'))!.seenCount).toBe(1);
    // a second sync with nothing new changes nothing and pushes nothing
    const r3 = await syncOnce(remote, 'phone');
    expect(r3.pushed).toBe(false);
  });

  it('a new device’s blank modules never undo ILOs confirmed elsewhere (even if made later)', async () => {
    use('mac');
    await (await db()).put('modules', mod); // confirmed at T0
    await (await db()).put('ilos', ilo(1, 'Describe PCR'));
    await syncOnce(remote, 'mac');
    // the phone opens the app first (blank modules, made now: after T0) and only then syncs
    use('phone');
    await ensureModules();
    await syncOnce(remote, 'phone');
    expect((await (await db()).get('modules', mod.id))?.iloStatus).toBe('confirmed');
    use('mac');
    await syncOnce(remote, 'mac');
    expect((await (await db()).get('modules', mod.id))?.iloStatus).toBe('confirmed');
  });

  it('a module confirmed on one device reaches a device whose copy was edited more recently', async () => {
    use('phone');
    await (await db()).put('modules', { ...mod, iloStatus: 'none', ilosAt: undefined, updatedAt: T0 + 50_000 });
    await syncOnce(remote, 'phone');
    use('mac');
    await (await db()).put('modules', mod); // confirmed at T0: older than the phone's edit
    await syncOnce(remote, 'mac');
    use('phone');
    await syncOnce(remote, 'phone');
    expect((await (await db()).get('modules', mod.id))?.iloStatus).toBe('confirmed');
  });

  it('an answer marked again keeps its new mark on every device', async () => {
    const attempt = async () => (await (await db()).get('attempts', 'a1'))!;
    use('mac');
    await (await db()).put('modules', mod);
    await (await db()).put('items', item('q1'));
    await answer('q1', 'a1', T0 + 10_000, 0.2);
    await syncOnce(remote, 'mac');
    use('phone'); // holds the first mark
    await syncOnce(remote, 'phone');

    use('mac');
    const first = await attempt();
    await disputeMark(first, 'I said that');
    await syncOnce(remote, 'mac'); // uploads while the new mark is still being worked out
    await applyRemark(first, { by: 'ai', score: 0.9 } as Attempt['mark']);
    for (const device of ['mac', 'phone', 'mac']) {
      use(device);
      await syncOnce(remote, device);
      expect(await attempt()).toMatchObject({ score: 0.9, disputed: false });
      expect((await (await db()).getAll('disputes')).map((x) => x.status)).toEqual(['accepted']);
    }

    // disputing the new mark still reaches the other device
    await disputeMark(await attempt(), 'still wrong');
    await syncOnce(remote, 'mac');
    use('phone');
    await syncOnce(remote, 'phone');
    expect((await attempt()).disputed).toBe(true);
  });

  it('an answer marked again before marks were dated beats a copy with the first mark', async () => {
    use('phone');
    await (await db()).put('items', item('q1'));
    await answer('q1', 'a1', T0 + 10_000, 0.2);
    const old = (await (await db()).get('attempts', 'a1'))!;
    use('mac');
    await (await db()).put('attempts', { ...old, score: 0.9, disputed: false });
    await syncOnce(remote, 'mac');
    use('phone');
    await syncOnce(remote, 'phone');
    expect((await (await db()).get('attempts', 'a1'))!.score).toBe(0.9);
  });

  it('merges answers given offline on two devices and agrees on the schedule', async () => {
    use('mac');
    await (await db()).put('modules', mod);
    await (await db()).put('items', item('q1'));
    await syncOnce(remote, 'mac');
    use('phone');
    await syncOnce(remote, 'phone');

    // both answer the same question while offline
    use('mac');
    await answer('q1', 'mac-1', T0 + 10_000, 1);
    use('phone');
    await answer('q1', 'phone-1', T0 + 20_000, 0);
    await answer('q1', 'phone-2', T0 + 30_000, 1);

    use('mac');
    await syncOnce(remote, 'mac');
    use('phone');
    await syncOnce(remote, 'phone');
    use('mac');
    await syncOnce(remote, 'mac');

    const macItem = (await (await db()).get('items', 'q1'))!;
    expect(await count('attempts')).toBe(3);
    expect(macItem.seenCount).toBe(3);
    use('phone');
    const phoneItem = (await (await db()).get('items', 'q1'))!;
    expect(await count('attempts')).toBe(3);
    expect(phoneItem.seenCount).toBe(3);
    expect(new Date(phoneItem.card.due).getTime()).toBe(new Date(macItem.card.due).getTime());
  });

  describe('questions sharing one point', () => {
    const DAY = 86_400_000;
    /** Answer one question of the point the way the app does: every question in it gets the new schedule. */
    async function reviewPoint(id: string, attemptId: string, at: number, score = 1) {
      const d = await db();
      const base = pointCards(await d.getAll('items')).get('g')!;
      await d.put('items', { ...(await d.get('items', id))!, card: base });
      await answer(id, attemptId, at, score);
      const { card } = (await d.get('items', id))!;
      for (const m of await d.getAll('items')) await d.put('items', { ...m, card });
    }
    const dues = async () => (await (await db()).getAll('items')).map((i) => +new Date(i.card.due));
    const on = async (name: string) => { use(name); return syncOnce(remote, name); };
    /** Three questions on one point, one answered on the Mac, both devices in step. */
    async function start() {
      use('mac');
      await (await db()).put('modules', mod);
      for (const id of ['q1', 'q2', 'q3']) await (await db()).put('items', { ...item(id), point: 'g' });
      await reviewPoint('q1', 'a1', T0);
      await on('mac');
      await on('phone');
    }

    it('a review on one device moves every question of the point on the other, and then nothing is left to upload', async () => {
      await start();
      await reviewPoint('q2', 'a2', T0 + 2 * DAY);
      const phone = await dues();
      await on('phone');
      await on('mac');
      expect(await dues()).toEqual(phone);
      expect((await on('phone')).pushed).toBe(false);
      expect(await dues()).toEqual(phone);
      expect((await on('mac')).pushed).toBe(false);
    });

    it('brings a point already out of step back to its newest schedule', async () => {
      await start();
      use('mac');
      const old = (await (await db()).get('items', 'q1'))!.card;
      use('phone');
      await reviewPoint('q2', 'a2', T0 + 2 * DAY);
      const phone = await dues();
      await on('phone');
      await on('mac');
      const q1 = (await (await db()).get('items', 'q1'))!;
      await (await db()).put('items', { ...q1, card: old });
      await on('mac');
      expect(await dues()).toEqual(phone);
    });

    it('reviews of one point on both devices offline end on one schedule everywhere', async () => {
      await start();
      await reviewPoint('q2', 'a2', T0 + 2 * DAY);
      use('mac');
      await reviewPoint('q3', 'a3', T0 + 3 * DAY, 0);
      await on('phone');
      await on('mac');
      await on('phone');
      const phone = await dues();
      use('mac');
      expect(new Set([...phone, ...(await dues())]).size).toBe(1);
      expect((await (await db()).get('items', 'q1'))!.card.reps).toBe(3);
    });

    it('keeps the schedule of an answer given while the sync was running', async () => {
      await start();
      await reviewPoint('q2', 'a2', T0 + 2 * DAY);
      const theirs = await exportSnapshot();
      use('mac');
      const merged = mergeSnapshots(await exportSnapshot(), theirs);
      await reviewPoint('q1', 'a3', T0 + 3 * DAY);
      const mine = (await (await db()).get('items', 'q1'))!.card;
      await applySnapshot(merged);
      expect((await (await db()).get('items', 'q1'))!.card).toEqual(mine);
      await on('mac'); // the next sync settles the rest of the point
      expect(new Set(await dues()).size).toBe(1);
      expect((await (await db()).get('items', 'q1'))!.card.reps).toBe(3);
    });
  });

  it('propagates an ILO deleted on another device', async () => {
    use('mac');
    await (await db()).put('modules', mod);
    await (await db()).put('ilos', ilo(1, 'Describe PCR'));
    await (await db()).put('ilos', ilo(2, 'Explain Taq'));
    await syncOnce(remote, 'mac');
    use('phone');
    await syncOnce(remote, 'phone');
    // phone re-confirms the list without AMB-02
    const d = await db();
    await d.delete('ilos', 'AMB-02');
    await d.put('modules', { ...mod, updatedAt: T0 + 5000, ilosAt: T0 + 5000 });
    await syncOnce(remote, 'phone');
    use('mac');
    await syncOnce(remote, 'mac');
    expect((await (await db()).getAll('ilos')).map((i) => i.id)).toEqual(['AMB-01']);
  });

  it('retires unanswered duplicate questions generated on both devices', async () => {
    use('mac');
    await (await db()).put('modules', mod);
    await (await db()).put('items', item('mac-q', T0, 'same-key'));
    use('phone');
    await (await db()).put('modules', mod);
    await (await db()).put('items', item('phone-q', T0 + 10 * 60_000, 'same-key'));
    use('mac');
    await syncOnce(remote, 'mac');
    use('phone');
    await syncOnce(remote, 'phone');
    const items = await (await db()).getAll('items');
    expect(items).toHaveLength(2);
    expect(items.filter((i) => i.status === 'active')).toHaveLength(1);
  });

  it('retries when another device pushes at the same moment', async () => {
    use('mac');
    await (await db()).put('modules', mod);
    let first = true;
    const flaky = new MemoryRemote();
    const realPut = flaky.put.bind(flaky);
    flaky.put = async (p: string, b: Uint8Array, s: string | null, m?: string) => {
      if (first && p.endsWith('.gz')) {
        first = false;
        throw new ConflictError('simulated');
      }
      return realPut(p, b, s, m);
    };
    const r = await syncOnce(flaky, 'mac');
    expect(r.pushed).toBe(true);
  });

  it('never deletes local work made after the snapshot was taken', async () => {
    use('mac');
    await (await db()).put('modules', mod);
    await (await db()).put('items', item('q1'));
    await syncOnce(remote, 'mac');
    await answer('q1', 'late', T0 + 50_000, 1); // happens after a sync on this device
    await syncOnce(remote, 'mac');
    expect(await count('attempts')).toBe(1);
    use('phone');
    await syncOnce(remote, 'phone');
    expect(await count('attempts')).toBe(1);
  });
});

import { removeFile } from '../src/ingest/pipeline';
import { pickTargets } from '../src/engine/generate';

describe('file uploads', () => {
  it('a file GitHub refuses does not stop the others or the sync', async () => {
    devices.clear();
    use('mac');
    const remote = new MemoryRemote();
    const put = remote.put.bind(remote);
    remote.put = async (path, bytes, sha, msg) => {
      if (path === 'blobs/bad.pdf') throw new Error('GitHub error 500');
      return put(path, bytes, sha, msg);
    };
    const d = await db();
    await d.put('modules', mod);
    for (const h of ['bad', 'good']) {
      await d.put('files', {
        id: `f-${h}`, moduleId: mod.id, name: `${h}.pdf`, kind: 'pdf', size: 3, hash: h, uploadedAt: T0, hasIlos: false,
        status: 'active', version: 1, chunkCount: 0, ocrCount: 0, blob: new Blob([new Uint8Array([1, 2, 3])]),
      });
    }
    const r = await syncOnce(remote, 'mac');
    expect(r.pushed).toBe(true);
    expect(await remote.list('blobs')).toEqual(['good.pdf']);
  });
});

describe('removing a file', () => {
  it('retires its questions everywhere, keeps answers, and deletes the PDF from the synced copy', async () => {
    devices.clear();
    const remote = new MemoryRemote();
    use('mac');
    const d = await db();
    await d.put('modules', mod);
    await d.put('ilos', ilo(1, 'Describe PCR'));
    await d.put('files', {
      id: 'f-cv', moduleId: mod.id, name: 'My_CV.pdf', kind: 'pdf', size: 3, hash: 'cvhash', uploadedAt: T0, hasIlos: false,
      status: 'active', version: 1, chunkCount: 1, ocrCount: 0, blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'application/pdf' }),
    });
    await d.put('chunks', {
      id: 'My_CV.pdf|p1', moduleId: mod.id, fileId: 'f-cv', fileName: 'My_CV.pdf', locator: { kind: 'page', page: 1 }, text: 'cv text',
      hash: 'h1', ocr: false, iloIds: ['AMB-01'], mappedBy: 'ai', status: 'active', updatedAt: T0,
    });
    await d.put('items', { ...item('q-cv'), source: { ...item('q-cv').source, chunkId: 'My_CV.pdf|p1' } });
    await answer('q-cv', 'a-cv', T0 + 1000, 1);
    await syncOnce(remote, 'mac');
    expect(await remote.list('blobs')).toEqual(['cvhash.pdf']);

    use('phone');
    await syncOnce(remote, 'phone');
    expect((await (await db()).get('files', 'f-cv'))!.status).toBe('active');

    use('mac');
    const r = await removeFile('f-cv');
    expect(r.questions).toBe(1);
    await syncOnce(remote, 'mac');
    expect(await remote.list('blobs')).toEqual([]);

    use('phone');
    await syncOnce(remote, 'phone');
    const pd = await db();
    expect((await pd.get('files', 'f-cv'))!.status).toBe('removed');
    expect((await pd.get('chunks', 'My_CV.pdf|p1'))!.status).toBe('removed');
    expect((await pd.get('chunks', 'My_CV.pdf|p1'))!.text).toBe('');
    expect((await pd.get('items', 'q-cv'))!.status).toBe('retired');
    expect(await count('attempts')).toBe(1); // answers kept
  });

  it('lets a re-uploaded passage get new questions after its old ones were retired', async () => {
    devices.clear();
    use('mac');
    const d = await db();
    await d.put('modules', mod);
    await d.put('ilos', ilo(1, 'Describe PCR'));
    const chunk = {
      id: 'L1.pdf|p1', moduleId: mod.id, fileId: 'f1', fileName: 'L1.pdf', locator: { kind: 'page' as const, page: 1 },
      text: 'Denaturation at 95 C separates the two strands of the template DNA during each PCR cycle.', hash: 'abc', ocr: false,
      iloIds: ['AMB-01'], mappedBy: 'ai' as const, status: 'active' as const, updatedAt: T0,
    };
    await d.put('chunks', chunk);
    const key = 'abc|AMB-01|L1';
    await d.put('genlog', { cacheKey: key, moduleId: mod.id, at: T0, accepted: 1, rejected: 0, rejectReasons: [] });
    await d.put('items', { ...item('old', T0, key), status: 'retired' });
    const targets = await pickTargets(mod.id, 5);
    expect(targets.map((t) => t.chunk.id)).toContain('L1.pdf|p1');
  });
});

describe('slide pictures sync', () => {
  let remote: MemoryRemote;
  beforeEach(() => {
    devices.clear();
    remote = new MemoryRemote();
  });
  const pic = (id: string, hash: string) => ({
    id, moduleId: mod.id, fileId: 'f1', chunkId: 'c1', slide: 1, hash, w: 800, h: 600, status: 'active' as const, updatedAt: T0,
    blob: new Blob([new Uint8Array([1, 2, 3, hash.length])], { type: 'image/jpeg' }),
  });

  it('uploads each picture once, other devices get metadata, removal prunes it', async () => {
    use('mac');
    let d = await db();
    await d.put('modules', mod);
    await d.put('images', pic('f1|s1|0', 'aaa'));
    await d.put('images', pic('f1|s2|0', 'aaa')); // same bytes on two slides: one upload
    await d.put('images', pic('f1|s3|0', 'bbb'));
    const r1 = await syncOnce(remote, 'mac');
    expect(r1.imagesUp).toBe(2);
    expect([...remote.files.keys()].filter((k) => k.startsWith('img/')).sort()).toEqual(['img/aaa.jpg', 'img/bbb.jpg']);
    await syncOnce(remote, 'mac'); // pushes the uploaded flags

    use('phone');
    const r2 = await syncOnce(remote, 'phone');
    expect(r2.imagesUp).toBe(0);
    d = await db();
    const got = await d.getAll('images');
    expect(got).toHaveLength(3);
    expect(got.every((i) => i.uploaded && !i.blob)).toBe(true);

    // the phone removes the file; the mac prunes nothing it shouldn't
    for (const im of got) await d.put('images', { ...im, status: 'removed', updatedAt: T0 + 5 });
    await syncOnce(remote, 'phone');
    expect([...remote.files.keys()].filter((k) => k.startsWith('img/'))).toEqual([]);
    use('mac');
    await syncOnce(remote, 'mac');
    d = await db();
    const mac = await d.getAll('images');
    expect(mac.every((i) => i.status === 'removed' && !i.blob)).toBe(true);
  });
});

import { enforceReset, resetProgress } from '../src/sync/reset';

describe('starting again (progress reset)', () => {
  let remote: MemoryRemote;
  beforeEach(() => {
    devices.clear();
    remote = new MemoryRemote();
  });

  it('clears answers on every device but keeps uploads and questions, and later answers survive', async () => {
    use('mac');
    let d = await db();
    await d.put('modules', mod);
    await d.put('ilos', ilo(1, 'Describe PCR'));
    await d.put('items', item('q1'));
    await d.put('items', item('q2'));
    await d.put('sections', { id: 'S1', moduleId: mod.id, lectureId: 'L1', iloId: 'AMB-01', order: 0, title: 't', intro: '', points: [], visual: { kind: 'none', title: '', columns: [], items: [] }, chunkIds: [], itemIds: ['q1'], seenAt: T0, readTo: 3, updatedAt: T0 });
    await answer('q1', 'a1', T0 + 1000, 1);
    await answer('q2', 'a2', T0 + 2000, 0);
    await syncOnce(remote, 'mac');

    use('phone');
    await syncOnce(remote, 'phone');
    await answer('q1', 'a3', T0 + 3000, 1); // answered on the phone, not synced yet
    expect(await count('attempts')).toBe(3);

    use('mac');
    await resetProgress();
    d = await db();
    expect(await count('attempts')).toBe(0);
    expect((await d.get('items', 'q1'))!.seenCount).toBe(0);
    expect((await d.get('sections', 'S1'))!.readTo).toBeUndefined();
    expect(await count('items')).toBe(2);
    expect(await count('ilos')).toBe(1);
    await syncOnce(remote, 'mac');

    // the phone's old answers (including the unsynced one) don't come back
    use('phone');
    await syncOnce(remote, 'phone');
    d = await db();
    expect(await count('attempts')).toBe(0);
    expect((await d.get('items', 'q1'))!.seenCount).toBe(0);
    expect((await d.get('sections', 'S1'))!.seenAt).toBeUndefined();
    expect(await count('items')).toBe(2);

    // new answers after the reset sync normally
    await answer('q2', 'a4', Date.now() + 1000, 1);
    await syncOnce(remote, 'phone');
    use('mac');
    await syncOnce(remote, 'mac');
    expect(await count('attempts')).toBe(1);
    expect((await (await db()).get('items', 'q2'))!.seenCount).toBe(1);
    expect(await enforceReset(0)).toBe(0);
  });

  it('settles a record both devices wrote differently, and passes on later edits', async () => {
    const key = 'target:day:2026-11-20';
    const kvOf = async () => (await db()).get('kv', key);
    use('mac');
    await (await db()).put('kv', { at: T0 + 2, goal: { AMB: 1 } }, key);
    use('phone');
    await (await db()).put('kv', { at: T0 + 1, goal: { AMB: 0.5 } }, key); // set first, while offline
    use('mac');
    await syncOnce(remote, 'mac');
    use('phone');
    await syncOnce(remote, 'phone');
    use('mac');
    await syncOnce(remote, 'mac');
    expect(await kvOf()).toEqual({ at: T0 + 1, goal: { AMB: 0.5 } }); // the first one written, on both
    use('phone');
    expect(await kvOf()).toEqual({ at: T0 + 1, goal: { AMB: 0.5 } });
    // nothing left to upload: neither device keeps re-sending its own copy
    expect((await syncOnce(remote, 'phone')).pushed).toBe(false);
    use('mac');
    expect((await syncOnce(remote, 'mac')).pushed).toBe(false);

    // an edit of the agreed record (e.g. "all lectures uploaded" ticked) reaches the other device
    await (await db()).put('kv', { at: T0 + 1, upd: T0 + 9, goal: { AMB: 0.8 } }, key);
    await syncOnce(remote, 'mac');
    use('phone');
    await syncOnce(remote, 'phone');
    expect(await kvOf()).toEqual({ at: T0 + 1, upd: T0 + 9, goal: { AMB: 0.8 } });
  });
});

import { kvWinner, mergeSection } from '../src/sync/merge';

describe('daily paper feedback across devices', () => {
  const paper = (over: Record<string, unknown> = {}) => ({
    at: T0, upd: T0, ids: ['a', 'b', 'c'], ans: {}, ms: {}, checked: [], ...over,
  });
  const row = (value: unknown, key = 'mcq:M:2026-11-20') => ({ key, value });
  const bothWays = (a: ReturnType<typeof row>, b: ReturnType<typeof row>) => {
    const merged = kvWinner(a, b);
    expect(kvWinner(b, a)).toEqual(merged);
    return merged;
  };

  it('unions checked answers and keeps them over a later stale save', () => {
    const mac = row(paper({ upd: T0 + 1, ans: { a: [1] }, checked: ['a'] }));
    const phone = row(paper({ upd: T0 + 2, ans: { a: [2], b: [3] }, checked: ['b'] }));
    expect(bothWays(mac, phone).value).toMatchObject({ ans: { a: [1], b: [3] }, checked: ['a', 'b'] });
    const stale = row(paper({ upd: T0 + 3, ans: { a: [2] } }));
    expect(bothWays(mac, stale).value).toMatchObject({ ans: { a: [1] }, checked: ['a'] });
  });

  it('chooses a consistent answer when both devices checked differently', () => {
    const first = row(paper({ upd: T0 + 1, ans: { a: [1] }, checked: ['a'] }));
    const later = row(paper({ upd: T0 + 2, ans: { a: [2] }, checked: ['a'] }));
    expect(bothWays(first, later).value).toMatchObject({ ans: { a: [2] }, checked: ['a'] });
  });

  it('preserves a completed paper and its marks over a later unfinished save', () => {
    const done = row(paper({ upd: T0 + 1, done: T0 + 1, ans: { a: [1] }, checked: ['a'], marks: { a: 1 }, pct: 80 }));
    const stale = row(paper({ upd: T0 + 2, ans: { a: [2] } }));
    expect(bothWays(done, stale)).toEqual(done);
  });

  it('uses the generic winner for different question lists and non-MCQ records', () => {
    const first = row(paper({ upd: T0 + 1, checked: ['a'], ans: { a: [1] } }));
    const later = row(paper({ upd: T0 + 2, ids: ['b', 'a', 'c'], ans: { b: [2] } }));
    expect(bothWays(first, later)).toEqual(later);
    const otherFirst = row(first.value, 'target:day:2026-11-20');
    const otherLater = row(later.value, 'target:day:2026-11-20');
    expect(bothWays(otherFirst, otherLater)).toEqual(otherLater);
  });
});

describe('lesson sections edited on two devices', () => {
  const base = { id: 'L1|A-01', moduleId: 'M', lectureId: 'L1', iloId: 'A-01', order: 0, title: 't', intro: '', points: [], visual: { kind: 'none', title: '', columns: [], items: [] }, chunkIds: [], v: 3 } as any;
  it('keeps questions the computer added when the phone saved reading progress later', () => {
    const mac = { ...base, itemIds: ['a', 'b', 'ctx1'], context: 100, updatedAt: 100 };
    const phone = { ...base, itemIds: ['a', 'b'], readTo: 2, updatedAt: 200 };
    const m = mergeSection(mac, phone);
    expect(m.itemIds).toEqual(['a', 'b', 'ctx1']);
    expect(m.context).toBe(100);
    expect(m.readTo).toBe(2);
    expect(mergeSection(phone, mac).itemIds).toEqual(['a', 'b', 'ctx1']);
  });
  it('a rewritten lesson (new version) still replaces the old question list', () => {
    const old = { ...base, v: 2, itemIds: ['old1'], updatedAt: 100 };
    const rewritten = { ...base, v: 3, itemIds: ['new1'], updatedAt: 200 };
    expect(mergeSection(old, rewritten).itemIds).toEqual(['new1']);
  });
});
