import './styles.css';
import { monaco } from './monaco';
import type {
  BranchSummary,
  CommitChangedFile,
  CommitDetail,
  CommitSummary,
  FileEntry,
  RepoSummary,
  SearchResultItem,
  TreeMeta,
  TreeNode,
  TreeResponse,
  ViewerConfig,
} from './types';

// DOM Elements
const appEl = document.getElementById('app')!;
const activeRepoLabel = document.getElementById('active-repo-label')!;
const btnRepoSwitcher = document.getElementById('btn-repo-switcher')!;
const branchSelect = document.getElementById('branch-select') as HTMLSelectElement;
const commitBadgeEl = document.getElementById('commit-badge')!;
const btnResetRef = document.getElementById('btn-reset-ref')!;
const sidebarEl = document.getElementById('sidebar')!;
const resizerEl = document.getElementById('sidebar-resizer')!;
const fileTreeEl = document.getElementById('file-tree')!;
const treeFilterInput = document.getElementById('tree-filter') as HTMLInputElement;
const tabBarEl = document.getElementById('tab-bar')!;
const breadcrumbsEl = document.getElementById('breadcrumbs')!;
const monacoContainer = document.getElementById('monaco-container')!;
const monacoDiffContainer = document.getElementById('monaco-diff-container')!;
const welcomeScreen = document.getElementById('welcome-screen')!;
const welcomeRepoEl = document.getElementById('welcome-repo')!;
const welcomeCommitEl = document.getElementById('welcome-commit')!;
const statFilesEl = document.getElementById('stat-files')!;
const statSizeEl = document.getElementById('stat-size')!;

const statusBranchEl = document.getElementById('status-branch')!;
const statusCommitMsgEl = document.getElementById('status-commit-msg')!;
const statusCursorEl = document.getElementById('status-cursor')!;
const statusLinesEl = document.getElementById('status-lines')!;
const statusSizeEl = document.getElementById('status-size')!;
const statusLangEl = document.getElementById('status-lang')!;

const navExplorerBtn = document.getElementById('nav-explorer')!;
const navSearchBtn = document.getElementById('nav-search')!;
const navCommitsBtn = document.getElementById('nav-commits')!;
const panelExplorerEl = document.getElementById('panel-explorer')!;
const panelSearchEl = document.getElementById('panel-search')!;
const panelCommitsEl = document.getElementById('panel-commits')!;
const globalSearchInput = document.getElementById('global-search-input') as HTMLInputElement;
const searchResultsEl = document.getElementById('search-results')!;
const searchCountEl = document.getElementById('search-count')!;

const commitsCountEl = document.getElementById('commits-count')!;
const commitsListEl = document.getElementById('commits-list')!;
const commitDetailPane = document.getElementById('commit-detail-pane')!;
const commitDetailSha = document.getElementById('commit-detail-sha')!;
const commitDetailStats = document.getElementById('commit-detail-stats')!;
const commitDetailMsg = document.getElementById('commit-detail-msg')!;
const commitFilesList = document.getElementById('commit-files-list')!;
const btnBrowseCommitTree = document.getElementById('btn-browse-commit-tree')!;

const repoModal = document.getElementById('repo-modal')!;
const repoSearchInput = document.getElementById('repo-search-input') as HTMLInputElement;
const repoListEl = document.getElementById('repo-list')!;

const quickOpenModal = document.getElementById('quick-open-modal')!;
const quickOpenInput = document.getElementById('quick-open-input') as HTMLInputElement;
const quickOpenList = document.getElementById('quick-open-list')!;

const pinModal = document.getElementById('pin-modal')!;
const pinForm = document.getElementById('pin-form') as HTMLFormElement;
const pinInput = document.getElementById('pin-input') as HTMLInputElement;

const toastEl = document.getElementById('toast')!;

const btnToggleSidebar = document.getElementById('btn-toggle-sidebar')!;
const btnQuickOpen = document.getElementById('btn-quick-open')!;
const btnLock = document.getElementById('btn-lock')!;
const btnRefresh = document.getElementById('btn-refresh')!;
const btnTheme = document.getElementById('btn-theme')!;
const btnExpandAll = document.getElementById('btn-expand-all')!;
const btnCollapseAll = document.getElementById('btn-collapse-all')!;
const btnDiffMode = document.getElementById('btn-diff-mode')!;
const btnCloseDiff = document.getElementById('btn-close-diff')!;
const btnCopyCode = document.getElementById('btn-copy-code')!;
const btnCopyPath = document.getElementById('btn-copy-path')!;
const btnWordWrap = document.getElementById('btn-word-wrap')!;
const btnMinimap = document.getElementById('btn-minimap')!;
const btnDownload = document.getElementById('btn-download')!;

// App State
let config: ViewerConfig | null = null;
let repos: RepoSummary[] = [];
let activeOwner = 'XenchinRyu7';
let activeRepo = 'nusamart';
let activeBranch = 'main';
let activeRef = 'main';
let activeMeta: TreeMeta | null = null;
let treeNodes: TreeNode[] = [];
let flatFiles: FileEntry[] = [];
const fileByPath = new Map<string, FileEntry>();
const contentCache = new Map<string, string>();
const modelCache = new Map<string, monaco.editor.ITextModel>();
const expandedDirs = new Set<string>();
let openTabs: string[] = [];
let activePath: string | null = null;

// Commits & Diff State
let commitsCache: CommitSummary[] = [];
let commitsPage = 1;
let commitsHasMore = false;
let commitsLoadedForKey = '';
let selectedCommitDetail: CommitDetail | null = null;
let activeDiffFile: string | null = null;
let diffSideBySide = true;
let diffOriginalModel: monaco.editor.ITextModel | null = null;
let diffModifiedModel: monaco.editor.ITextModel | null = null;

let repoSelectedIndex = 0;
let filteredRepos: RepoSummary[] = [];
let quickOpenSelectedIndex = 0;
let quickOpenFiltered: FileEntry[] = [];
let wordWrapEnabled = false;
let minimapEnabled = true;
let toastTimer: number | undefined;

