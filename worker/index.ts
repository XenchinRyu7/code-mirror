import {
  checkPin,
  detectLanguage,
  errorResponse,
  getDefaultOwner,
  getDefaultRepo,
  ghFetch,
  isBinaryPath,
  isOwnerAllowed,
  isValidSegment,
  jsonResponse,
  type Env as BaseEnv,
} from '../functions/api/_github';

interface Env extends BaseEnv {
  ASSETS: Fetcher;
}

interface GitHubRepo {
  name: string;
  full_name: string;
  owner: { login: string };
  description: string | null;
  private: boolean;
  default_branch: string;
  language: string | null;
  pushed_at: string;
}

interface GitHubBranch {
  name: string;
  commit: { sha: string };
}

interface GitTreeItem {
  path: string;
  type: 'blob' | 'tree' | 'commit';
  size?: number;
  sha: string;
}

interface TreeNode {
  name: string;
  path: string;
  type: 'dir' | 'file';
  language?: string;
  size?: number;
  binary?: boolean;
  children?: TreeNode[];
}

interface FileEntry {
  path: string;
  name: string;
  language: string;
  size: number;
  binary: boolean;
}

interface GitHubSearchItem {
  name: string;
  path: string;
  text_matches?: Array<{
    fragment: string;
    matches?: Array<{ text: string; indices: [number, number] }>;
  }>;
}

function buildTree(files: FileEntry[]): TreeNode[] {
  const root: TreeNode = { name: '', path: '', type: 'dir', children: [] };

  for (const file of files) {
    const parts = file.path.split('/');
    let current = root;
    let currentPath = '';

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      const isFile = i === parts.length - 1;

      if (isFile) {
        current.children!.push({
          name: part,
          path: file.path,
          type: 'file',
          language: file.language,
          size: file.size,
          binary: file.binary,
        });
      } else {
        let dir = current.children!.find((c) => c.type === 'dir' && c.name === part);
        if (!dir) {
          dir = { name: part, path: currentPath, type: 'dir', children: [] };
          current.children!.push(dir);
        }
        current = dir;
      }
    }
  }

  function sortNodes(nodes: TreeNode[]) {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });
    for (const node of nodes) {
      if (node.type === 'dir' && node.children) sortNodes(node.children);
    }
  }

  sortNodes(root.children!);
  return root.children!;
}

async function handleConfig(request: Request, env: Env): Promise<Response> {
  const pinRequired = Boolean((env.ACCESS_PIN || '').trim());
  const authenticated = checkPin(request, env);
  if (pinRequired && !authenticated) {
    return jsonResponse({
      defaultOwner: '',
      defaultRepo: '',
      hasToken: false,
      pinRequired: true,
      authenticated: false,
    });
  }
  return jsonResponse({
    defaultOwner: getDefaultOwner(env),
    defaultRepo: getDefaultRepo(env),
    hasToken: Boolean((env.GITHUB_TOKEN || '').trim()),
    pinRequired,
    authenticated,
  });
}

async function handleRepos(request: Request, env: Env): Promise<Response> {
  if (!checkPin(request, env)) return errorResponse('Access PIN required', 401);

  const url = new URL(request.url);
  const owner = url.searchParams.get('owner') || getDefaultOwner(env);
  const nocache = url.searchParams.get('nocache') === '1';

  if (!isValidSegment(owner)) return errorResponse('Invalid owner name', 400);
  if (!isOwnerAllowed(owner, env)) {
    return errorResponse(`Owner "${owner}" is not allowed by proxy policy`, 403);
  }

  const hasToken = Boolean((env.GITHUB_TOKEN || '').trim());
  const apiPath = hasToken
    ? '/user/repos?affiliation=owner,collaborator,organization_member&sort=pushed&direction=desc&per_page=100'
    : `/users/${encodeURIComponent(owner)}/repos?sort=pushed&direction=desc&per_page=100`;

  const res = await ghFetch(apiPath, env, { nocache });
  if (!res.ok) {
    const text = await res.text();
    return errorResponse(`GitHub API error (${res.status}): ${text.slice(0, 200)}`, res.status);
  }

  const rawRepos = (await res.json()) as GitHubRepo[];
  const repos = rawRepos
    .filter((r) => isOwnerAllowed(r.owner.login, env))
    .map((r) => ({
      owner: r.owner.login,
      name: r.name,
      fullName: r.full_name,
      description: r.description || '',
      isPrivate: r.private,
      defaultBranch: r.default_branch || 'main',
      language: r.language || '',
      pushedAt: r.pushed_at,
    }));

  return jsonResponse({ repos }, 200, nocache ? 0 : 60);
}

