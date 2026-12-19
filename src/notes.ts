/**
 * The notepad: app issues and small wishes jotted down in the app, for the Mac's scheduled run to pick up.
 * One synced kv record per note. `at` never changes and `upd` grows, so sync keeps the latest status (see kvWinner
 * in sync/merge.ts).
 */
import { db, kvSet, notifyChange, uid } from './db';

export const NOTE_PREFIX = 'notes:';

export interface Note {
  /** '' once deleted */
  text: string;
  at: number;
  upd: number;
  status: 'open' | 'ready' | 'answered' | 'failed' | 'deleted';
  /** the page it was written on (location.hash), so "this page" makes sense later */
  route: string;
  /** what the Mac said about it */
  reply?: string;
  /** the git branch holding the Mac's change */
  branch?: string;
}
export type NoteRow = Note & { key: string };

/** Every note not deleted, newest first. */
export async function allNotes(): Promise<NoteRow[]> {
  const d = await db();
  const keys = (await d.getAllKeys('kv')).map(String).filter((k) => k.startsWith(NOTE_PREFIX));
  const rows = await Promise.all(keys.map(async (key) => ({ ...((await d.get('kv', key)) as unknown as Note), key })));
  return rows.filter((n) => n.status !== 'deleted').sort((a, b) => b.at - a.at);
}

export async function addNote(text: string, route: string): Promise<void> {
  const at = Date.now();
  await kvSet(NOTE_PREFIX + uid(), { text: text.trim(), at, upd: at, status: 'open', route } satisfies Note);
  notifyChange();
}

/**
 * Sync never removes a kv record, so a deleted note stays as an empty one. Its `upd` is as late as can be: a result
 * the Mac saves before it hears about the deletion can't bring the note back.
 */
export async function deleteNote({ key, at }: NoteRow): Promise<void> {
  await kvSet(key, { text: '', at, upd: Number.MAX_SAFE_INTEGER, status: 'deleted', route: '' } satisfies Note);
  notifyChange();
}
