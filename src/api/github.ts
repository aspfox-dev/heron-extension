import type {
  GitHubUser,
  SearchIssuesResponse,
  SearchIssuePR,
  PRFile,
  PRReview,
  PendingReview,
} from './types';
import { GitHubApiError } from './types';
import { parseRepositoryUrl, isCacheFresh } from '@/shared/utils';
import { RATE_LIMIT_WARN_THRESHOLD } from '@/shared/constants';
import * as storage from '@/storage';

const API_BASE = 'https://api.github.com';

// ─── GitHubClient ─────────────────────────────────────────────────────────────

export class GitHubClient {
  private readonly token: string;

  /**
   * In-memory cache for PR file lists. Keyed by `owner/repo/number`.
   * Lives for the lifetime of the service worker — cleared on restart.
   */
  private readonly filesCache = new Map<string, PRFile[]>();

  constructor(token: string) {
    this.token = token;
  }

  // ─── Core request primitive ───────────────────────────────────────────────

  private async request<T>(
    path: string,
    options: RequestInit = {},
  ): Promise<{ data: T; headers: Headers }> {
    const url = path.startsWith('http') ? path : `${API_BASE}${path}`;

    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${this.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...options.headers,
        },
      });
    } catch (err) {
      throw new GitHubApiError(
        'network',
        `Network request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    await this.checkRateLimit(response.headers);

    if (!response.ok) {
      switch (response.status) {
        case 401:
          throw new GitHubApiError('unauthorized', 'GitHub token is invalid or expired.', 401);
        case 403:
          throw new GitHubApiError(
            'forbidden',
            'GitHub returned 403 — rate limited or insufficient scope.',
            403,
          );
        case 404:
          throw new GitHubApiError('not_found', `Resource not found: ${path}`, 404);
        default:
          throw new GitHubApiError(
            'unknown',
            `GitHub API error ${response.status}: ${response.statusText}`,
            response.status,
          );
      }
    }

    const data = (await response.json()) as T;
    return { data, headers: response.headers };
  }

  private async checkRateLimit(headers: Headers): Promise<void> {
    const remaining = headers.get('x-ratelimit-remaining');
    const reset = headers.get('x-ratelimit-reset');
    if (remaining === null) return;

    const remainingCount = parseInt(remaining, 10);
    if (remainingCount < RATE_LIMIT_WARN_THRESHOLD) {
      await storage.set('rateLimitWarning', {
        remaining: remainingCount,
        resetAt: reset !== null ? parseInt(reset, 10) * 1000 : Date.now() + 60_000,
        warnedAt: Date.now(),
      });
    }
  }

  // ─── Paginated helper ─────────────────────────────────────────────────────

  /**
   * Fetches all pages of a paginated GitHub API endpoint.
   * Parses the `Link` header to find the next page URL.
   */
  private async fetchAllPages<T>(firstUrl: string): Promise<T[]> {
    let url: string | null = firstUrl;
    const all: T[] = [];

    while (url !== null) {
      const result: { data: T[]; headers: Headers } = await this.request<T[]>(url);
      all.push(...result.data);
      url = parseLinkHeader(result.headers.get('link') ?? '').next ?? null;
    }

    return all;
  }

  // ─── Public API ───────────────────────────────────────────────────────────

  /**
   * Validates a token by fetching the authenticated user.
   * Returns the username and avatar URL on success.
   */
  async validateToken(token?: string): Promise<{ username: string; avatarUrl: string }> {
    const client = token !== undefined ? new GitHubClient(token) : this;
    const { data } = await client.request<GitHubUser>('/user');
    return { username: data.login, avatarUrl: data.avatar_url };
  }

  /**
   * Returns all open PRs where review has been requested from the authenticated
   * user. Results are cached in chrome.storage.local and only re-fetched when
   * the cache is stale (based on the configured refresh interval).
   *
   * Pass `{ force: true }` to bypass the cache.
   */
  async getPendingReviews(options: { force?: boolean } = {}): Promise<PendingReview[]> {
    const [cachedReviews, intervalMinutes] = await Promise.all([
      storage.get('cachedReviews'),
      storage.get('refreshIntervalMinutes'),
    ]);

    if (
      options.force !== true &&
      cachedReviews !== null &&
      isCacheFresh(cachedReviews.fetchedAt, intervalMinutes)
    ) {
      return cachedReviews.data;
    }

    const query = encodeURIComponent('is:open is:pr review-requested:@me archived:false');

    // The search endpoint wraps results in { total_count, items } — it does not
    // return a bare array, so we can't use fetchAllPages here. Page manually.
    // Note: GitHub rate-limits search to 30 req/min for authenticated users;
    // pagination is usually ≤ 3 requests in practice (100 results per page).
    const allItems: SearchIssuePR[] = [];
    let nextUrl: string | null = `${API_BASE}/search/issues?q=${query}&per_page=100`;

    while (nextUrl !== null) {
      const result: { data: SearchIssuesResponse; headers: Headers } =
        await this.request<SearchIssuesResponse>(nextUrl);
      allItems.push(...result.data.items);
      nextUrl = parseLinkHeader(result.headers.get('link') ?? '').next ?? null;
    }

    const data: PendingReview[] = allItems.map((item) => {
      const parsed = parseRepositoryUrl(item.repository_url);
      return {
        id: item.id,
        number: item.number,
        title: item.title,
        state: item.state,
        draft: item.draft,
        htmlUrl: item.html_url,
        createdAt: item.created_at,
        updatedAt: item.updated_at,
        author: {
          login: item.user.login,
          avatarUrl: item.user.avatar_url,
        },
        labels: item.labels.map((l) => ({ name: l.name, color: l.color })),
        repoOwner: parsed?.owner ?? '',
        repoName: parsed?.repo ?? '',
        repoFullName: parsed !== null ? `${parsed.owner}/${parsed.repo}` : '',
        commentCount: item.comments,
      };
    });

    await storage.set('cachedReviews', { data, fetchedAt: Date.now() });
    return data;
  }

  /**
   * Returns the files changed in a PR.
   * Results are cached in memory for the service worker lifetime — repeat
   * hovers are free after the first fetch.
   */
  async getPRFiles(owner: string, repo: string, prNumber: number): Promise<PRFile[]> {
    const cacheKey = `${owner}/${repo}/${prNumber}`;
    const cached = this.filesCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const url = `${API_BASE}/repos/${owner}/${repo}/pulls/${prNumber}/files?per_page=100`;
    const files = await this.fetchAllPages<PRFile>(url);

    this.filesCache.set(cacheKey, files);
    return files;
  }

  /**
   * Returns all reviews submitted for a PR.
   */
  async getPRReviews(owner: string, repo: string, prNumber: number): Promise<PRReview[]> {
    const url = `${API_BASE}/repos/${owner}/${repo}/pulls/${prNumber}/reviews?per_page=100`;
    return this.fetchAllPages<PRReview>(url);
  }
}

// ─── Link header parser ───────────────────────────────────────────────────────

/**
 * Parses a GitHub `Link` header into a map of rel → URL.
 * Example: `<https://api.github.com/...?page=2>; rel="next"`
 */
function parseLinkHeader(header: string): Partial<Record<'next' | 'prev' | 'last' | 'first', string>> {
  const links: Partial<Record<'next' | 'prev' | 'last' | 'first', string>> = {};
  if (header.length === 0) return links;

  for (const part of header.split(',')) {
    const match = part.trim().match(/^<([^>]+)>;\s*rel="([^"]+)"/);
    if (match === null) continue;
    const rel = match[2] as 'next' | 'prev' | 'last' | 'first';
    links[rel] = match[1];
  }

  return links;
}

// ─── Factory ─────────────────────────────────────────────────────────────────

/**
 * Creates a GitHubClient from the stored token.
 * Returns null if no token is stored.
 */
export async function createClientFromStorage(): Promise<GitHubClient | null> {
  const token = await storage.get('githubToken');
  if (token === null) return null;
  return new GitHubClient(token);
}
