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
