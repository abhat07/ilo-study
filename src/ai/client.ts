import type AnthropicClient from '@anthropic-ai/sdk';
import { db, notifyChange, uid } from '../db';
import { settings } from '../settings';
import { MODELS, costGBP, estimateGBP, type Tier } from './pricing';
import { mockRespond } from './mock';

/** The model declined a request (e.g. a safety filter on legitimate biology). Skip it; nothing else is wrong. */
export class RefusedError extends Error {}

/** A write-ahead request that got no reply in time. Not a refusal: what it was checking hasn't been checked, so it must be asked again. */
export class StuckError extends Error {}
export const REFUSAL = /can.t help with (this|that)|usage polic|legal\/aup/i;

/** A batch the model declines gets `empty` (so it's marked as looked at and the run carries on). */
export async function orSkip<T>(p: Promise<T>, empty: T, stuckToo = false): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof RefusedError || (stuckToo && e instanceof StuckError)) return empty;
    throw e;
  }
}

export class AiUnavailableError extends Error {
  constructor(
    public reason: 'no-key' | 'no-cap' | 'cap-reached' | 'notice' | 'offline' | 'auth' | 'api',
    message: string,
    /** true when the call was billed before it failed (cut off, malformed, declined) */
    public paid = false,
  ) {
    super(message);
  }
}

export function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export async function spentThisMonth(): Promise<number> {
  const rows = await (await db()).getAllFromIndex('spend', 'byMonth', monthKey());
  return rows.reduce((s, r) => s + r.costGBP, 0);
}

/** A reservation expires if its tab dies before releasing it. */
const RESERVATION_TTL_MS = 5 * 60 * 1000;

export interface AiStatus {
  ready: boolean;
  reason?: AiUnavailableError['reason'];
  message?: string;
  spent: number;
  cap: number | null;
}

export async function aiStatus(): Promise<AiStatus> {
  const spent = await spentThisMonth();
  const mock = settings.mock();
  const cap = settings.getCap() ?? (mock ? 5 : null);
  if (!mock && !settings.getApiKey()) return { ready: false, reason: 'no-key', message: 'Add your API key in Settings.', spent, cap };
  if (cap === null) return { ready: false, reason: 'no-cap', message: 'Set a monthly spending limit in Settings.', spent, cap };
  if (!mock && !settings.noticeAccepted())
    return { ready: false, reason: 'notice', message: 'Accept the data notice before material is sent to the model.', spent, cap };
  if (spent >= cap)
    return {
      ready: false,
      reason: 'cap-reached',
      message: `Monthly limit reached (£${spent.toFixed(2)} of £${cap.toFixed(2)}). New questions and AI marking are paused until next month; already-generated questions still work.`,
      spent,
      cap,
    };
  if (typeof navigator !== 'undefined' && !navigator.onLine)
    return { ready: false, reason: 'offline', message: 'Offline: using questions already on this device.', spent, cap };
  return { ready: true, spent, cap };
}

export interface JsonCall {
  purpose: string; // shown in the spend log
  tier: Tier;
  system: string;
  /**
   * Material that stays the same across several calls (e.g. a whole lecture, shared by each of its
   * lesson sections). Sent first and marked for prompt caching, so repeat calls read it at a tenth of the price.
   */
  prefix?: string;
  user: string;
  /** PNG images (base64, no data: prefix) sent before the text, e.g. the student's drawing */
  images?: string[];
  schema: Record<string, unknown>;
  maxTokens: number;
  expectedOutputTokens: number;
  effort?: 'low' | 'medium' | 'high';
  /** Called with the reply so far as it streams in (real calls only), e.g. to show part of a mark early. */
  onText?: (soFar: string) => void;
}

// an image is roughly 1,500 tokens (~6,000 characters' worth)
const inputChars = (call: JsonCall) => call.system.length + (call.prefix?.length ?? 0) + call.user.length + (call.images?.length ?? 0) * 6000;

