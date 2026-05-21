// GitHub API response shapes — modelled from the actual REST API responses.
// Only fields the extension actively uses are typed; the rest are omitted
// intentionally to keep this auditable. Expand as features require it.

export interface GitHubUser {
  login: string;
  id: number;
  avatar_url: string;
  html_url: string;
  name: string | null;
}

export interface GitHubLabel {
  id: number;
  name: string;
  color: string;
  description: string | null;
}

export interface GitHubMilestone {
  number: number;
  title: string;
  state: 'open' | 'closed';
}

export interface GitHubRepository {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  html_url: string;
  owner: {
    login: string;
    avatar_url: string;
  };
}

/**
 * A pull request as returned by GET /search/issues.
 * The search endpoint returns Issue objects even for PRs; the `pull_request`
 * field distinguishes them from true issues.
 */
export interface SearchIssuePR {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'closed';
  draft: boolean;
  html_url: string;
  created_at: string;
  updated_at: string;
  user: GitHubUser;
  labels: GitHubLabel[];
  milestone: GitHubMilestone | null;
  assignees: GitHubUser[];
  requested_reviewers: GitHubUser[];
  repository_url: string;
  pull_request: {
    url: string;
    html_url: string;
    diff_url: string;
    patch_url: string;
    merged_at: string | null;
  };
  body: string | null;
  comments: number;
}

export interface SearchIssuesResponse {
  total_count: number;
  incomplete_results: boolean;
  items: SearchIssuePR[];
}

/**
 * A file changed in a PR — from GET /repos/{owner}/{repo}/pulls/{n}/files.
 */
export interface PRFile {
  sha: string;
  filename: string;
  status: 'added' | 'removed' | 'modified' | 'renamed' | 'copied' | 'changed' | 'unchanged';
  additions: number;
  deletions: number;
  changes: number;
  blob_url: string;
  raw_url: string;
  contents_url: string;
  patch?: string;
  previous_filename?: string;
}

export type ReviewState =
  | 'APPROVED'
  | 'CHANGES_REQUESTED'
  | 'COMMENTED'
  | 'DISMISSED'
  | 'PENDING';

/**
 * A review submission — from GET /repos/{owner}/{repo}/pulls/{n}/reviews.
 */
export interface PRReview {
  id: number;
  user: GitHubUser;
  body: string;
  state: ReviewState;
  html_url: string;
  submitted_at: string;
  commit_id: string;
}

/**
 * Normalised PR representation used throughout the extension (after API data
 * is parsed). Repo owner/name are extracted from repository_url because the
 * search endpoint doesn't return a full Repository object inline.
 */
export interface PendingReview {
  id: number;
  number: number;
  title: string;
  state: 'open' | 'closed';
  draft: boolean;
  htmlUrl: string;
  createdAt: string;
  updatedAt: string;
  author: {
    login: string;
    avatarUrl: string;
  };
  labels: Array<{ name: string; color: string }>;
  repoOwner: string;
  repoName: string;
  repoFullName: string;
  commentCount: number;
}

export interface ReviewTemplate {
  id: string;
  name: string;
  body: string;
  /** Glob patterns for filenames that should trigger this template */
  filePatterns: string[];
}

export interface RateLimitWarning {
  remaining: number;
  resetAt: number;
  warnedAt: number;
}

/** Structured error thrown by GitHubClient.request */
export type GitHubErrorKind = 'unauthorized' | 'forbidden' | 'not_found' | 'network' | 'unknown';

export class GitHubApiError extends Error {
  readonly kind: GitHubErrorKind;
  readonly status: number | null;

  constructor(kind: GitHubErrorKind, message: string, status: number | null = null) {
    super(message);
    this.name = 'GitHubApiError';
    this.kind = kind;
    this.status = status;
  }
}