// Monaco Editor Instance
const editor = monaco.editor.create(monacoContainer, {
  value: '',
  language: 'plaintext',
  theme: 'mirror-dark',
  readOnly: true,
  domReadOnly: true,
  automaticLayout: true,
  fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  fontSize: 13.5,
  lineHeight: 21,
  minimap: { enabled: true },
  scrollBeyondLastLine: false,
  smoothScrolling: true,
  renderWhitespace: 'selection',
  bracketPairColorization: { enabled: true },
  guides: { indentation: true, bracketPairs: true },
  padding: { top: 12, bottom: 24 },
  wordWrap: 'off',
});

const diffEditor = monaco.editor.createDiffEditor(monacoDiffContainer, {
  theme: 'mirror-dark',
  readOnly: true,
  originalEditable: false,
  automaticLayout: true,
  renderSideBySide: true,
  ignoreTrimWhitespace: false,
  fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  fontSize: 13.5,
  lineHeight: 21,
  scrollBeyondLastLine: false,
  minimap: { enabled: true },
  padding: { top: 12, bottom: 24 },
});

editor.onDidChangeCursorPosition((e) => {
  statusCursorEl.textContent = `Ln ${e.position.lineNumber}, Col ${e.position.column}`;
});

// Utilities
function showToast(msg: string) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.add('hidden'), 2400);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getLangBadgeLabel(file: { name: string; language?: string; binary?: boolean }): string {
  if (file.binary) return 'BIN';
  const lower = file.name.toLowerCase();
  if (lower === 'dockerfile' || lower.startsWith('dockerfile.')) return 'DKR';
  if (lower === 'makefile') return 'MK';
  if (lower.endsWith('.tsx')) return 'TSX';
  if (lower.endsWith('.ts')) return 'TS';
  if (lower.endsWith('.jsx')) return 'JSX';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'JS';
  if (lower.endsWith('.go')) return 'GO';
  if (lower.endsWith('.rs')) return 'RS';
  if (lower.endsWith('.kt') || lower.endsWith('.kts')) return 'KT';
  if (lower.endsWith('.py')) return 'PY';
  if (lower.endsWith('.mod')) return 'MOD';
  if (lower.endsWith('.sql')) return 'SQL';
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'YML';
  if (lower.endsWith('.json')) return 'JSN';
  if (lower.endsWith('.md')) return 'MD';
  if (lower.endsWith('.css')) return 'CSS';
  if (lower.endsWith('.html')) return 'HTM';
  if (lower.endsWith('.sh')) return 'SH';
  return (file.language || 'TXT').slice(0, 3).toUpperCase();
}

function getStoredPin(): string {
  return sessionStorage.getItem('code-mirror-pin') || '';
}

async function apiFetch(url: string): Promise<Response> {
  const headers: Record<string, string> = {};
  const pin = getStoredPin();
  if (pin) headers['X-Access-Pin'] = pin;
  return fetch(url, { headers });
}

// Theme
function setTheme(theme: 'dark' | 'light') {
  document.documentElement.setAttribute('data-theme', theme);
  monaco.editor.setTheme(theme === 'dark' ? 'mirror-dark' : 'mirror-light');
  localStorage.setItem('code-mirror-theme', theme);
}

const savedTheme = localStorage.getItem('code-mirror-theme');
if (savedTheme === 'light' || savedTheme === 'dark') setTheme(savedTheme);

btnTheme.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  setTheme(current === 'dark' ? 'light' : 'dark');
});

// URL Hash Deep-Linking (#repo=owner/name&ref=main&file=path&line=42)
function updateUrlHash(filePath: string | null, line?: number) {
  const params = new URLSearchParams();
  params.set('repo', `${activeOwner}/${activeRepo}`);
  params.set('ref', activeRef);
  if (filePath) params.set('file', filePath);
  if (line && line > 1) params.set('line', String(line));
  history.replaceState(null, '', `#${params.toString()}`);
}

function parseUrlHash(): { owner?: string; repo?: string; ref?: string; file?: string; line?: number } {
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw) return {};
  const params = new URLSearchParams(raw);
  const repoParam = params.get('repo') || '';
  const [owner, repo] = repoParam.includes('/') ? repoParam.split('/', 2) : [undefined, undefined];
  const ref = params.get('ref') || undefined;
  const file = params.get('file') || undefined;
  const lineNum = params.get('line') ? Number.parseInt(params.get('line')!, 10) : undefined;
  return { owner, repo, ref, file, line: Number.isFinite(lineNum) ? lineNum : undefined };
}

// Repository & Branch Loading
async function loadRepos(nocache = false) {
  const q = nocache ? '?nocache=1' : '';
  const res = await apiFetch(`/api/repos${q}`);
  if (!res.ok) return;
  const data = (await res.json()) as { repos: RepoSummary[] };
  repos = data.repos || [];
}

function disposeDiffModels() {
  diffEditor.setModel(null);
  diffOriginalModel?.dispose();
  diffModifiedModel?.dispose();
  diffOriginalModel = null;
  diffModifiedModel = null;
}

function exitDiffMode(showFallbackWelcome = false) {
  activeDiffFile = null;
  disposeDiffModels();
  monacoDiffContainer.classList.add('hidden');
  monacoContainer.classList.remove('hidden');
  btnDiffMode.classList.add('hidden');
  btnCloseDiff.classList.add('hidden');
  if (showFallbackWelcome && !activePath) {
    welcomeScreen.classList.remove('hidden');
  }
  renderCommitFiles();
}

function resetWorkspaceModels() {
  exitDiffMode();
  for (const model of modelCache.values()) {
    model.dispose();
  }
  modelCache.clear();
  contentCache.clear();
  openTabs = [];
  activePath = null;
  expandedDirs.clear();
  tabBarEl.innerHTML = '';
  breadcrumbsEl.innerHTML = '';
  searchResultsEl.innerHTML =
    '<div class="empty-hint">Type a keyword and press Enter to search code via GitHub API proxy.</div>';
  searchCountEl.textContent = '';
}

function resetCommitsPanel() {
  commitsCache = [];
  commitsPage = 1;
  commitsHasMore = false;
  commitsLoadedForKey = '';
  selectedCommitDetail = null;
  activeDiffFile = null;
  commitsCountEl.textContent = '';
  commitsListEl.innerHTML = '<div class="empty-hint">Loading commits...</div>';
  commitDetailPane.classList.add('hidden');
}

