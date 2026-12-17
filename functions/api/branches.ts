import {
  checkPin,
  errorResponse,
  getDefaultOwner,
  ghFetch,
  isOwnerAllowed,
  isValidSegment,
  jsonResponse,
  type Env,
} from './_github';

interface GitHubBranch {
  name: string;
  commit: { sha: string };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!checkPin(request, env)) {
    return errorResponse('Access PIN required', 401);
  }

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
};
