import {
  checkPin,
  errorResponse,
  getDefaultOwner,
  ghFetch,
  isBinaryPath,
  isOwnerAllowed,
  isValidSegment,
  type Env,
} from './_github';

const MAX_BYTES = 1_500_000; // 1.5 MB safety cap for in-browser Monaco editor

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!checkPin(request, env)) {
    return errorResponse('Access PIN required', 401);
  }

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
  if (buf.byteLength > MAX_BYTES) {
    return errorResponse(`File is too large (${(buf.byteLength / 1024 / 1024).toFixed(2)} MB) to open in browser`, 413);
  }

  // Quick null-byte binary check on first 4KB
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
};