async function loadRepository(
  owner: string,
  repo: string,
  preferredRef?: string,
  preferredFile?: string,
  preferredLine?: number,
  nocache = false
) {
  activeOwner = owner;
  activeRepo = repo;
  activeRepoLabel.textContent = `${owner}/${repo}`;
  document.title = `${owner}/${repo} — Code Mirror`;
  fileTreeEl.innerHTML = '<div class="empty-hint">Loading repository tree...</div>';
  welcomeScreen.classList.remove('hidden');
  welcomeRepoEl.textContent = `${owner}/${repo}`;
  welcomeCommitEl.textContent = 'Fetching branches & file tree via Cloudflare Edge...';

  resetWorkspaceModels();
  resetCommitsPanel();

  try {
    const branchUrl = `/api/branches?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}${
      nocache ? '&nocache=1' : ''
    }`;
    const branchRes = await apiFetch(branchUrl);
    if (!branchRes.ok) {
      const errBody = (await branchRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Failed to load branches (HTTP ${branchRes.status})`);
    }
    const branchData = (await branchRes.json()) as {
      defaultBranch: string;
      branches: BranchSummary[];
    };

    const branches = branchData.branches || [];
    const matchedBranch = preferredRef && branches.some((b) => b.name === preferredRef);
    activeBranch = matchedBranch ? preferredRef! : branchData.defaultBranch || branches[0]?.name || 'main';
    activeRef = preferredRef || activeBranch;

    branchSelect.innerHTML = '';
    for (const b of branches) {
      const opt = document.createElement('option');
      opt.value = b.name;
      opt.textContent = b.name;
      if (b.name === activeBranch) opt.selected = true;
      branchSelect.appendChild(opt);
    }

    await loadTree(activeRef, preferredFile, preferredLine, nocache);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load repository';
    fileTreeEl.innerHTML = `<div class="empty-hint">${escapeHtml(msg)}</div>`;
    welcomeCommitEl.textContent = msg;
    showToast(msg);
  }
}

async function loadTree(ref: string, preferredFile?: string, preferredLine?: number, nocache = false) {
  activeRef = ref;
  const isPinnedCommit = activeRef !== activeBranch;
  btnResetRef.classList.toggle('hidden', !isPinnedCommit);

  resetWorkspaceModels();
  fileTreeEl.innerHTML = '<div class="empty-hint">Loading file tree...</div>';

  const treeUrl = `/api/tree?owner=${encodeURIComponent(activeOwner)}&repo=${encodeURIComponent(
    activeRepo
  )}&ref=${encodeURIComponent(ref)}${nocache ? '&nocache=1' : ''}`;

  const res = await apiFetch(treeUrl);
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Failed to load tree (HTTP ${res.status})`);
  }

  const data = (await res.json()) as TreeResponse;
  activeMeta = data.meta;
  treeNodes = data.tree;
  flatFiles = data.files;

  fileByPath.clear();
  for (const f of flatFiles) {
    fileByPath.set(f.path, f);
  }

  commitBadgeEl.textContent = activeMeta.commitSha;
  commitBadgeEl.title = `${activeMeta.commitFullSha}\n${activeMeta.commitMessage}\nby ${activeMeta.commitAuthor}\n(Click to view commits & diffs)`;
  statusBranchEl.textContent = `${activeOwner}/${activeRepo} (${isPinnedCommit ? activeMeta.commitSha : activeBranch} @ ${activeMeta.commitSha})`;
  statusCommitMsgEl.textContent = activeMeta.commitMessage;

  welcomeRepoEl.textContent = `${activeOwner}/${activeRepo}`;
  welcomeCommitEl.textContent = `${isPinnedCommit ? activeMeta.commitSha : activeBranch} @ ${activeMeta.commitSha} — ${activeMeta.commitMessage || 'Live from GitHub'}`;
  statFilesEl.textContent = activeMeta.totalFiles.toLocaleString();
  statSizeEl.textContent = formatBytes(activeMeta.totalBytes);

  renderTree();
  updateUrlHash(null);

  if (panelCommitsEl.classList.contains('active')) {
    void loadCommits(1, false, nocache);
  }

  if (preferredFile && fileByPath.has(preferredFile)) {
    await openFile(preferredFile, preferredLine);
  } else {
    const readme = flatFiles.find((f) => f.path.toLowerCase() === 'readme.md');
    if (readme) {
      await openFile(readme.path);
    } else {
      welcomeScreen.classList.remove('hidden');
    }
  }
}

// File Fetching & Monaco
async function fetchRawFileAtRef(filePath: string, ref: string, nocache = false): Promise<string> {
  const key = `${activeOwner}/${activeRepo}@${ref}:${filePath}`;
  if (!nocache && contentCache.has(key)) {
    return contentCache.get(key)!;
  }

  const url = `/api/file?owner=${encodeURIComponent(activeOwner)}&repo=${encodeURIComponent(
    activeRepo
  )}&ref=${encodeURIComponent(ref)}&path=${encodeURIComponent(filePath)}${
    nocache ? '&nocache=1' : ''
  }`;

  const res = await apiFetch(url);
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Failed to load ${filePath} (HTTP ${res.status})`);
  }

  const text = await res.text();
  contentCache.set(key, text);
  return text;
}

async function fetchFileContent(file: FileEntry, nocache = false): Promise<string> {
  return fetchRawFileAtRef(file.path, activeRef, nocache);
}

async function openFile(filePath: string, targetLine?: number) {
  const file = fileByPath.get(filePath);
  if (!file) return;
  if (file.binary) {
    showToast(`Binary file cannot be previewed: ${file.name}`);
    return;
  }

  exitDiffMode();

  const parts = filePath.split('/');
  let acc = '';
  for (let i = 0; i < parts.length - 1; i++) {
    acc = acc ? `${acc}/${parts[i]}` : parts[i];
    expandedDirs.add(acc);
  }

  if (!openTabs.includes(filePath)) {
    openTabs.push(filePath);
  }
  activePath = filePath;

  welcomeScreen.classList.add('hidden');
  renderTabs();
  renderBreadcrumbs(file);
  renderTree();
  statusSizeEl.textContent = formatBytes(file.size);
  statusLangEl.textContent = file.language.toUpperCase();
  statusLinesEl.textContent = 'Loading...';
  updateUrlHash(filePath, targetLine);

  try {
    let model = modelCache.get(file.path);
    if (!model) {
      const content = await fetchFileContent(file);
      const uri = monaco.Uri.parse(
        `inmemory://${encodeURIComponent(activeOwner)}/${encodeURIComponent(activeRepo)}/${encodeURIComponent(activeRef)}/${encodeURI(file.path)}`
      );
      model = monaco.editor.createModel(content, file.language, uri);
      modelCache.set(file.path, model);
    }

    if (activePath !== filePath) return;
    editor.setModel(model);
    editor.layout();
    statusLinesEl.textContent = `${model.getLineCount().toLocaleString()} lines`;

    if (targetLine && targetLine > 0) {
      editor.revealLineInCenter(targetLine);
      editor.setPosition({ lineNumber: targetLine, column: 1 });
      editor.focus();
    } else {
      editor.setScrollTop(0);
      editor.setPosition({ lineNumber: 1, column: 1 });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load file';
    showToast(msg);
    if (activePath === filePath) {
      statusLinesEl.textContent = '';
      editor.setModel(monaco.editor.createModel(`// ${msg}\n`, 'plaintext'));
    }
  }
}

