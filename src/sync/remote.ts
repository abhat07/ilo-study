/**
 * Where the synced copy lives. The app talks to it only through this small interface,
 * so the GitHub implementation can be swapped (and a fake one is used in tests).
 */
export interface RemoteFile {
  bytes: Uint8Array;
  sha: string;
}

export interface Remote {
  /** null when the file doesn't exist yet */
  get(path: string): Promise<RemoteFile | null>;
  /** sha = the version you read (null for a new file). Throws ConflictError if someone wrote in between. */
  put(path: string, bytes: Uint8Array, sha: string | null, message: string): Promise<string>;
  /** names of files in a folder ([] if it doesn't exist) */
  list(dir: string): Promise<string[]>;
  /** delete a file if it exists */
  remove(path: string, message: string): Promise<void>;
}

export class ConflictError extends Error {}
export class RemoteAuthError extends Error {}

// ---------------- GitHub (private repo, fine-grained token with Contents: read & write) ----------------

function toBase64(bytes: Uint8Array): string {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode(...bytes.subarray(i, i + CH));
  return btoa(s);
}

/** "GitHub error 500 on PUT sync/data.json.gz: <GitHub's own message>", so a failure says which request and why */
async function ghError(res: Response, what: string): Promise<Error> {
  const why = await res.text().then((t) => { try { return JSON.parse(t).message ?? t; } catch { return t; } }, () => '');
  return new Error(`GitHub error ${res.status} on ${what}${why ? `: ${String(why).slice(0, 200)}` : ''}`);
}

export class GitHubRemote implements Remote {
  /** the commit made by this remote's last successful write */
  private lastCommit: string | null = null;

  constructor(private repo: string, private token: string) {}

  private git(path: string, init: RequestInit = {}): Promise<Response> {
    return fetch(`https://api.github.com/repos/${this.repo}/${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  }

  /**
   * Replace the repo's history with one commit holding the current files, so old copies of the
   * synced data stop piling up (each sync stores a full copy). Runs only when the newest commit is
   * this remote's own last write, i.e. nothing else wrote since. Returns true when it squashed.
   * shortcut: another device writing in the second between the check and the ref update loses that
   * one write (its data goes up again on its next sync); fine for one person's devices.
   */
  async squash(message: string): Promise<boolean> {
    if (!this.lastCommit) return false;
    const repo = await this.git('');
    if (!repo.ok) throw await ghError(repo, 'repository check');
    const ref = `git/refs/heads/${(await repo.json()).default_branch}`;
    const head = await this.git(ref);
    if (!head.ok) throw await ghError(head, `GET ${ref}`);
    const headSha: string = (await head.json()).object.sha;
    if (headSha !== this.lastCommit) return false;
    const c = await this.git(`git/commits/${headSha}`);
    if (!c.ok) throw await ghError(c, 'GET head commit');
    const commit = await c.json();
    if (!commit.parents?.length) return false; // already a single commit
    const made = await this.git('git/commits', { method: 'POST', body: JSON.stringify({ message, tree: commit.tree.sha, parents: [] }) });
    if (!made.ok) throw await ghError(made, 'create squashed commit');
    const sha: string = (await made.json()).sha;
    const moved = await this.git(ref, { method: 'PATCH', body: JSON.stringify({ sha, force: true }) });
    if (!moved.ok) throw await ghError(moved, `PATCH ${ref}`);
    this.lastCommit = sha;
    return true;
  }

  private url(path: string) {
    return `https://api.github.com/repos/${this.repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
  }

  private async req(path: string, init: RequestInit & { raw?: boolean } = {}): Promise<Response> {
    const res = await fetch(this.url(path), {
      ...init,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: init.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
    if (res.status === 401 || res.status === 403) {
      throw new RemoteAuthError(
        res.status === 401 ? 'GitHub rejected the token (expired or wrong).' : 'The token cannot access this repository. Check it has Contents: Read and write for this repo.',
      );
    }
    return res;
  }

  async check(): Promise<{ private: boolean; canWrite: boolean }> {
    const res = await fetch(`https://api.github.com/repos/${this.repo}`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    });
    if (res.status === 401) throw new RemoteAuthError('GitHub rejected the token.');
    if (res.status === 404) throw new RemoteAuthError('Repository not found, or the token has no access to it.');
    if (!res.ok) throw await ghError(res, 'repository check');
    const j = await res.json();
    return { private: !!j.private, canWrite: !!j.permissions?.push };
  }

  async get(path: string): Promise<RemoteFile | null> {
    const meta = await this.req(path);
    if (meta.status === 404) return null;
    if (!meta.ok) throw await ghError(meta, `GET ${path}`);
    const j = await meta.json();
    const raw = await this.req(path, { raw: true });
    if (!raw.ok) throw await ghError(raw, `GET ${path} (raw)`);
    return { bytes: new Uint8Array(await raw.arrayBuffer()), sha: j.sha };
  }

  async put(path: string, bytes: Uint8Array, sha: string | null, message: string): Promise<string> {
    const res = await this.req(path, {
      method: 'PUT',
      body: JSON.stringify({ message, content: toBase64(bytes), ...(sha ? { sha } : {}) }),
    });
    if (res.status === 409 || res.status === 422) throw new ConflictError('The synced copy changed while syncing.');
    if (!res.ok) throw await ghError(res, `PUT ${path} (${Math.round(bytes.length / 1024)} KB)`);
    const j = await res.json();
    this.lastCommit = j.commit.sha;
    return j.content.sha;
  }

  async remove(path: string, message: string): Promise<void> {
    const meta = await this.req(path);
    if (meta.status === 404) return;
    if (!meta.ok) throw await ghError(meta, `GET ${path}`);
    const { sha } = await meta.json();
    const res = await this.req(path, { method: 'DELETE', body: JSON.stringify({ message, sha }) });
    if (!res.ok && res.status !== 404) throw await ghError(res, `DELETE ${path}`);
    if (res.ok) this.lastCommit = (await res.json()).commit.sha;
  }

  async list(dir: string): Promise<string[]> {
    const res = await this.req(dir);
    if (res.status === 404) return [];
    if (!res.ok) throw await ghError(res, `list ${dir}`);
    const j = await res.json();
    return Array.isArray(j) ? j.map((e: { name: string }) => e.name) : [];
  }
}

/** In-memory remote for tests. */
export class MemoryRemote implements Remote {
  files = new Map<string, RemoteFile>();
  private n = 0;
  async get(path: string) {
    const f = this.files.get(path);
    return f ? { bytes: f.bytes.slice(), sha: f.sha } : null;
  }
  async put(path: string, bytes: Uint8Array, sha: string | null, _message?: string) {
    void _message;
    const cur = this.files.get(path);
    if ((cur?.sha ?? null) !== sha) throw new ConflictError('conflict');
    const next = `sha${++this.n}`;
    this.files.set(path, { bytes: bytes.slice(), sha: next });
    return next;
  }
  async remove(path: string) {
    this.files.delete(path);
  }
  async list(dir: string) {
    return [...this.files.keys()].filter((k) => k.startsWith(dir + '/')).map((k) => k.slice(dir.length + 1));
  }
}
