import {
  checkPin,
  detectLanguage,
  errorResponse,
  getDefaultOwner,
  ghFetch,
  isBinaryPath,
  isOwnerAllowed,
  isValidSegment,
  jsonResponse,
  type Env,
} from './_github';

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

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!checkPin(request, env)) {
    return errorResponse('Access PIN required', 401);
  }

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
    return errorResponse(`Failed to load tree for ${owner}/${repo}@${ref} (${treeRes.status}): ${text.slice(0, 180)}`, treeRes.status);
  }

  const treeData = (await treeRes.json()) as { tree?: GitTreeItem[]; truncated?: boolean };
  const commitData = commitRes.ok
    ? ((await commitRes.json()) as {
        sha?: string;
        commit?: {
          message?: string;
          author?: { name?: string; date?: string };
        };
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
};