function closeTab(filePath: string) {
  const idx = openTabs.indexOf(filePath);
  if (idx === -1) return;
  openTabs.splice(idx, 1);

  if (activePath === filePath) {
    const nextPath = openTabs[idx] || openTabs[idx - 1] || null;
    if (nextPath) {
      void openFile(nextPath);
    } else {
      activePath = null;
      welcomeScreen.classList.remove('hidden');
      renderTabs();
      breadcrumbsEl.innerHTML = '';
      statusLinesEl.textContent = '';
      statusSizeEl.textContent = '';
      statusLangEl.textContent = 'Plain Text';
      updateUrlHash(null);
      renderTree();
    }
  } else {
    renderTabs();
  }
}

function renderTabs() {
  tabBarEl.innerHTML = '';
  for (const path of openTabs) {
    const file = fileByPath.get(path);
    if (!file) continue;

    const tab = document.createElement('div');
    tab.className = `tab-item${path === activePath ? ' active' : ''}`;
    tab.role = 'tab';
    tab.title = file.path;

    const badge = document.createElement('span');
    badge.className = `lang-badge lang-${file.language}`;
    badge.textContent = getLangBadgeLabel(file);

    const nameSpan = document.createElement('span');
    nameSpan.textContent = file.name;

    const closeBtn = document.createElement('button');
    closeBtn.className = 'tab-close';
    closeBtn.type = 'button';
    closeBtn.title = 'Close Tab';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTab(path);
    });

    tab.append(badge, nameSpan, closeBtn);
    tab.addEventListener('click', () => void openFile(path));
    tab.addEventListener('auxclick', (e) => {
      if (e.button === 1) closeTab(path);
    });

    tabBarEl.appendChild(tab);
  }
}

function renderBreadcrumbs(file: FileEntry) {
  const parts = file.path.split('/');
  breadcrumbsEl.innerHTML = parts
    .map((part, idx) => {
      const isLast = idx === parts.length - 1;
      const sep = idx > 0 ? '<span class="crumb-sep">/</span>' : '';
      return `${sep}<span class="${isLast ? 'crumb-current' : ''}">${escapeHtml(part)}</span>`;
    })
    .join('');
}

// File Tree Rendering
function filterTree(nodes: TreeNode[], query: string): TreeNode[] {
  if (!query) return nodes;
  const q = query.toLowerCase();
  const result: TreeNode[] = [];
  for (const node of nodes) {
    if (node.type === 'file') {
      if (node.path.toLowerCase().includes(q)) result.push(node);
    } else if (node.children) {
      const children = filterTree(node.children, q);
      if (children.length > 0) result.push({ ...node, children });
    }
  }
  return result;
}

function renderTree() {
  const query = treeFilterInput.value.trim();
  const nodes = filterTree(treeNodes, query);
  const frag = document.createDocumentFragment();

  function appendNodes(list: TreeNode[], depth: number) {
    for (const node of list) {
      const row = document.createElement('div');
      row.className = `tree-row ${node.type === 'dir' ? 'is-dir' : 'is-file'}${
        node.binary ? ' is-binary' : ''
      }${node.path === activePath ? ' active' : ''}`;
      row.style.paddingLeft = `${10 + depth * 14}px`;
      row.title = node.path;

      if (node.type === 'dir') {
        const isOpen = query.length > 0 || expandedDirs.has(node.path);

        const chevron = document.createElement('span');
        chevron.className = `tree-chevron${isOpen ? ' open' : ''}`;
        chevron.innerHTML =
          '<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06Z"/></svg>';

        const folderIcon = document.createElement('span');
        folderIcon.className = 'tree-folder-icon';
        folderIcon.innerHTML =
          '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.216.784 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75Z"/></svg>';

        const label = document.createElement('span');
        label.className = 'tree-label';
        label.textContent = node.name;

        row.append(chevron, folderIcon, label);
        row.addEventListener('click', () => {
          if (expandedDirs.has(node.path)) expandedDirs.delete(node.path);
          else expandedDirs.add(node.path);
          renderTree();
        });
        frag.appendChild(row);

        if (isOpen && node.children) appendNodes(node.children, depth + 1);
      } else {
        const spacer = document.createElement('span');
        spacer.style.width = '14px';
        spacer.style.flexShrink = '0';

        const badge = document.createElement('span');
        badge.className = `lang-badge lang-${node.language || 'plaintext'}`;
        badge.textContent = getLangBadgeLabel(node);

        const label = document.createElement('span');
        label.className = 'tree-label';
        label.textContent = node.name;

        row.append(spacer, badge, label);
        row.addEventListener('click', () => void openFile(node.path));
        frag.appendChild(row);
      }
    }
  }

  appendNodes(nodes, 0);
  fileTreeEl.innerHTML = '';
  if (nodes.length === 0) {
    fileTreeEl.innerHTML = '<div class="empty-hint">No matching files.</div>';
  } else {
    fileTreeEl.appendChild(frag);
  }
}

function collectAllDirPaths(nodes: TreeNode[], acc: string[] = []): string[] {
  for (const node of nodes) {
    if (node.type === 'dir') {
      acc.push(node.path);
      if (node.children) collectAllDirPaths(node.children, acc);
    }
  }
  return acc;
}

btnExpandAll.addEventListener('click', () => {
  for (const dir of collectAllDirPaths(treeNodes)) expandedDirs.add(dir);
  renderTree();
});

btnCollapseAll.addEventListener('click', () => {
  expandedDirs.clear();
  renderTree();
});