/** Check the spending cap and set the estimate aside while the work runs. Throws if the call would go over the cap. */
export async function reserveSpend(estimate: number): Promise<() => void> {
  const status = await aiStatus();
  if (!status.ready) throw new AiUnavailableError(status.reason!, status.message!);
  const cap = status.cap!;
  const id = uid('reservation_');
  const month = monthKey();
  const d = await db();
  // Both stores are in one read/write transaction: concurrent tabs serialize this cap check.
  const tx = d.transaction(['spend', 'reservations'], 'readwrite');
  const spendStore = tx.objectStore('spend');
  const reservationsStore = tx.objectStore('reservations');
  try {
    const [spendRows, reservationRows] = await Promise.all([
      spendStore.index('byMonth').getAll(month),
      reservationsStore.getAll(),
    ]);
    const now = Date.now();
    const live = reservationRows.filter((r) => r.month === month && r.expiresAt > now);
    for (const expired of reservationRows) if (expired.expiresAt <= now) await reservationsStore.delete(expired.id);
    const spent = spendRows.reduce((sum, r) => sum + r.costGBP, 0);
    const reserved = live.reduce((sum, r) => sum + r.amount, 0);
    if (spent + reserved + estimate > cap) {
      await tx.done;
      throw new AiUnavailableError(
        'cap-reached',
        `This (≈£${estimate.toFixed(3)}) would go over your monthly limit of £${cap.toFixed(2)}. Already-generated questions still work.`,
      );
    }
    await reservationsStore.put({ id, month, amount: estimate, expiresAt: now + RESERVATION_TTL_MS });
    await tx.done;
  } catch (error) {
    try { tx.abort(); } catch { /* transaction may already be complete */ }
    if (error instanceof AiUnavailableError) throw error;
    // A failed cap check must block the paid call.
    throw new AiUnavailableError('cap-reached', 'Could not verify the monthly spending limit. Try again shortly.');
  }
  const renew = () => {
    void d.put('reservations', { id, month, amount: estimate, expiresAt: Date.now() + RESERVATION_TTL_MS })
      .catch(() => { /* the call remains blocked from starting; expiry is the fallback */ });
  };
  const heartbeat = setInterval(renew, Math.floor(RESERVATION_TTL_MS / 3));
  return () => {
    clearInterval(heartbeat);
    void d.delete('reservations', id).catch(() => { /* expiry is the fallback */ });
  };
}

export function estimateCall(call: JsonCall): number {
  return estimateGBP(call.tier, inputChars(call), call.expectedOutputTokens);
}

/**
 * Where calls go instead of the API, when set. The write-ahead script on a computer sets this to Claude Code,
 * so its lessons come out of your Claude subscription (no API key, no spending cap, nothing in the spend log).
 */
let backend: ((call: JsonCall) => Promise<unknown>) | null = null;
export function setBackend(fn: typeof backend): void {
  backend = fn;
}

export async function callJSON<T>(call: JsonCall): Promise<T> {
  if (backend) return (await backend(call)) as T;
  const release = await reserveSpend(estimateCall(call));
  try {
    if (settings.mock()) {
      const out = mockRespond({ ...call, user: (call.prefix ? call.prefix + '\n\n' : '') + call.user });
      await recordSpend(MODELS[call.tier], call.purpose, {
        input_tokens: Math.ceil(inputChars(call) / 3.5),
        output_tokens: 600,
      });
      return out as T;
    }
    return await realCall<T>(call);
  } finally {
    release();
  }
}

type SdkModule = typeof import('@anthropic-ai/sdk');
let sdk: SdkModule | null = null;
let cachedClient: { key: string; client: AnthropicClient } | null = null;
/** The SDK is loaded on first use so the app shell stays small and fast on phones. */
async function getClient(): Promise<{ client: AnthropicClient; Anthropic: SdkModule['default'] }> {
  sdk ??= await import('@anthropic-ai/sdk');
  const Anthropic = sdk.default;
  const key = settings.getApiKey();
  if (!cachedClient || cachedClient.key !== key) {
    // The key belongs to the student and stays on their device; this flag allows the
    // SDK to run in the browser, which is the whole point of a no-server, local-only app.
    cachedClient = { key, client: new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 2 }) };
  }
  return { client: cachedClient.client, Anthropic };
}

/**
 * The request body for a call. The system prompt and any shared prefix carry cache breakpoints:
 * the first call writes them to the prompt cache and later calls within a few minutes read them back
 * at a tenth of the input price. (Prompts shorter than the model's minimum simply aren't cached.)
 */