async function handleBranches(request: Request, env: Env): Promise<Response> {
  if (!checkPin(request, env)) return errorResponse('Access PIN required', 401);

  const url = new URL(request.url);
  const owner = url.searchParams.get('owner') || getDefaultOwner(env);
  const repo = url.searchParams.get('repo') || '';
  const nocache = url.searchParams.get('nocache') === '1';

  if (!isValidSegment(owner) || !isValidSegment(repo)) {
    return errorResponse('Invalid owner or repo name', 400);
  }
  if (!isOwnerAllowed(owner, env)) {
    return errorResponse(`Owner "${owner}" is not allowed by proxy policy`, 403);
  }

  const [repoRes, branchesRes] = await Promise.all([
    ghFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, env, { nocache }),
    ghFetch(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`,
      env,
      { nocache }
    ),
  ]);

  if (!repoRes.ok) {
    return errorResponse(`Repository ${owner}/${repo} not found or inaccessible (${repoRes.status})`, repoRes.status);
  }
  if (!branchesRes.ok) {
    return errorResponse(`Failed to list branches (${branchesRes.status})`, branchesRes.status);
  }

  const repoData = (await repoRes.json()) as { default_branch?: string; description?: string; private?: boolean };
  const branchList = (await branchesRes.json()) as GitHubBranch[];

  return jsonResponse(
    {
      defaultBranch: repoData.default_branch || 'main',
      description: repoData.description || '',
      isPrivate: Boolean(repoData.private),
      branches: branchList.map((b) => ({
        name: b.name,
        sha: b.commit.sha.slice(0, 7),
      })),
    },
    200,
    nocache ? 0 : 45
  );
}

async function handleTree(request: Request, env: Env): Promise<Response> {
  if (!checkPin(request, env)) return errorResponse('Access PIN required', 401);

  const url = new URL(request.url);
  const owner = url.searchParams.get('owner') || getDefaultOwner(env);
  const repo = url.searchParams.get('repo') || '';
  const ref = url.searchParams.get('ref') || 'main';
  const nocache = url.searchParams.get('nocache') === '1';

  if (!isValidSegment(owner) || !isValidSegment(repo)) {
    return errorResponse('Invalid owner or repo name', 400);
  }
  if (!isOwnerAllowed(owner, env)) {
    return errorResponse(`Owner "${owner}" is not allowed by proxy policy`, 403);
  }

  const encodedRef = encodeURIComponent(ref);
  const [commitRes, treeRes] = await Promise.all([
    ghFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodedRef}`, env, {
      nocache,
    }),
    ghFetch(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodedRef}?recursive=1`,
      env,
      { nocache }
    ),
  ]);

  if (!treeRes.ok) {
    const text = await treeRes.text();
    return errorResponse(
      `Failed to load tree for ${owner}/${repo}@${ref} (${treeRes.status}): ${text.slice(0, 180)}`,
      treeRes.status
    );
  }

  const treeData = (await treeRes.json()) as { tree?: GitTreeItem[]; truncated?: boolean };
  const commitData = commitRes.ok
    ? ((await commitRes.json()) as {
        sha?: string;
        commit?: { message?: string; author?: { name?: string; date?: string } };
      })
    : null;

  const files: FileEntry[] = (treeData.tree || [])
    .filter((item) => item.type === 'blob')
    .map((item) => {
      const name = item.path.split('/').pop() || item.path;
      return {
        path: item.path,
        name,
        language: detectLanguage(item.path),
        size: item.size || 0,
        binary: isBinaryPath(item.path),
      };
    });

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);

  return jsonResponse(
    {
      meta: {
        owner,
        repo,
        ref,
        commitSha: commitData?.sha ? commitData.sha.slice(0, 7) : ref,
        commitFullSha: commitData?.sha || '',
        commitMessage: (commitData?.commit?.message || '').split('\n')[0],
        commitAuthor: commitData?.commit?.author?.name || '',
        commitDate: commitData?.commit?.author?.date || '',
        truncated: Boolean(treeData.truncated),
        totalFiles: files.length,
        totalBytes,
      },
      tree: buildTree(files),
      files,
    },
    200,
    nocache ? 0 : 45
  );
}

async function handleFile(request: Request, env: Env): Promise<Response> {
  if (!checkPin(request, env)) return errorResponse('Access PIN required', 401);

  const url = new URL(request.url);
  const owner = url.searchParams.get('owner') || getDefaultOwner(env);
  const repo = url.searchParams.get('repo') || '';
  const ref = url.searchParams.get('ref') || 'main';
  const filePath = url.searchParams.get('path') || '';
  const nocache = url.searchParams.get('nocache') === '1';

  if (!isValidSegment(owner) || !isValidSegment(repo) || !filePath) {
    return errorResponse('Missing or invalid owner, repo, or path', 400);
  }
  if (!isOwnerAllowed(owner, env)) {
    return errorResponse(`Owner "${owner}" is not allowed by proxy policy`, 403);
  }
  if (isBinaryPath(filePath)) {
    return errorResponse('Binary files cannot be previewed in Monaco Editor', 415);
  }

  const encodedPath = filePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  const res = await ghFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(ref)}`,
    env,
    { accept: 'application/vnd.github.raw+json', nocache }
  );

  if (!res.ok) {
    const text = await res.text();
    return errorResponse(`Failed to load ${filePath} (${res.status}): ${text.slice(0, 160)}`, res.status);
  }

  const buf = await res.arrayBuffer();
  if (buf.byteLength > 1_500_000) {
    return errorResponse(`File is too large (${(buf.byteLength / 1024 / 1024).toFixed(2)} MB) to open in browser`, 413);
  }

  const sample = new Uint8Array(buf, 0, Math.min(buf.byteLength, 4096));
  for (let i = 0; i < sample.length; i++) {
    if (sample[i] === 0) {
      return errorResponse('Binary file detected and skipped', 415);
    }
  }

  const text = new TextDecoder('utf-8').decode(buf);
  return new Response(text, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': nocache ? 'no-store' : 'public, max-age=120, s-maxage=120',
    },
  });
}

