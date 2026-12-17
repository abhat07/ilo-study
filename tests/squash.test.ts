import { afterEach, describe, expect, it, vi } from 'vitest';
import { GitHubRemote } from '../src/sync/remote';

/** A tiny fake of the GitHub endpoints squash() uses: one branch, commits with parents. */
function fakeGitHub() {
  const commits: Record<string, { tree: string; parents: string[] }> = { c1: { tree: 't1', parents: [] }, c2: { tree: 't2', parents: ['c1'] } };
  const gh = { head: 'c2', patches: 0, n: 2 };
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const path = url.replace('https://api.github.com/repos/me/data', '');
    const body = init.body ? JSON.parse(String(init.body)) : {};
    if (init.method === 'PUT') {
      const sha = `c${++gh.n}`;
      commits[sha] = { tree: `t${gh.n}`, parents: [gh.head] };
      gh.head = sha;
      return json({ content: { sha: 'blob' }, commit: { sha } });
    }
    if (path === '/') return json({ default_branch: 'main' });
    if (path === '/git/refs/heads/main' && init.method === 'PATCH') { gh.patches++; gh.head = body.sha; return json({}); }
    if (path === '/git/refs/heads/main') return json({ object: { sha: gh.head } });
    if (path === '/git/commits' && init.method === 'POST') {
      const sha = `c${++gh.n}`;
      commits[sha] = { tree: body.tree, parents: body.parents };
      return json({ sha });
    }
    const m = path.match(/^\/git\/commits\/(\w+)$/);
    if (m) return json({ tree: { sha: commits[m[1]].tree }, parents: commits[m[1]].parents });
    return json({ message: 'unexpected ' + path }, 500);
  });
  return { gh, commits };
}

afterEach(() => vi.unstubAllGlobals());

describe('squashing the sync repo history', () => {
  it('replaces history with one commit holding the same files, only after its own write', async () => {
    const { gh, commits } = fakeGitHub();
    const r = new GitHubRemote('me/data', 'tok');
    expect(await r.squash('x')).toBe(false); // hasn't written yet
    await r.put('sync/data.json.gz', new Uint8Array([1]), null, 'sync');
    const tree = commits[gh.head].tree;
    expect(await r.squash('x')).toBe(true);
    expect(commits[gh.head]).toEqual({ tree, parents: [] });
    expect(await r.squash('x')).toBe(false); // already one commit
    expect(gh.patches).toBe(1);
  });

  it('leaves the repo alone when something else wrote since', async () => {
    const { gh } = fakeGitHub();
    const r = new GitHubRemote('me/data', 'tok');
    await r.put('sync/data.json.gz', new Uint8Array([1]), null, 'sync');
    gh.head = 'c1'; // another device moved the branch
    expect(await r.squash('x')).toBe(false);
    expect(gh.patches).toBe(0);
  });
});
