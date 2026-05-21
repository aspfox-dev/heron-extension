import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GitHubClient } from '@/api/github';
import { GitHubApiError } from '@/api/types';

// ─── Fetch mock helpers ───────────────────────────────────────────────────────

function makeResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : String(status),
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? null,
    },
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

function mockFetch(responses: Response[]): void {
  let callCount = 0;
  vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
    const res = responses[callCount] ?? responses[responses.length - 1];
    callCount++;
    return Promise.resolve(res);
  });
}

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const MOCK_USER = {
  login: 'testuser',
  id: 1,
  avatar_url: 'https://github.com/avatars/testuser',
  html_url: 'https://github.com/testuser',
  name: 'Test User',
};

const MOCK_SEARCH_RESPONSE = {
  total_count: 1,
  incomplete_results: false,
  items: [
    {
      id: 100,
      number: 42,
      title: 'Fix: resolve null dereference in parser',
      state: 'open',
      draft: false,
      html_url: 'https://github.com/owner/repo/pull/42',
      created_at: '2024-06-01T10:00:00Z',
      updated_at: '2024-06-02T14:00:00Z',
      user: { login: 'alice', id: 2, avatar_url: 'https://github.com/avatars/alice', html_url: 'https://github.com/alice', name: 'Alice' },
      labels: [{ id: 1, name: 'bug', color: 'ee0701', description: null }],
      milestone: null,
      assignees: [],
      requested_reviewers: [],
      repository_url: 'https://api.github.com/repos/owner/repo',
      pull_request: {
        url: 'https://api.github.com/repos/owner/repo/pulls/42',
        html_url: 'https://github.com/owner/repo/pull/42',
        diff_url: 'https://github.com/owner/repo/pull/42.diff',
        patch_url: 'https://github.com/owner/repo/pull/42.patch',
        merged_at: null,
      },
      body: 'Fixes the crash.',
      comments: 5,
    },
  ],
};

const MOCK_PR_FILES = [
  {
    sha: 'abc123',
    filename: 'src/parser.ts',
    status: 'modified',
    additions: 10,
    deletions: 3,
    changes: 13,
    blob_url: '',
    raw_url: '',
    contents_url: '',
    patch: '@@ -1,3 +1,10 @@',
  },
];

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('GitHubClient.validateToken', () => {
  it('returns username and avatarUrl on success', async () => {
    mockFetch([makeResponse(MOCK_USER)]);
    const client = new GitHubClient('valid-token');
    const result = await client.validateToken();
    expect(result).toEqual({ username: 'testuser', avatarUrl: 'https://github.com/avatars/testuser' });
  });

  it('throws GitHubApiError with kind=unauthorized on 401', async () => {
    mockFetch([makeResponse({ message: 'Bad credentials' }, 401)]);
    const client = new GitHubClient('bad-token');
    await expect(client.validateToken()).rejects.toMatchObject({
      kind: 'unauthorized',
      status: 401,
    });
  });

  it('throws GitHubApiError with kind=network on fetch failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const client = new GitHubClient('token');
    await expect(client.validateToken()).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('GitHubClient.getPendingReviews', () => {
  it('normalises search results into PendingReview objects', async () => {
    mockFetch([makeResponse(MOCK_SEARCH_RESPONSE)]);
    const client = new GitHubClient('token');
    const reviews = await client.getPendingReviews({ force: true });
    expect(reviews).toHaveLength(1);
    const r = reviews[0];
    expect(r.number).toBe(42);
    expect(r.repoOwner).toBe('owner');
    expect(r.repoName).toBe('repo');
    expect(r.repoFullName).toBe('owner/repo');
    expect(r.author.login).toBe('alice');
    expect(r.labels).toEqual([{ name: 'bug', color: 'ee0701' }]);
  });

  it('uses the cache when data is fresh', async () => {
    // Prime the cache
    mockFetch([makeResponse(MOCK_SEARCH_RESPONSE)]);
    const client = new GitHubClient('token');
    await client.getPendingReviews({ force: true });

    // Second call — should NOT hit fetch
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await client.getPendingReviews(); // no force
    // fetch called exactly once total (the first call), not a second time
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('bypasses the cache when force=true', async () => {
    mockFetch([
      makeResponse(MOCK_SEARCH_RESPONSE),
      makeResponse({ ...MOCK_SEARCH_RESPONSE, total_count: 0, items: [] }),
    ]);
    const client = new GitHubClient('token');
    await client.getPendingReviews({ force: true });
    const reviews = await client.getPendingReviews({ force: true });
    expect(reviews).toHaveLength(0);
  });

  it('warns about rate limits when remaining drops below threshold', async () => {
    mockFetch([
      makeResponse(MOCK_SEARCH_RESPONSE, 200, {
        'x-ratelimit-remaining': '50',
        'x-ratelimit-reset': '1700000000',
      }),
    ]);
    const client = new GitHubClient('token');
    await client.getPendingReviews({ force: true });

    // The storage mock should have received a rateLimitWarning write
    expect(chrome.storage.local.set).toHaveBeenCalledWith(
      expect.objectContaining({
        rateLimitWarning: expect.objectContaining({ remaining: 50 }),
      }),
    );
  });
});

describe('GitHubClient.getPRFiles', () => {
  it('returns file list and caches the result in memory', async () => {
    mockFetch([makeResponse(MOCK_PR_FILES)]);
    const client = new GitHubClient('token');

    const files1 = await client.getPRFiles('owner', 'repo', 42);
    expect(files1).toHaveLength(1);
    expect(files1[0].filename).toBe('src/parser.ts');

    // Second call — no fetch needed (in-memory cache)
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const files2 = await client.getPRFiles('owner', 'repo', 42);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(files2).toBe(files1); // same array reference
  });

  it('throws GitHubApiError with kind=not_found on 404', async () => {
    mockFetch([makeResponse({ message: 'Not Found' }, 404)]);
    const client = new GitHubClient('token');
    await expect(client.getPRFiles('owner', 'repo', 9999)).rejects.toMatchObject({
      kind: 'not_found',
      status: 404,
    });
  });
});

describe('GitHubApiError', () => {
  it('is an instance of Error', () => {
    const err = new GitHubApiError('unauthorized', 'bad token', 401);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('GitHubApiError');
    expect(err.kind).toBe('unauthorized');
    expect(err.status).toBe(401);
    expect(err.message).toBe('bad token');
  });
});