treeFilterInput.addEventListener('input', () => renderTree());

// Global GitHub Code Search
async function runCodeSearch() {
  const q = globalSearchInput.value.trim();
  if (q.length < 2) {
    searchCountEl.textContent = '';
    searchResultsEl.innerHTML = '<div class="empty-hint">Type at least 2 characters and press Enter.</div>';
    return;
  }

  searchResultsEl.innerHTML = '<div class="empty-hint">Searching via Cloudflare Edge...</div>';
  try {
    const url = `/api/search?owner=${encodeURIComponent(activeOwner)}&repo=${encodeURIComponent(
      activeRepo
    )}&q=${encodeURIComponent(q)}`;
    const res = await apiFetch(url);
    const data = (await res.json()) as { totalCount?: number; items?: SearchResultItem[]; error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Search failed (HTTP ${res.status})`);
    }

    const items = data.items || [];
    searchCountEl.textContent = `${data.totalCount || items.length} files`;
    if (items.length === 0) {
      searchResultsEl.innerHTML = '<div class="empty-hint">No matches found.</div>';
      return;
    }

    const frag = document.createDocumentFragment();
    for (const item of items) {
      const group = document.createElement('div');
      group.className = 'search-file-group';

      const header = document.createElement('div');
      header.className = 'search-file-header';
      header.textContent = item.path;
      header.title = item.path;
      header.addEventListener('click', () => void openFile(item.path));
      group.appendChild(header);

      for (const f of item.fragments.slice(0, 3)) {
        const snippet = document.createElement('div');
        snippet.className = 'search-fragment';
        snippet.textContent = f.fragment.trim();
        snippet.addEventListener('click', () => void openFile(item.path));
        group.appendChild(snippet);
      }

      frag.appendChild(group);
    }

    searchResultsEl.innerHTML = '';
    searchResultsEl.appendChild(frag);
  } catch (err) {
    searchCountEl.textContent = '';
    searchResultsEl.innerHTML = `<div class="empty-hint">${escapeHtml(
      err instanceof Error ? err.message : 'Search failed'
    )}</div>`;
  }
}

globalSearchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    void runCodeSearch();
  }
});

// Commits History & Git Diff
function formatShortDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function getDiffStatusMeta(status: string): { letter: string; cls: string; label: string } {
  switch (status) {
    case 'added':
      return { letter: 'A', cls: 'diff-status-added', label: 'ADDED' };
    case 'removed':
      return { letter: 'D', cls: 'diff-status-removed', label: 'REMOVED' };
    case 'renamed':
      return { letter: 'R', cls: 'diff-status-renamed', label: 'RENAMED' };
    default:
      return { letter: 'M', cls: 'diff-status-modified', label: 'MODIFIED' };
  }
}

async function loadCommits(page = 1, append = false, nocache = false) {
  const key = `${activeOwner}/${activeRepo}@${activeBranch}`;
  if (!append && !nocache && commitsLoadedForKey === key && commitsCache.length > 0) {
    renderCommitsList();
    return;
  }

  if (!append) {
    commitsListEl.innerHTML = '<div class="empty-hint">Loading commits...</div>';
  }

  try {
    const url = `/api/commits?owner=${encodeURIComponent(activeOwner)}&repo=${encodeURIComponent(
      activeRepo
    )}&ref=${encodeURIComponent(activeBranch)}&page=${page}${nocache ? '&nocache=1' : ''}`;
    const res = await apiFetch(url);
    const data = (await res.json()) as {
      commits?: CommitSummary[];
      hasMore?: boolean;
      error?: string;
    };
    if (!res.ok) throw new Error(data.error || `Failed to load commits (HTTP ${res.status})`);

    const incoming = data.commits || [];
    commitsCache = append ? [...commitsCache, ...incoming] : incoming;
    commitsPage = page;
    commitsHasMore = Boolean(data.hasMore);
    commitsLoadedForKey = key;
    commitsCountEl.textContent = `${commitsCache.length}${commitsHasMore ? '+' : ''}`;
    renderCommitsList();
  } catch (err) {
    commitsListEl.innerHTML = `<div class="empty-hint">${escapeHtml(
      err instanceof Error ? err.message : 'Failed to load commits'
    )}</div>`;
  }
}

function renderCommitsList() {
  if (commitsCache.length === 0) {
    commitsListEl.innerHTML = '<div class="empty-hint">No commits found.</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  for (const c of commitsCache) {
    const row = document.createElement('div');
    row.className = `commit-row${selectedCommitDetail?.sha === c.sha ? ' active' : ''}`;
    row.title = c.fullMessage;

    const top = document.createElement('div');
    top.className = 'commit-row-top';

    const shaEl = document.createElement('span');
    shaEl.className = 'commit-sha';
    shaEl.textContent = c.shortSha;

    const dateEl = document.createElement('span');
    dateEl.className = 'commit-date';
    dateEl.textContent = formatShortDate(c.date);

    top.append(shaEl, dateEl);

    const msgEl = document.createElement('div');
    msgEl.className = 'commit-msg';
    msgEl.textContent = c.message;

    const authorEl = document.createElement('div');
    authorEl.className = 'commit-author';
    authorEl.textContent = c.author;

    row.append(top, msgEl, authorEl);
    row.addEventListener('click', () => void selectCommit(c.sha));
    frag.appendChild(row);
  }

  if (commitsHasMore) {
    const moreBtn = document.createElement('button');
    moreBtn.className = 'load-more-btn';
    moreBtn.type = 'button';
    moreBtn.textContent = 'Load more commits...';
    moreBtn.addEventListener('click', () => void loadCommits(commitsPage + 1, true));
    frag.appendChild(moreBtn);
  }

  commitsListEl.innerHTML = '';
  commitsListEl.appendChild(frag);
}

async function selectCommit(sha: string) {
  commitDetailPane.classList.remove('hidden');
  commitDetailSha.textContent = sha.slice(0, 7);
  commitDetailStats.innerHTML = '';
  commitDetailMsg.textContent = 'Loading changed files...';
  commitFilesList.innerHTML = '<div class="empty-hint">Fetching diff list...</div>';

  try {
    const url = `/api/commit?owner=${encodeURIComponent(activeOwner)}&repo=${encodeURIComponent(
      activeRepo
    )}&sha=${encodeURIComponent(sha)}`;
    const res = await apiFetch(url);
    const data = (await res.json()) as { commit?: CommitDetail; error?: string };
    if (!res.ok || !data.commit) {
      throw new Error(data.error || `Failed to load commit (HTTP ${res.status})`);
    }

    selectedCommitDetail = data.commit;
    renderCommitsList();

    commitDetailSha.textContent = selectedCommitDetail.shortSha;
    commitDetailStats.innerHTML = `<span class="stat-add">+${selectedCommitDetail.stats.additions}</span><span class="stat-del">-${selectedCommitDetail.stats.deletions}</span><span>(${selectedCommitDetail.files.length})</span>`;
    commitDetailMsg.textContent = selectedCommitDetail.message;
    commitDetailMsg.title = selectedCommitDetail.fullMessage;

    renderCommitFiles();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load commit details';
    commitFilesList.innerHTML = `<div class="empty-hint">${escapeHtml(msg)}</div>`;
    showToast(msg);
  }
}

function renderCommitFiles() {
  if (!selectedCommitDetail) return;
  const files = selectedCommitDetail.files;
  if (files.length === 0) {
    commitFilesList.innerHTML = '<div class="empty-hint">No file changes in this commit.</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  for (const f of files) {
    const row = document.createElement('div');
    row.className = `commit-file-row${activeDiffFile === f.filename ? ' active' : ''}`;
    row.title = f.previousFilename ? `${f.previousFilename} → ${f.filename}` : f.filename;

    const statusMeta = getDiffStatusMeta(f.status);
    const badge = document.createElement('span');
    badge.className = `diff-status ${statusMeta.cls}`;
    badge.textContent = statusMeta.letter;

    const nameEl = document.createElement('span');
    nameEl.className = 'commit-file-name';
    nameEl.textContent = f.filename;

    const stats = document.createElement('span');
    stats.className = 'commit-stats';
    stats.innerHTML = `<span class="stat-add">+${f.additions}</span><span class="stat-del">-${f.deletions}</span>`;

    row.append(badge, nameEl, stats);
    row.addEventListener('click', () => {
      if (selectedCommitDetail) {
        void openCommitFileDiff(selectedCommitDetail, f);
      }
    });
    frag.appendChild(row);
  }

  commitFilesList.innerHTML = '';
  commitFilesList.appendChild(frag);
}

async function openCommitFileDiff(commit: CommitDetail, file: CommitChangedFile) {
  if (file.binary) {
    showToast(`Binary file cannot be diffed: ${file.filename}`);
    return;
  }

  activeDiffFile = file.filename;
  renderCommitFiles();

  welcomeScreen.classList.add('hidden');
  monacoContainer.classList.add('hidden');
  monacoDiffContainer.classList.remove('hidden');
  btnDiffMode.classList.remove('hidden');
  btnCloseDiff.classList.remove('hidden');
  btnDiffMode.textContent = diffSideBySide ? 'Inline' : 'Split';

  const statusMeta = getDiffStatusMeta(file.status);
  const baseLabel = commit.parentShortSha || 'empty';
  breadcrumbsEl.innerHTML =
    `<span class="mono">${escapeHtml(baseLabel)} → ${escapeHtml(commit.shortSha)}</span>` +
    `<span class="crumb-sep">·</span>` +
    `<span class="crumb-current">${escapeHtml(file.filename)}</span>` +
    `<span class="crumb-sep">·</span>` +
    `<span class="stat-add">+${file.additions}</span> <span class="stat-del">-${file.deletions}</span>`;

  statusLangEl.textContent = `${file.language.toUpperCase()} · ${statusMeta.label}`;
  statusLinesEl.textContent = 'Loading diff...';
  statusSizeEl.textContent = `${file.changes} changes`;

  try {
    const beforePath = file.previousFilename || file.filename;
    const [beforeContent, afterContent] = await Promise.all([
      file.status === 'added' || !commit.parentSha
        ? Promise.resolve('')
        : fetchRawFileAtRef(beforePath, commit.parentSha).catch(() => ''),
      file.status === 'removed'
        ? Promise.resolve('')
        : fetchRawFileAtRef(file.filename, commit.sha).catch(() => ''),
    ]);

    if (activeDiffFile !== file.filename) return;

    disposeDiffModels();
    const stamp = Date.now();
    diffOriginalModel = monaco.editor.createModel(
      beforeContent,
      file.language,
      monaco.Uri.parse(`inmemory://diff-before/${stamp}/${encodeURI(beforePath)}`)
    );
    diffModifiedModel = monaco.editor.createModel(
      afterContent,
      file.language,
      monaco.Uri.parse(`inmemory://diff-after/${stamp}/${encodeURI(file.filename)}`)
    );

    diffEditor.setModel({
      original: diffOriginalModel,
      modified: diffModifiedModel,
    });
    diffEditor.updateOptions({ renderSideBySide: diffSideBySide });
    diffEditor.layout();
    statusLinesEl.textContent = `+${file.additions} / -${file.deletions}`;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load diff';
    showToast(msg);
    statusLinesEl.textContent = 'Diff error';
  }
}

