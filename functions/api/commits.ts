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

interface GitHubCommitListItem {
  sha: string;
  commit: {
    message: string;
    author?: { name?: string; date?: string };
  };
  author?: { login?: string } | null;
  parents?: Array<{ sha: string }>;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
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
};
