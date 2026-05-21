import { describe, it, expect } from 'vitest';
import { detectPageType } from '@/content/github';

describe('detectPageType', () => {
  // ── PR list ──────────────────────────────────────────────────────────────

  it('detects a plain PR list page', () => {
    expect(detectPageType('/owner/repo/pulls')).toBe('pr-list');
  });

  it('detects a PR list page with trailing slash', () => {
    expect(detectPageType('/owner/repo/pulls/')).toBe('pr-list');
  });

  it('detects a filtered PR list (query state is in the URL path)', () => {
    expect(detectPageType('/owner/repo/pulls?q=is%3Aopen')).toBe('pr-list');
  });

  it('handles hyphenated owner and repo names', () => {
    expect(detectPageType('/my-org/my-repo/pulls')).toBe('pr-list');
  });

  // ── PR detail ────────────────────────────────────────────────────────────

  it('detects a PR detail page', () => {
    expect(detectPageType('/owner/repo/pull/123')).toBe('pr-detail');
  });

  it('detects a PR files tab', () => {
    expect(detectPageType('/owner/repo/pull/123/files')).toBe('pr-detail');
  });

  it('detects a PR commits tab', () => {
    expect(detectPageType('/owner/repo/pull/123/commits')).toBe('pr-detail');
  });

  it('detects a PR review dialog page', () => {
    expect(detectPageType('/owner/repo/pull/123/reviews')).toBe('pr-detail');
  });

  // ── Issue detail ─────────────────────────────────────────────────────────

  it('detects an issue detail page', () => {
    expect(detectPageType('/owner/repo/issues/456')).toBe('issue-detail');
  });

  it('does NOT match the issues list as issue-detail', () => {
    expect(detectPageType('/owner/repo/issues')).toBe('other');
  });

  // ── Other ────────────────────────────────────────────────────────────────

  it('returns other for the repo root', () => {
    expect(detectPageType('/owner/repo')).toBe('other');
  });

  it('returns other for the user dashboard', () => {
    expect(detectPageType('/')).toBe('other');
  });

  it('returns other for a blob page', () => {
    expect(detectPageType('/owner/repo/blob/main/README.md')).toBe('other');
  });

  it('returns other for a commit page', () => {
    expect(detectPageType('/owner/repo/commit/abc123')).toBe('other');
  });

  it('does not confuse "pulls" in a username', () => {
    // Edge case: a username that starts with "pulls" shouldn't match
    expect(detectPageType('/pullsarecool/repo/blob/main')).toBe('other');
  });

  it('does not confuse "pull" in a repo name', () => {
    // /owner/pullrequests/issues/1 — the path after the repo name is "issues"
    expect(detectPageType('/owner/pullrequests/issues/1')).toBe('issue-detail');
  });
});
