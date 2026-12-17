export interface ViewerConfig {
  defaultOwner: string;
  defaultRepo: string;
  hasToken: boolean;
  pinRequired: boolean;
  authenticated: boolean;
}

export interface RepoSummary {
  owner: string;
  name: string;
  fullName: string;
  description: string;
  isPrivate: boolean;
  defaultBranch: string;
  language: string;
  pushedAt: string;
}

export interface BranchSummary {
  name: string;
  sha: string;
}

export interface TreeMeta {
  owner: string;
  repo: string;
  ref: string;
  commitSha: string;
  commitFullSha: string;
  commitMessage: string;
  commitAuthor: string;
  commitDate: string;
  truncated: boolean;
  totalFiles: number;
  totalBytes: number;
}

export interface FileEntry {
  path: string;
  name: string;
  language: string;
  size: number;
  binary: boolean;
}

export interface TreeNode {
  name: string;
  path: string;
  type: 'dir' | 'file';
  language?: string;
  size?: number;
  binary?: boolean;
  children?: TreeNode[];
}

export interface TreeResponse {
  meta: TreeMeta;
  tree: TreeNode[];
  files: FileEntry[];
}

export interface SearchResultItem {
  name: string;
  path: string;
  fragments: Array<{
    fragment: string;
    matches: Array<{ text: string; indices: [number, number] }>;
  }>;
}
