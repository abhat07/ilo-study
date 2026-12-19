import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { __resetDbForTests, db, kvSet } from '../src/db';
import { addNote, allNotes, deleteNote } from '../src/notes';
import { MemoryRemote } from '../src/sync/remote';
import { resetProgress } from '../src/sync/reset';
import { syncOnce } from '../src/sync/sync';

/** Each "device" is its own IndexedDB. */
let devices: Record<string, IDBFactory>;
let remote: MemoryRemote;
beforeEach(() => { devices = { app: new IDBFactory(), mac: new IDBFactory() }; remote = new MemoryRemote(); });
function use(name: 'app' | 'mac') {
  (globalThis as any).indexedDB = devices[name];
  __resetDbForTests();
}
const syncAs = async (name: 'app' | 'mac') => { use(name); await syncOnce(remote, name); };

describe('notepad notes', () => {
  it('sync, survive "Start again", and take the newer status', async () => {
    use('app');
    await addNote(' Make the button bigger ', '#/plan');
    await new Promise((r) => setTimeout(r, 2));
    await resetProgress();
    await syncAs('app');
    await syncAs('mac');
    const [n] = await allNotes();
    expect(n).toMatchObject({ text: 'Make the button bigger', status: 'open', route: '#/plan' });

    const { key, ...value } = n;
    await kvSet(key, { ...value, status: 'ready', reply: 'Done', upd: n.upd + 1 });
    await syncAs('mac');
    await syncAs('app');
    expect(await allNotes()).toMatchObject([{ status: 'ready', reply: 'Done' }]);
  });

  it('stay deleted, even when the Mac saves a result later without knowing', async () => {
    use('app');
    await addNote('Never mind', '#/');
    await syncAs('app');
    await syncAs('mac');
    const [{ key, ...value }] = await allNotes();
    use('app');
    await deleteNote((await allNotes())[0]);
    use('mac');
    await kvSet(key, { ...value, status: 'ready', upd: Date.now() + 60_000 });
    await syncAs('mac');
    await syncAs('app');
    await syncAs('mac');
    expect(await allNotes()).toEqual([]);
    expect(await (await db()).get('kv', key)).toMatchObject({ status: 'deleted', text: '' });
  });
});

import { codeNote, rejectReason, type NoteDeps } from '../scripts/codeNotes';
import { StopRun } from '../scripts/claudeCode';

const EDIT = ':100644 100644 a b M\0src/ui/Home.tsx\0';

describe('the Mac picking up a note', () => {
  let did: string[];
  const deps = (o: Partial<NoteDeps> = {}): NoteDeps => ({
    enabled: true, remote, device: 'mac', log: () => {},
    open: async (id) => { did.push('open'); return { dir: '/w', branch: 'note/' + id }; },
    code: async (_, prompt) => { did.push(/"text":"(\w+)/.exec(prompt)![1]); return { reply: 'Reply' }; },
    changes: async () => EDIT,
    check: async () => { did.push('check'); },
    commit: async (_, m) => { did.push('commit'); expect(m).toMatch(/\n\nCo-Authored-By: Claude Sonnet 5\.5 <noreply@anthropic\.com>$/); },
    discard: async () => { did.push('discard'); },
    ...o,
  });
  const runIt = async (o?: Partial<NoteDeps>) => { use('mac'); await codeNote(deps(o)); await syncAs('app'); return allNotes(); };
  beforeEach(async () => {
    did = [];
    use('app');
    await addNote('First', '#/');
    await new Promise((r) => setTimeout(r, 2));
    await addNote('Second', '#/');
    await syncAs('app');
  });

  it('is off unless switched on', async () => {
    expect((await runIt({ enabled: false })).map((n) => n.status)).toEqual(['open', 'open']);
    expect(did).toEqual([]);
  });
  it('does one note a run, oldest first, and reports the branch', async () => {
    const [second, first] = await runIt();
    expect(did).toEqual(['open', 'First', 'check', 'commit']);
    expect(second.status).toBe('open');
    expect(first).toMatchObject({ text: 'First', status: 'ready', reply: 'Reply', branch: expect.stringMatching(/^note\/\w{8}$/) });
    expect((await runIt())[0].status).toBe('ready');
  });
  it('doesn’t redo work an earlier run finished but couldn’t report', async () => {
    expect((await runIt({ open: async () => ({ dir: '/w', branch: 'note/x', done: true }) }))[1]).toMatchObject({ status: 'ready', branch: 'note/x' });
    expect(did).toEqual([]);
  });
  it('fails a note whose checks fail, and commits nothing', async () => {
    expect((await runIt({ check: async () => { throw new Error('The tests failed'); } }))[1]).toMatchObject({ status: 'failed', reply: 'The tests failed' });
    expect(did).not.toContain('commit');
    expect(did).not.toContain('discard');
  });
  it('answers when nothing was changed, and tidies up', async () => {
    expect((await runIt({ changes: async () => '' }))[1]).toMatchObject({ status: 'answered', reply: 'Reply' });
    expect(did).toEqual(['open', 'First', 'discard']);
  });
  it('leaves the note waiting at the usage limit, but fails it on any other error', async () => {
    expect((await runIt({ code: async () => { throw new StopRun('usage limit'); } }))[1].status).toBe('open');
    expect((await runIt({ code: async () => { throw new Error('odd'); } }))[1].status).toBe('failed');
  });
  it('fails a note that touched a forbidden file, before running anything', async () => {
    expect((await runIt({ changes: async () => EDIT + ':100644 100644 a b M\0package.json\0' }))[1].status).toBe('failed');
    expect(did).toEqual(['open', 'First']);
    for (const p of ['.github/workflows/deploy.yml', 'scripts/x.ts', 'Scripts/x.ts', 'package-lock.json', 'CLAUDE.md', 'AGENTS.md']) expect(rejectReason(`:000000 100644 a b A\0${p}\0`)).toContain(p);
    expect(rejectReason(':000000 120000 a b A\0src/link\0')).toContain('link');
    expect(rejectReason(EDIT)).toBeNull();
  });
  it('keeps a note deleted during the run deleted', async () => {
    const left = await runIt({
      code: async () => {
        use('app');
        await deleteNote((await allNotes())[1]);
        await syncAs('app');
        use('mac');
        return { reply: 'Reply' };
      },
    });
    expect(left.map((n) => n.text)).toEqual(['Second']);
  });
});