export function requestParams(call: JsonCall) {
  const cache = { type: 'ephemeral' as const };
  return {
    model: MODELS[call.tier],
    max_tokens: call.maxTokens,
    system: [{ type: 'text' as const, text: call.system, cache_control: cache }],
    messages: [{
      role: 'user' as const,
      content: call.prefix || call.images?.length
        ? [
          ...(call.prefix ? [{ type: 'text' as const, text: call.prefix, cache_control: cache }] : []),
          ...(call.images ?? []).map((data) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/png' as const, data } })),
          { type: 'text' as const, text: call.user },
        ]
        : call.user,
    }],
    output_config: { effort: call.effort ?? ('medium' as const), format: { type: 'json_schema' as const, schema: call.schema } },
    // Sonnet/Opus can hand a refused request to another model server-side instead of failing.
    ...(call.tier !== 'BULK'
      ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
      : {}),
  };
}

type Reply = Awaited<ReturnType<AnthropicClient['beta']['messages']['create']>> & { content: unknown[] };

/** Record what a reply cost and parse its JSON. */
async function readReply<T>(call: JsonCall, response: Pick<Extract<Reply, { usage: unknown }>, 'model' | 'usage' | 'stop_reason' | 'content'>): Promise<T> {
  const model = MODELS[call.tier];
  // Bill at the more expensive of the requested and serving models (a fallback may have run).
  const served = response.model;
  const billModel = costGBP(served, response.usage) > costGBP(model, response.usage) ? served : model;
  await recordSpend(billModel, call.purpose, response.usage);

  if (response.stop_reason === 'refusal') throw new AiUnavailableError('api', 'The model declined this request.', true);
  if (response.stop_reason === 'max_tokens') throw new AiUnavailableError('api', 'The model response was cut off.', true);
  const text = (response.content as { type: string; text?: string }[])
    .filter((b) => b.type === 'text')
    .map((b) => b.text ?? '')
    .join('');
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AiUnavailableError('api', 'The model returned malformed output.', true);
  }
}

async function realCall<T>(call: JsonCall): Promise<T> {
  const { client, Anthropic } = await getClient();
  let response;
  try {
    // Streamed, then collected: the SDK refuses large non-streaming requests (lessons ask for 24k tokens)
    // because they could outlast its 10-minute HTTP timeout. Same result and cost either way.
    const stream = client.beta.messages.stream(requestParams(call));
    if (call.onText) stream.on('text', (_delta, soFar) => call.onText!(soFar));
    response = await stream.finalMessage();
  } catch (err) {
    throw apiError(Anthropic, err);
  }
  return readReply<T>(call, response);
}

/** Turn an SDK error into a message the student can act on. */
function apiError(Anthropic: SdkModule['default'], err: unknown): unknown {
  if (err instanceof Anthropic.AuthenticationError) return new AiUnavailableError('auth', 'The API key was rejected. Check it in Settings.');
  if (err instanceof Anthropic.PermissionDeniedError)
    return new AiUnavailableError('auth', 'This API key is not allowed to use the model. Check your Anthropic Console.');
  if (err instanceof Anthropic.RateLimitError)
    return new AiUnavailableError('api', 'The model provider is rate-limiting requests. Try again in a minute.');
  if (err instanceof Anthropic.BadRequestError) return new AiUnavailableError('api', `Request rejected: ${err.message}`);
  if (err instanceof Anthropic.APIConnectionError)
    return new AiUnavailableError('offline', 'Could not reach the model provider. Using questions already on this device.');
  if (err instanceof Anthropic.APIError) return new AiUnavailableError('api', `Model provider error (${err.status}).`);
  return err;
}

/** Log a call's cost. */
async function recordSpend(
  model: string,
  purpose: string,
  u: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null },
): Promise<void> {
  const d = await db();
  await d.put('spend', {
    id: uid('sp_'),
    at: Date.now(),
    month: monthKey(),
    model,
    purpose,
    inputTokens: u.input_tokens,
    outputTokens: u.output_tokens,
    cacheReadTokens: u.cache_read_input_tokens ?? 0,
    cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
    costGBP: costGBP(model, u),
  });
  notifyChange();
}
