/**
 * Run one of the app's AI calls through Claude Code (`claude -p`), signed in with your Claude subscription.
 * Same model, effort, instructions and reply format as the API call; Claude Code's own tools, plugins, hooks,
 * MCP servers and project files are all switched off, so it behaves like the plain API call.
 * (Starting the process is in write-ahead.mjs; this part has no Node imports so the tests type-check it.)
 */
import { MODELS } from '../src/ai/pricing';
import { AiUnavailableError, REFUSAL, RefusedError, StuckError, type JsonCall } from '../src/ai/client';

export { StuckError };

/** The Claude usage limit (or a sign-in problem): stop the run, try again next time. */
export class StopRun extends AiUnavailableError {
  constructor(message: string) {
    super('api', message);
  }
}

export function claudeArgs(call: JsonCall): string[] {
  return [
    '-p',
    '--model', MODELS[call.tier],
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
    if (REFUSAL.test(msg)) throw new RefusedError(`Claude Code: ${msg.split('\n')[0]}`);
    if (/limit|log ?in|sign ?in|auth|credit|subscription|overloaded/i.test(msg)) throw new StopRun(`Claude Code: ${msg}`);
    throw new Error(`Claude Code: ${msg}`);
  }
  if (r.structured_output !== undefined) return r.structured_output;
  try {
    return JSON.parse(r.result ?? '');
  } catch {
    throw new Error('Claude Code returned malformed output.');
  }
}
