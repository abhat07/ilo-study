import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { animalFor, type Animal } from '../valley/state';
import { Icon } from './Icon';
import { stillOf } from './ValleyPick';

/** What is known about an animal. `children`: more rows for the list. */
export function SpeciesFacts({ a, children }: { a: Animal; children?: ComponentChildren }) {
  return <>
    <p class="muted">{a.group}</p>
    <p>{a.fact}</p>
    {a.herd && <p>{a.herd}</p>}
    <dl><dt>Lived</dt><dd>{a.era}</dd><dt>Found</dt><dd>{a.found}</dd>{children}</dl>
  </>;
}

/** An animal's fact file, with its model to turn. `count`: how many are in the valley; left out where that isn't known. */
export function DinoFile({ id, count, onClose }: { id: string; count?: number; onClose: () => void }) {
  const animal = animalFor(id), dialog = useRef<HTMLDialogElement>(null), host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (!animal || !host.current) return;
    const controller = new AbortController(), node = host.current;
    void (async () => {
      try {
        const { openLook } = await import('../valley/look');
        await openLook(node, id, { signal: controller.signal, still: matchMedia('(prefers-reduced-motion: reduce)').matches, onLost: () => { controller.abort(); setState('failed'); } });
        if (!controller.signal.aborted) setState('ready');
      } catch (error) {
        if (controller.signal.aborted) return;
        console.warn(error); controller.abort(); setState('failed');
      }
    })();
    return () => controller.abort();
  }, [id, animal]);
  if (!animal) return null;
  const caption = state === 'ready' ? 'Drag to turn it, scroll to zoom' : state === 'failed' ? "The 3D model couldn't load, so here is its picture." : 'Loading the 3D model';
  return <dialog class="valley-dialog dino-file" ref={dialog} role="dialog" aria-labelledby="dino-file-title" onClose={onClose} onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }} onKeyDown={(event) => event.stopPropagation()}>
    <button class="valley-close" aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
    <h2 id="dino-file-title">{animal.name}</h2>
    <div class="dino-stage"><img class={state === 'ready' ? 'hidden' : ''} src={stillOf(id)} alt="" /><div class="dino-model" ref={host} /></div>
    <p class="dino-caption" role="status">{caption}</p>
    <SpeciesFacts a={{ ...animal, herd: animal.herd?.replace(/^Here they/, 'In your valley they') }}>{count !== undefined && <><dt>In your valley</dt><dd>{count || 'Not yet'}</dd></>}</SpeciesFacts>
  </dialog>;
}
