export interface Env {
  GITHUB_TOKEN?: string;
  DEFAULT_OWNER?: string;
  DEFAULT_REPO?: string;
  ALLOWED_OWNERS?: string;
  ACCESS_PIN?: string;
}

export function getDefaultOwner(env: Env): string {
  return (env.DEFAULT_OWNER || 'XenchinRyu7').trim();
}

export function getDefaultRepo(env: Env): string {
  return (env.DEFAULT_REPO || 'nusamart').trim();
}

export function isOwnerAllowed(owner: string, env: Env): boolean {
  const raw = (env.ALLOWED_OWNERS || getDefaultOwner(env)).trim();
  if (raw === '*') return true;
  const allowed = raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(owner.toLowerCase());
}

export function isValidSegment(value: string | null | undefined): value is string {
  if (!value) return false;
  return /^[a-zA-Z0-9._-]+$/.test(value);
}

export function checkPin(request: Request, env: Env): boolean {
  const expected = (env.ACCESS_PIN || '').trim();
  if (!expected) return true;
  const provided = (request.headers.get('X-Access-Pin') || '').trim();
  if (provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return diff === 0;
}

export function jsonResponse(data: unknown, status = 200, cacheSeconds = 0): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control':
      cacheSeconds > 0
        ? `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}`
        : 'no-store',
  };
  return new Response(JSON.stringify(data), { status, headers });
}

export function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status, 0);
}

export async function ghFetch(
  apiPath: string,
  env: Env,
  options: { accept?: string; nocache?: boolean } = {}
): Promise<Response> {
  const headers: Record<string, string> = {
    'User-Agent': 'code-mirror-cf-pages/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
    Accept: options.accept || 'application/vnd.github+json',
  };

  if (env.GITHUB_TOKEN && env.GITHUB_TOKEN.trim()) {
    headers.Authorization = `Bearer ${env.GITHUB_TOKEN.trim()}`;
  }

  return fetch(`https://api.github.com${apiPath}`, {
    headers,
    cf: options.nocache
      ? { cacheTtl: 0, cacheEverything: false }
      : { cacheTtl: 45, cacheEverything: true },
  });
}

export function detectLanguage(filePath: string): string {
  const base = filePath.split('/').pop() || filePath;
  const lower = base.toLowerCase();

  if (lower === 'dockerfile' || lower.endsWith('.dockerfile') || lower.startsWith('dockerfile.')) {
    return 'dockerfile';
  }
  if (lower === 'makefile' || lower.endsWith('.mk')) return 'shell';
  if (lower === 'go.mod' || lower === 'go.sum') return 'go';
  if (lower === '.gitignore' || lower === '.dockerignore' || lower === '.editorconfig') return 'ini';

  const dotIdx = lower.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lower.slice(dotIdx) : '';

  const map: Record<string, string> = {
    '.go': 'go',
    '.ts': 'typescript',
    '.tsx': 'typescript',
    '.mts': 'typescript',
    '.cts': 'typescript',
    '.js': 'javascript',
    '.jsx': 'javascript',
    '.mjs': 'javascript',
    '.cjs': 'javascript',
    '.json': 'json',
    '.jsonc': 'json',
    '.yaml': 'yaml',
    '.yml': 'yaml',
    '.sql': 'sql',
    '.md': 'markdown',
    '.mdx': 'markdown',
    '.html': 'html',
    '.htm': 'html',
    '.css': 'css',
    '.scss': 'scss',
    '.less': 'less',
    '.sh': 'shell',
    '.bash': 'shell',
    '.zsh': 'shell',
    '.py': 'python',
    '.rs': 'rust',
    '.java': 'java',
    '.kt': 'kotlin',
    '.kts': 'kotlin',
    '.swift': 'swift',
    '.c': 'c',
    '.h': 'c',
    '.cpp': 'cpp',
    '.hpp': 'cpp',
    '.cs': 'csharp',
    '.php': 'php',
    '.rb': 'ruby',
    '.xml': 'xml',
    '.svg': 'xml',
    '.toml': 'ini',
    '.ini': 'ini',
    '.conf': 'ini',
    '.env': 'ini',
    '.graphql': 'graphql',
    '.gql': 'graphql',
    '.proto': 'protobuf',
    '.dart': 'dart',
    '.tf': 'hcl',
  };

  return map[ext] || 'plaintext';
}

export const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.tiff',
  '.pdf', '.zip', '.tar', '.gz', '.bz2', '.xz', '.7z', '.rar',
  '.woff', '.woff2', '.ttf', '.eot', '.otf',
  '.mp3', '.mp4', '.wav', '.ogg', '.webm', '.avi', '.mov',
  '.exe', '.dll', '.so', '.dylib', '.bin', '.wasm', '.pyc', '.class', '.jar',
  '.db', '.sqlite', '.sqlite3', '.lockb', '.apk', '.ipa',
]);

export function isBinaryPath(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  if (dotIdx === -1) return false;
  return BINARY_EXTENSIONS.has(lower.slice(dotIdx));
}