async function handleSearch(request: Request, env: Env): Promise<Response> {
  if (!checkPin(request, env)) return errorResponse('Access PIN required', 401);

  const url = new URL(request.url);
  const owner = url.searchParams.get('owner') || getDefaultOwner(env);
  const repo = url.searchParams.get('repo') || '';
  const query = (url.searchParams.get('q') || '').trim();

  if (!isValidSegment(owner) || !isValidSegment(repo)) {
    return errorResponse('Invalid owner or repo name', 400);
  }
  if (!isOwnerAllowed(owner, env)) {
    return errorResponse(`Owner "${owner}" is not allowed by proxy policy`, 403);
  }
  if (query.length < 2) return jsonResponse({ totalCount: 0, items: [] });

  if (!env.GITHUB_TOKEN || !env.GITHUB_TOKEN.trim()) {
    return errorResponse('GitHub Code Search requires GITHUB_TOKEN in Cloudflare environment variables', 401);
  }

  const q = encodeURIComponent(`${query} repo:${owner}/${repo}`);
  const res = await ghFetch(`/search/code?q=${q}&per_page=35`, env, {
    accept: 'application/vnd.github.text-match+json',
    nocache: true,
  });

  if (!res.ok) {
    const text = await res.text();
    return errorResponse(`GitHub Search error (${res.status}): ${text.slice(0, 180)}`, res.status);
  }

  const data = (await res.json()) as { total_count?: number; items?: GitHubSearchItem[] };
  const items = (data.items || []).map((item) => ({
    name: item.name,
    path: item.path,
    fragments: (item.text_matches || []).map((tm) => ({
      fragment: tm.fragment,
      matches: tm.matches || [],
    })),
  }));

  return jsonResponse({ totalCount: data.total_count || items.length, items });
}

interface GitHubCommitListItem {
  sha: string;
  commit: {
    message: string;
    author?: { name?: string; date?: string };
  };
  author?: { login?: string } | null;
  parents?: Array<{ sha: string }>;
}

interface GitHubCommitDetail extends GitHubCommitListItem {
  stats?: { additions?: number; deletions?: number; total?: number };
  files?: Array<{
    filename: string;
    previous_filename?: string;
    status: string;
    additions: number;
    deletions: number;
    changes: number;
  }>;
}

