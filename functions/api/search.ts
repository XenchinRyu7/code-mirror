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

interface GitHubSearchItem {
  name: string;
  path: string;
  text_matches?: Array<{
    fragment: string;
    matches?: Array<{ text: string; indices: [number, number] }>;
  }>;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!checkPin(request, env)) {
    return errorResponse('Access PIN required', 401);
  }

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
  if (query.length < 2) {
    return jsonResponse({ totalCount: 0, items: [] });
  }

  if (!env.GITHUB_TOKEN || !env.GITHUB_TOKEN.trim()) {
    return errorResponse('GitHub Code Search requires GITHUB_TOKEN in Cloudflare Pages environment variables', 401);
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

  return jsonResponse({
    totalCount: data.total_count || items.length,
    items,
  });
};
