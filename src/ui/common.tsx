import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { onDataChange } from '../db';
import { aiStatus, type AiStatus } from '../ai/client';
import { onSyncStatus, syncStatus, type SyncStatus } from '../sync/sync';
import { locatorLabel } from '../ingest/text';
import type { Locator } from '../types';
import { Icon } from './Icon';
import { applyUpdate, onUpdatePending, updatePending } from '../update';

/** sessionStorage drafts (typed answers, drawings) that survive a reload; storage errors are ignored. */
export const draft = {
  get: (k: string): string | null => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string): void => { try { sessionStorage.setItem(k, v); } catch { /* full or blocked: just no draft */ } },
  del: (k: string): void => { try { sessionStorage.removeItem(k); } catch { /* ignore */ } },
};

export function go(path: string): void {
  location.hash = '#' + path;
}

/** The current hash route, e.g. '/m/LIFE50016/study'; re-renders on navigation. */
export function useRoute(): string {
  const [r, setR] = useState(location.hash.slice(1) || '/');
  useEffect(() => {
    const on = () => setR(location.hash.slice(1) || '/');
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return r;
}

/** Runs an async loader on mount, when deps change, and whenever stored data changes. */
export function useLive<T>(load: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [v, setV] = useState<T>();
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    const run = () => loadRef.current().then((x) => alive && setV(() => x));
    run();
    const off = onDataChange(() => {
      clearTimeout(timer);
      timer = window.setTimeout(run, 150);
    });
    return () => {
      alive = false;
      off();
      clearTimeout(timer);
    };
  }, deps);
  return v;
}

export function useAi(): AiStatus | undefined {
  return useLive(aiStatus);
}

export function useSync(): SyncStatus {
  const [s, setS] = useState<SyncStatus>(syncStatus());
  useEffect(() => onSyncStatus(setS), []);
  return s;
}

function useUpdatePending(): boolean {
  const [p, setP] = useState(updatePending());
  useEffect(() => onUpdatePending(setP), []);
  return p;
}

export function TopBar(props: { title: string; back?: string; children?: ComponentChildren }) {
  const ai = useAi();
  const sync = useSync();
  const update = useUpdatePending();
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const setOnlineState = () => setOnline(navigator.onLine);
    addEventListener('online', setOnlineState);
    addEventListener('offline', setOnlineState);
    return () => {
      removeEventListener('online', setOnlineState);
      removeEventListener('offline', setOnlineState);
    };
  }, []);
  return (
    <div class="topbar">
      {props.back !== undefined && (
        <button class="back" aria-label="Back" onClick={() => go(props.back!)}>
          <Icon name="chevron-left" size={18} />
        </button>
      )}
      <h1>{props.back === undefined && <span class="logo" aria-hidden="true"><Icon name="book" size={15} /></span>}{props.title}</h1>
      {props.children}
      {!online && <span class="chip offline-chip" role="status">Offline</span>}
      {update && (
        <button class="chip" title="A new version is ready: reload to get it" aria-label="New version ready, reload" onClick={applyUpdate}>
          New version: reload
        </button>
      )}
      {sync.state !== 'off' && (
        <button
          class={'chip' + (sync.state === 'error' ? ' warn' : '')}
          onClick={() => go('/settings')}
          title={sync.state === 'error' ? sync.error : sync.state === 'syncing' ? 'Syncing…' : `Synced${sync.last ? ' ' + new Date(sync.last).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''}`}
          aria-label="Sync status"
        >
          {sync.state === 'syncing' ? <span class="spin-i"><Icon name="sync" /></span> : <Icon name={sync.state === 'error' ? 'cloud-alert' : 'cloud-check'} />}
        </button>
      )}
      {ai && (
        <button
          class={'chip' + (ai.cap !== null && ai.spent >= ai.cap * 0.9 ? ' warn' : '')}
          onClick={() => go('/settings')}
          title="Spend this month (estimated) — open settings"
        >
          {ai.cap === null ? 'Set up AI' : `£${ai.spent.toFixed(2)} / £${ai.cap.toFixed(2)}`}
        </button>
      )}
      <button class="chip" aria-label="Settings" onClick={() => go('/settings')}>
        <Icon name="gear" />
      </button>
    </div>
  );
}

export function Bar(props: { value: number; thin?: boolean; color?: string }) {
  return (
    <div class={'bar' + (props.thin ? ' thin' : '')} role="progressbar" aria-valuenow={Math.round(props.value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${Math.max(0, Math.min(1, props.value)) * 100}%`, background: props.color }} />
    </div>
  );
}

export function masteryColor(v: number): string {
  return v < 0.3 ? 'var(--miss)' : v < 0.6 ? 'var(--warn)' : v < 0.8 ? 'var(--brand-3)' : 'var(--ok)';
}

export function where(fileName: string, loc: Locator): string {
  return `${fileName.replace(/\.[^.]+$/, '')} · ${locatorLabel(loc)}`;
}

export function Spinner() {
  return <div class="spinner" aria-label="Loading" />;
}
