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

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!checkPin(request, env)) {
    return errorResponse('Access PIN required', 401);
  }

  const url = new URL(request.url);
  const owner = url.searchParams.get('owner') || getDefaultOwner(env);
  const nocache = url.searchParams.get('nocache') === '1';

  if (!isValidSegment(owner)) {
    return errorResponse('Invalid owner name', 400);
  }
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
};