// Sidebar Switching & Resizer
function switchSidebarPanel(panel: 'explorer' | 'search' | 'commits') {
  sidebarEl.classList.remove('collapsed');
  navExplorerBtn.classList.toggle('active', panel === 'explorer');
  navSearchBtn.classList.toggle('active', panel === 'search');
  navCommitsBtn.classList.toggle('active', panel === 'commits');
  panelExplorerEl.classList.toggle('active', panel === 'explorer');
  panelSearchEl.classList.toggle('active', panel === 'search');
  panelCommitsEl.classList.toggle('active', panel === 'commits');
  if (panel === 'search') {
    globalSearchInput.focus();
    globalSearchInput.select();
  } else if (panel === 'commits') {
    void loadCommits(1, false);
  }
}

navExplorerBtn.addEventListener('click', () => switchSidebarPanel('explorer'));
navSearchBtn.addEventListener('click', () => switchSidebarPanel('search'));
navCommitsBtn.addEventListener('click', () => switchSidebarPanel('commits'));
commitBadgeEl.addEventListener('click', () => switchSidebarPanel('commits'));
btnToggleSidebar.addEventListener('click', () => sidebarEl.classList.toggle('collapsed'));

btnResetRef.addEventListener('click', () => {
  void loadTree(activeBranch);
});

