import { describe, it, expect, vi } from 'vitest';
import { get, set, getMany, remove, clearAll, onChange } from '@/storage';

describe('storage — get', () => {
  it('returns the default when a key has never been set', async () => {
    const interval = await get('refreshIntervalMinutes');
    expect(interval).toBe(5);
  });

  it('returns the stored value when the key exists', async () => {
    await set('refreshIntervalMinutes', 30);
    const interval = await get('refreshIntervalMinutes');
    expect(interval).toBe(30);
  });

  it('returns null default for nullable string keys', async () => {
    const token = await get('githubToken');
    expect(token).toBeNull();
  });

  it('returns the stored null when explicitly set to null', async () => {
    await set('githubToken', 'abc');
    await set('githubToken', null);
    const token = await get('githubToken');
    expect(token).toBeNull();
  });

  it('returns typed boolean defaults', async () => {
    expect(await get('hoverCardsEnabled')).toBe(true);
    expect(await get('badgeEnabled')).toBe(true);
  });
});

describe('storage — set', () => {
  it('persists and retrieves complex objects', async () => {
    const reviews = {
      data: [
        {
          id: 1,
          number: 42,
          title: 'Fix bug',
          state: 'open' as const,
          draft: false,
          htmlUrl: 'https://github.com/owner/repo/pull/42',
          createdAt: '2024-01-01T00:00:00Z',
          updatedAt: '2024-01-02T00:00:00Z',
          author: { login: 'alice', avatarUrl: 'https://example.com/avatar.png' },
          labels: [],
          repoOwner: 'owner',
          repoName: 'repo',
          repoFullName: 'owner/repo',
          commentCount: 3,
        },
      ],
      fetchedAt: 1700000000000,
    };
    await set('cachedReviews', reviews);
    const retrieved = await get('cachedReviews');
    expect(retrieved).toEqual(reviews);
  });

  it('persists enum values correctly', async () => {
    await set('defaultTaskFormat', 'linear');
    expect(await get('defaultTaskFormat')).toBe('linear');
  });
});

describe('storage — getMany', () => {
  it('retrieves multiple keys in one call', async () => {
    await set('githubUsername', 'bob');
    await set('badgeEnabled', false);
    const result = await getMany(['githubUsername', 'badgeEnabled', 'refreshIntervalMinutes']);
    expect(result.githubUsername).toBe('bob');
    expect(result.badgeEnabled).toBe(false);
    expect(result.refreshIntervalMinutes).toBe(5); // default
  });
});

describe('storage — remove', () => {
  it('resets a key to its default after removal', async () => {
    await set('refreshIntervalMinutes', 60);
    await remove('refreshIntervalMinutes');
    expect(await get('refreshIntervalMinutes')).toBe(5);
  });
});

describe('storage — clearAll', () => {
  it('wipes all stored data', async () => {
    await set('githubToken', 'tok');
    await set('githubUsername', 'carol');
    await clearAll();
    expect(await get('githubToken')).toBeNull();
    expect(await get('githubUsername')).toBeNull();
  });
});

describe('storage — onChange', () => {
  it('fires the callback when a key changes', async () => {
    const spy = vi.fn();
    const unsub = onChange('refreshIntervalMinutes', spy);

    await set('refreshIntervalMinutes', 15);
    expect(spy).toHaveBeenCalledWith(15, undefined);

    unsub();
    await set('refreshIntervalMinutes', 30);
    // Should NOT be called again after unsubscribe
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('does not fire for unrelated key changes', async () => {
    const spy = vi.fn();
    onChange('githubToken', spy);
    await set('refreshIntervalMinutes', 15);
    expect(spy).not.toHaveBeenCalled();
  });
});
