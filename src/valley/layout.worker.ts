// Works out one part of the valley's layout away from the page, and keeps the answer on this device so the next opening doesn't have to.
// The built file's name changes whenever this code does, so its address says which version an answer belongs to. The dev server has no such names, so nothing is kept there.
import { openDB } from 'idb';
import { landNumbers, packPlants } from './layout';

onmessage = async ({ data: job }: MessageEvent<'land' | 'plants'>) => {
  const from = import.meta.env.DEV ? '' : self.location.href;
  const store = from ? await openDB('valley-layout', 1, { upgrade: (d) => void d.createObjectStore('parts') }).catch(() => undefined) : undefined;
  const kept = (await store?.get('parts', job).catch(() => undefined)) as { from: string; made: unknown } | undefined;
  if (kept?.from === from && from) postMessage(kept.made);
  else {
    const made = job === 'land' ? landNumbers() : packPlants();
    postMessage(made);
    await store?.put('parts', { from, made }, job).catch(() => undefined); // no room: it is worked out again next time
  }
  close();
};