btnBrowseCommitTree.addEventListener('click', () => {
  if (!selectedCommitDetail) return;
  const sha = selectedCommitDetail.sha;
  showToast(`Browsing repository at commit ${selectedCommitDetail.shortSha}`);
  switchSidebarPanel('explorer');
  void loadTree(sha);
});

btnDiffMode.addEventListener('click', () => {
  diffSideBySide = !diffSideBySide;
  diffEditor.updateOptions({ renderSideBySide: diffSideBySide });
  btnDiffMode.textContent = diffSideBySide ? 'Inline' : 'Split';
});

btnCloseDiff.addEventListener('click', () => {
  exitDiffMode(true);
  if (activePath) {
    const f = fileByPath.get(activePath);
    if (f) {
      renderBreadcrumbs(f);
      statusLangEl.textContent = f.language.toUpperCase();
      statusSizeEl.textContent = formatBytes(f.size);
    }
  } else {
    breadcrumbsEl.innerHTML = '';
  }
});

let isResizing = false;
resizerEl.addEventListener('mousedown', () => {
  isResizing = true;
  resizerEl.classList.add('dragging');
  document.body.style.cursor = 'col-resize';
});
window.addEventListener('mousemove', (e) => {
  if (!isResizing) return;
  const width = Math.min(520, Math.max(180, e.clientX - 44));
  document.documentElement.style.setProperty('--sidebar-width', `${width}px`);
});
window.addEventListener('mouseup', () => {
  if (!isResizing) return;
  isResizing = false;
  resizerEl.classList.remove('dragging');
  document.body.style.cursor = '';
});

// Branch & Refresh Controls
branchSelect.addEventListener('change', () => {
  if (branchSelect.value) {
    activeBranch = branchSelect.value;
    resetCommitsPanel();
    void loadTree(activeBranch);
  }
});

btnRefresh.addEventListener('click', async () => {
  showToast('Refreshing latest code from GitHub...');
  await loadRepos(true);
  await loadRepository(activeOwner, activeRepo, activeRef, activePath || undefined, undefined, true);
  showToast('Synced latest commit from GitHub');
});

// Toolbar Actions
btnCopyCode.addEventListener('click', async () => {
  if (!activePath) return;
  await navigator.clipboard.writeText(editor.getValue());
  showToast('Copied file contents');
});

btnCopyPath.addEventListener('click', async () => {
  if (!activePath) return;
  await navigator.clipboard.writeText(activePath);
  showToast(`Copied: ${activePath}`);
});

btnWordWrap.addEventListener('click', () => {
  wordWrapEnabled = !wordWrapEnabled;
  btnWordWrap.classList.toggle('active', wordWrapEnabled);
  editor.updateOptions({ wordWrap: wordWrapEnabled ? 'on' : 'off' });
});

btnMinimap.addEventListener('click', () => {
  minimapEnabled = !minimapEnabled;
  btnMinimap.classList.toggle('active', minimapEnabled);
  editor.updateOptions({ minimap: { enabled: minimapEnabled } });
});

btnDownload.addEventListener('click', () => {
  if (!activePath) return;
  const file = fileByPath.get(activePath);
  if (!file) return;
  const blob = new Blob([editor.getValue()], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  URL.revokeObjectURL(url);
});

// Repo Switcher Modal (Ctrl+K)
function openRepoModal() {
  repoModal.classList.remove('hidden');
  repoSearchInput.value = '';
  repoSelectedIndex = 0;
  renderRepoList('');
  repoSearchInput.focus();
}

function closeRepoModal() {
  repoModal.classList.add('hidden');
}

function renderRepoList(query: string) {
  const q = query.trim().toLowerCase();
  filteredRepos = repos.filter(
    (r) =>
      !q ||
      r.fullName.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q) ||
      r.language.toLowerCase().includes(q)
  );

  if (repoSelectedIndex >= filteredRepos.length) repoSelectedIndex = 0;
  repoListEl.innerHTML = '';

  if (filteredRepos.length === 0) {
    if (q.includes('/')) {
      repoListEl.innerHTML = `<li class="empty-hint">Press Enter to open <strong>${escapeHtml(q)}</strong> directly.</li>`;
    } else {
      repoListEl.innerHTML = '<li class="empty-hint">No matching repositories.</li>';
    }
    return;
  }

  filteredRepos.forEach((r, idx) => {
    const li = document.createElement('li');
    li.className = `modal-item${idx === repoSelectedIndex ? ' selected' : ''}`;
    li.role = 'option';

    const main = document.createElement('div');
    main.className = 'modal-item-main';

    const titleRow = document.createElement('div');
    titleRow.className = 'modal-item-title-row';

    const nameEl = document.createElement('span');
    nameEl.className = 'modal-item-name';
    nameEl.textContent = r.fullName;
    titleRow.appendChild(nameEl);

    if (r.isPrivate) {
      const priv = document.createElement('span');
      priv.className = 'badge-private';
      priv.textContent = 'Private';
      titleRow.appendChild(priv);
    }

    const descEl = document.createElement('span');
    descEl.className = 'modal-item-dir';
    descEl.textContent = r.description || `Default branch: ${r.defaultBranch}`;

    main.append(titleRow, descEl);
    li.appendChild(main);

    if (r.language) {
      const lang = document.createElement('span');
      lang.className = 'badge-lang';
      lang.textContent = r.language;
      li.appendChild(lang);
    }

    li.addEventListener('click', () => {
      closeRepoModal();
      void loadRepository(r.owner, r.name, r.defaultBranch);
    });

    repoListEl.appendChild(li);
  });
}

btnRepoSwitcher.addEventListener('click', openRepoModal);
repoModal.addEventListener('click', (e) => {
  if (e.target === repoModal) closeRepoModal();
});
repoSearchInput.addEventListener('input', () => {
  repoSelectedIndex = 0;
  renderRepoList(repoSearchInput.value);
});
repoSearchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeRepoModal();
  } else if (e.key === 'ArrowDown' && filteredRepos.length > 0) {
    e.preventDefault();
    repoSelectedIndex = (repoSelectedIndex + 1) % filteredRepos.length;
    renderRepoList(repoSearchInput.value);
  } else if (e.key === 'ArrowUp' && filteredRepos.length > 0) {
    e.preventDefault();
    repoSelectedIndex = (repoSelectedIndex - 1 + filteredRepos.length) % filteredRepos.length;
    renderRepoList(repoSearchInput.value);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const chosen = filteredRepos[repoSelectedIndex];
    if (chosen) {
      closeRepoModal();
      void loadRepository(chosen.owner, chosen.name, chosen.defaultBranch);
    } else if (repoSearchInput.value.includes('/')) {
      const [owner, repo] = repoSearchInput.value.trim().split('/', 2);
      if (owner && repo) {
        closeRepoModal();
        void loadRepository(owner, repo);
      }
    }
  }
});

