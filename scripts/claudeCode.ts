/**
 * Run one of the app's AI calls through Claude Code (`claude -p`), signed in with your Claude subscription.
 * Same model, effort, instructions and reply format as the API call; Claude Code's own tools, plugins, hooks,
 * MCP servers and project files are all switched off, so it behaves like the plain API call.
 * (Starting the process is in write-ahead.mjs; this part has no Node imports so the tests type-check it.)
 */
import { MODELS, SPARE } from '../src/ai/pricing';
import { AiUnavailableError, REFUSAL, RefusedError, StuckError, type JsonCall } from '../src/ai/client';

export { StuckError };

/** The Claude usage limit (or a sign-in problem): stop the run, try again next time. */
export class StopRun extends AiUnavailableError {
  constructor(message: string) {
    super('api', message);
  }
}

/** One request to Claude Code; `model` overrides the tier's. */
export type Send = (call: JsonCall, model?: string) => Promise<unknown>;

/**
 * The safety filters are hit and miss on ordinary biology, and differ between models: a declined request goes to the next one.
 * (The app's own API calls get this from the API.) Only when every model declines is the request given up.
 */
export const askAround = (send: Send) => async (call: JsonCall): Promise<unknown> => {
  const strong: JsonCall = { ...call, tier: 'MARK' };
  const tries: [JsonCall, string?][] = call.tier === 'BULK' ? [[call], [call], [strong], [strong, SPARE]] : [[call], [call, SPARE]];
  for (const [i, [c, model]] of tries.entries()) {
    try {
      return await send(c, model);
    } catch (e) {
      if (!(e instanceof RefusedError) || i === tries.length - 1) throw e;
    }
  }
};

export function claudeArgs(call: JsonCall, model: string = MODELS[call.tier]): string[] {
  return [
    '-p',
    '--model', model,
    '--effort', call.effort ?? 'medium',
    '--system-prompt', call.system,
    '--json-schema', JSON.stringify(call.schema),
    '--output-format', 'json',
    '--tools', '',
    '--setting-sources', '',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-session-persistence',
  ];
}

/**
 * Claude Code editing the files in its working folder, for a notepad note (codeNotes.ts). No Bash and no web.
 * acceptEdits allows edits inside the folder; --restricted keeps reading and editing inside it, and anything that
 * would ask permission is refused. (Naming Edit or Write in --allowedTools would let them out of the folder.)
 */
export function codeArgs(): string[] {
  return [
    '-p',
    '--model', MODELS.MARK,
    '--effort', 'medium',
    '--json-schema', JSON.stringify({ type: 'object', properties: { reply: { type: 'string' } }, required: ['reply'], additionalProperties: false }),
    '--output-format', 'json',
    '--tools', 'Read,Edit,Write,Glob,Grep',
    '--permission-mode', 'acceptEdits',
    '--permission-prompts', 'none',
    '--restricted',
    '--setting-sources', '',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-session-persistence',
  ];
}

/** The `--output-format json` result → the reply object. */
export function parseResult(stdout: string): unknown {
  let r: { is_error?: boolean; result?: string; structured_output?: unknown; subtype?: string };
  try {
    r = JSON.parse(stdout.trim().split('\n').pop() ?? '');
  } catch {
    throw new Error(`Claude Code gave an unreadable reply: ${stdout.slice(0, 200)}`);
  }
  if (r.is_error) {
    const msg = r.result || r.subtype || 'unknown error';
    // it kept missing the reply format: another model may manage, and one bad reply mustn't end the run
    if (r.subtype === 'error_max_structured_output_retries') throw new RefusedError('Claude Code: no reply in the right format');
    if (REFUSAL.test(msg)) throw new RefusedError(`Claude Code: ${msg.split('\n')[0]}`);
    if (/limit|log ?in|sign ?in|auth|credit|subscription|overloaded/i.test(msg)) throw new StopRun(`Claude Code: ${msg}`);
    throw new Error(`Claude Code: ${msg}`);
  }
  if (r.structured_output !== undefined) return r.structured_output;
  try {
    return JSON.parse(r.result ?? '');
  } catch {
    throw new RefusedError('Claude Code returned malformed output.'); // as above: ask another model
  }
}
