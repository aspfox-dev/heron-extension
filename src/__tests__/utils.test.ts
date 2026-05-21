import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  parseRepositoryUrl,
  relativeTime,
  isCacheFresh,
  globToRegex,
  clamp,
} from '@/shared/utils';

describe('parseRepositoryUrl', () => {
  it('parses a standard GitHub repository_url', () => {
    const result = parseRepositoryUrl('https://api.github.com/repos/facebook/react');
    expect(result).toEqual({ owner: 'facebook', repo: 'react' });
  });

  it('handles hyphenated names', () => {
    const result = parseRepositoryUrl('https://api.github.com/repos/my-org/my-cool-repo');
    expect(result).toEqual({ owner: 'my-org', repo: 'my-cool-repo' });
  });

  it('returns null for a malformed URL', () => {
    expect(parseRepositoryUrl('not-a-url')).toBeNull();
    expect(parseRepositoryUrl('https://github.com/owner/repo')).toBeNull(); // missing /repos/
    expect(parseRepositoryUrl('')).toBeNull();
  });
});

describe('relativeTime', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-06-15T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns "just now" for very recent dates', () => {
    expect(relativeTime('2024-06-15T11:59:50Z')).toBe('just now');
  });

  it('formats minutes', () => {
    expect(relativeTime('2024-06-15T11:55:00Z')).toBe('5m ago');
  });

  it('formats hours', () => {
    expect(relativeTime('2024-06-15T09:00:00Z')).toBe('3h ago');
  });

  it('formats days', () => {
    expect(relativeTime('2024-06-12T12:00:00Z')).toBe('3d ago');
  });

  it('formats months', () => {
    expect(relativeTime('2024-03-15T12:00:00Z')).toBe('3mo ago');
  });

  it('formats years', () => {
    expect(relativeTime('2022-06-15T12:00:00Z')).toBe('2y ago');
  });
});

describe('isCacheFresh', () => {
  it('returns true when fetched within the interval', () => {
    const fourMinutesAgo = Date.now() - 4 * 60 * 1000;
    expect(isCacheFresh(fourMinutesAgo, 5)).toBe(true);
  });

  it('returns false when the cache has expired', () => {
    const sixMinutesAgo = Date.now() - 6 * 60 * 1000;
    expect(isCacheFresh(sixMinutesAgo, 5)).toBe(false);
  });

  it('is exact at the boundary', () => {
    const exactlyFiveMinutesAgo = Date.now() - 5 * 60 * 1000 - 1;
    expect(isCacheFresh(exactlyFiveMinutesAgo, 5)).toBe(false);
  });
});

describe('globToRegex', () => {
  it('matches exact filenames', () => {
    expect(globToRegex('README.md').test('README.md')).toBe(true);
    expect(globToRegex('README.md').test('readme.md')).toBe(false);
  });

  it('matches * within a path segment', () => {
    const re = globToRegex('src/*.ts');
    expect(re.test('src/index.ts')).toBe(true);
    expect(re.test('src/foo/index.ts')).toBe(false); // * doesn't cross /
  });

  it('matches ** across segments', () => {
    const re = globToRegex('src/**/*.ts');
    expect(re.test('src/index.ts')).toBe(true);
    expect(re.test('src/a/b/c/index.ts')).toBe(true);
    expect(re.test('lib/index.ts')).toBe(false);
  });

  it('handles extension globs', () => {
    const re = globToRegex('**/*.test.ts');
    expect(re.test('src/__tests__/foo.test.ts')).toBe(true);
    expect(re.test('foo.test.ts')).toBe(true);
    expect(re.test('foo.ts')).toBe(false);
  });
});

describe('clamp', () => {
  it('returns value when within range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
  });

  it('clamps to min', () => {
    expect(clamp(-5, 0, 10)).toBe(0);
  });

  it('clamps to max', () => {
    expect(clamp(15, 0, 10)).toBe(10);
  });

  it('handles equal min and max', () => {
    expect(clamp(5, 3, 3)).toBe(3);
  });
});