// Quick Open File Modal (Ctrl+P)
function openQuickOpen() {
  quickOpenModal.classList.remove('hidden');
  quickOpenInput.value = '';
  quickOpenSelectedIndex = 0;
  renderQuickOpenList('');
  quickOpenInput.focus();
}

function closeQuickOpen() {
  quickOpenModal.classList.add('hidden');
}

function renderQuickOpenList(query: string) {
  const q = query.trim().toLowerCase();
  quickOpenFiltered = flatFiles
    .filter((f) => !f.binary && (!q || f.path.toLowerCase().includes(q)))
    .slice(0, 40);

  if (quickOpenSelectedIndex >= quickOpenFiltered.length) quickOpenSelectedIndex = 0;
  quickOpenList.innerHTML = '';

  if (quickOpenFiltered.length === 0) {
    quickOpenList.innerHTML = '<li class="empty-hint">No matching files.</li>';
    return;
  }

  quickOpenFiltered.forEach((file, idx) => {
    const li = document.createElement('li');
    li.className = `modal-item${idx === quickOpenSelectedIndex ? ' selected' : ''}`;
    li.role = 'option';

    const badge = document.createElement('span');
    badge.className = `lang-badge lang-${file.language}`;
    badge.textContent = getLangBadgeLabel(file);

    const name = document.createElement('span');
    name.className = 'modal-item-name';
    name.textContent = file.name;

    const dir = document.createElement('span');
    dir.className = 'modal-item-dir';
    const lastSlash = file.path.lastIndexOf('/');
    dir.textContent = lastSlash === -1 ? '' : file.path.slice(0, lastSlash);

    li.append(badge, name, dir);
    li.addEventListener('click', () => {
      closeQuickOpen();
      void openFile(file.path);
    });
    quickOpenList.appendChild(li);
  });
}

btnQuickOpen.addEventListener('click', openQuickOpen);
quickOpenModal.addEventListener('click', (e) => {
  if (e.target === quickOpenModal) closeQuickOpen();
});
quickOpenInput.addEventListener('input', () => {
  quickOpenSelectedIndex = 0;
  renderQuickOpenList(quickOpenInput.value);
});
quickOpenInput.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeQuickOpen();
  } else if (e.key === 'ArrowDown' && quickOpenFiltered.length > 0) {
    e.preventDefault();
    quickOpenSelectedIndex = (quickOpenSelectedIndex + 1) % quickOpenFiltered.length;
    renderQuickOpenList(quickOpenInput.value);
  } else if (e.key === 'ArrowUp' && quickOpenFiltered.length > 0) {
    e.preventDefault();
    quickOpenSelectedIndex =
      (quickOpenSelectedIndex - 1 + quickOpenFiltered.length) % quickOpenFiltered.length;
    renderQuickOpenList(quickOpenInput.value);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const chosen = quickOpenFiltered[quickOpenSelectedIndex];
    if (chosen) {
      closeQuickOpen();
      void openFile(chosen.path);
    }
  }
});

// Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openRepoModal();
  } else if (mod && e.key.toLowerCase() === 'p') {
    e.preventDefault();
    openQuickOpen();
  } else if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    switchSidebarPanel('search');
  } else if (mod && e.shiftKey && e.key.toLowerCase() === 'e') {
    e.preventDefault();
    switchSidebarPanel('explorer');
  } else if (mod && e.shiftKey && e.key.toLowerCase() === 'g') {
    e.preventDefault();
    switchSidebarPanel('commits');
  } else if (mod && e.key.toLowerCase() === 'b') {
    e.preventDefault();
    sidebarEl.classList.toggle('collapsed');
  } else if (e.key === 'Escape') {
    closeRepoModal();
    closeQuickOpen();
  }
});

// PIN Unlock & Instant Lock Flow
btnLock.addEventListener('click', () => {
  sessionStorage.removeItem('code-mirror-pin');
  resetWorkspaceModels();
  repos = [];
  appEl.classList.add('hidden');
  document.title = 'Work Portal';
  history.replaceState(null, '', window.location.pathname);
  pinInput.value = '';
  pinModal.classList.remove('hidden');
  pinInput.focus();
});

pinForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const pin = pinInput.value.trim();
  if (!pin) return;
  sessionStorage.setItem('code-mirror-pin', pin);
  const res = await apiFetch('/api/config');
  const data = (await res.json()) as ViewerConfig;
  if (data.authenticated) {
    pinModal.classList.add('hidden');
    await bootWorkspace(data);
  } else {
    sessionStorage.removeItem('code-mirror-pin');
    showToast('Invalid access code');
    pinInput.select();
  }
});

// Bootstrap
async function bootWorkspace(cfg: ViewerConfig) {
  config = cfg;
  appEl.classList.remove('hidden');
  btnLock.classList.toggle('hidden', !cfg.pinRequired);
  editor.layout();

  await loadRepos();

  const hash = parseUrlHash();
  const initialOwner = hash.owner || config.defaultOwner;
  const initialRepo = hash.repo || config.defaultRepo;

  await loadRepository(initialOwner, initialRepo, hash.ref, hash.file, hash.line);
}

async function init() {
  try {
    const res = await apiFetch('/api/config');
    if (!res.ok) throw new Error(`Proxy config unavailable (HTTP ${res.status})`);
    const cfg = (await res.json()) as ViewerConfig;

    if (cfg.pinRequired && !cfg.authenticated) {
      appEl.classList.add('hidden');
      pinModal.classList.remove('hidden');
      pinInput.focus();
      return;
    }

    await bootWorkspace(cfg);
  } catch (err) {
    appEl.classList.remove('hidden');
    const msg = err instanceof Error ? err.message : 'Failed to connect to Cloudflare Edge API';
    welcomeCommitEl.textContent = msg;
    fileTreeEl.innerHTML = `<div class="empty-hint">${escapeHtml(msg)}</div>`;
  }
}

void init();