async function handleCommits(request: Request, env: Env): Promise<Response> {
  if (!checkPin(request, env)) return errorResponse('Access PIN required', 401);

  const url = new URL(request.url);
  const owner = url.searchParams.get('owner') || getDefaultOwner(env);
  const repo = url.searchParams.get('repo') || '';
  const ref = url.searchParams.get('ref') || 'main';
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const nocache = url.searchParams.get('nocache') === '1';

  if (!isValidSegment(owner) || !isValidSegment(repo)) {
    return errorResponse('Invalid owner or repo name', 400);
  }
  if (!isOwnerAllowed(owner, env)) {
    return errorResponse(`Owner "${owner}" is not allowed by proxy policy`, 403);
  }

  const res = await ghFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?sha=${encodeURIComponent(ref)}&per_page=30&page=${page}`,
    env,
    { nocache }
  );

  if (!res.ok) {
    const text = await res.text();
    return errorResponse(`Failed to load commits (${res.status}): ${text.slice(0, 180)}`, res.status);
  }

  const raw = (await res.json()) as GitHubCommitListItem[];
  const commits = raw.map((c) => {
    const fullMessage = c.commit.message || '';
    return {
      sha: c.sha,
      shortSha: c.sha.slice(0, 7),
      message: fullMessage.split('\n')[0],
      fullMessage,
      author: c.commit.author?.name || c.author?.login || 'Unknown',
      date: c.commit.author?.date || '',
      parentSha: c.parents?.[0]?.sha || '',
    };
  });

  return jsonResponse({ commits, page, hasMore: commits.length === 30 }, 200, nocache ? 0 : 45);
}

async function handleCommitDetail(request: Request, env: Env): Promise<Response> {
  if (!checkPin(request, env)) return errorResponse('Access PIN required', 401);

  const url = new URL(request.url);
  const owner = url.searchParams.get('owner') || getDefaultOwner(env);
  const repo = url.searchParams.get('repo') || '';
  const sha = url.searchParams.get('sha') || '';
  const nocache = url.searchParams.get('nocache') === '1';

  if (!isValidSegment(owner) || !isValidSegment(repo) || !isValidSegment(sha)) {
    return errorResponse('Invalid owner, repo, or commit SHA', 400);
  }
  if (!isOwnerAllowed(owner, env)) {
    return errorResponse(`Owner "${owner}" is not allowed by proxy policy`, 403);
  }

  const res = await ghFetch(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(sha)}`,
    env,
    { nocache }
  );

  if (!res.ok) {
    const text = await res.text();
    return errorResponse(`Failed to load commit ${sha} (${res.status}): ${text.slice(0, 180)}`, res.status);
  }

  const c = (await res.json()) as GitHubCommitDetail;
  const fullMessage = c.commit?.message || '';
  const parentSha = c.parents?.[0]?.sha || '';

  return jsonResponse(
    {
      commit: {
        sha: c.sha,
        shortSha: c.sha.slice(0, 7),
        message: fullMessage.split('\n')[0],
        fullMessage,
        author: c.commit?.author?.name || c.author?.login || 'Unknown',
        date: c.commit?.author?.date || '',
        parentSha,
        parentShortSha: parentSha ? parentSha.slice(0, 7) : '',
        stats: {
          additions: c.stats?.additions || 0,
          deletions: c.stats?.deletions || 0,
          total: c.stats?.total || 0,
        },
        files: (c.files || []).map((f) => ({
          filename: f.filename,
          previousFilename: f.previous_filename || '',
          status: f.status,
          additions: f.additions || 0,
          deletions: f.deletions || 0,
          changes: f.changes || 0,
          language: detectLanguage(f.filename),
          binary: isBinaryPath(f.filename),
        })),
      },
    },
    200,
    nocache ? 0 : 120
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'GET') {
      switch (url.pathname) {
        case '/api/config':
          return handleConfig(request, env);
        case '/api/repos':
          return handleRepos(request, env);
        case '/api/branches':
          return handleBranches(request, env);
        case '/api/tree':
          return handleTree(request, env);
        case '/api/file':
          return handleFile(request, env);
        case '/api/search':
          return handleSearch(request, env);
        case '/api/commits':
          return handleCommits(request, env);
        case '/api/commit':
          return handleCommitDetail(request, env);
      }
    }

    if (url.pathname.startsWith('/api/')) {
      return errorResponse('Not found', 404);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
