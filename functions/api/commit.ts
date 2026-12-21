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

interface GitHubCommitDetail {
  sha: string;
  commit?: {
    message?: string;
    author?: { name?: string; date?: string };
  };
  author?: { login?: string } | null;
  parents?: Array<{ sha: string }>;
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

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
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
};
