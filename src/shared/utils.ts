/**
 * Extracts `{ owner, repo }` from a GitHub repository_url of the form
 * `https://api.github.com/repos/{owner}/{repo}`.
 * Returns null if the URL doesn't match the expected shape — callers must
 * handle the null rather than assuming the URL is always well-formed.
 */
export function parseRepositoryUrl(repositoryUrl: string): { owner: string; repo: string } | null {
  const match = repositoryUrl.match(/^https:\/\/api\.github\.com\/repos\/([^/]+)\/([^/]+)$/);
  if (match === null) return null;
  return { owner: match[1], repo: match[2] };
}

/**
 * Formats a relative time string (e.g. "3 hours ago") from an ISO date string.
 * Intentionally avoids Intl.RelativeTimeFormat for broad compatibility in
 * content-script contexts where locale may be surprising.
 */
export function relativeTime(isoDate: string): string {
  const delta = Date.now() - new Date(isoDate).getTime();
  const seconds = Math.floor(delta / 1000);

  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

/**
 * Returns true if the cached data is still fresh given the refresh interval.
 */
export function isCacheFresh(fetchedAt: number, intervalMinutes: number): boolean {
  return Date.now() - fetchedAt < intervalMinutes * 60 * 1000;
}

/**
 * Ensures a minimum delay between repeated calls. Returns a promise that
 * resolves after `ms` milliseconds.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Type-safe exhaustive check. Use in switch default branches to get a compile
 * error when a new variant is added to a union without handling it.
 */
export function assertNever(x: never): never {
  throw new Error(`Unhandled case: ${String(x)}`);
}

/**
 * Clamps a number between min and max (inclusive).
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Converts a glob pattern to a RegExp.
 *
 * Supports:
 *   **\/  - zero or more path segments (including zero)
 *           src\/**\/*.ts matches both src/index.ts and src/a/b/index.ts
 *   **    - match anything remaining (useful at end of pattern)
 *   *     - any characters within a single path segment (does not cross /)
 *   ?     - any single non-separator character
 *
 * Used for review template file pattern matching.
 */
export function globToRegex(pattern: string): RegExp {
  // Step 1: escape all regex metacharacters in the user-supplied pattern,
  // leaving * and ? alone so we can handle them in later steps.
  const esc = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&');

  // Step 2: stash `**/` behind a sentinel BEFORE touching individual `*`
  // characters. The replacement string `(?:[^/]+/)*` itself contains `*`,
  // so doing it in-line would cause step 3 to mangle it.
  const sentinel = '\x00';
  const withSentinel = esc.replace(/\*\*\//g, sentinel);

  // Step 3: handle remaining `**` (at end of pattern) and single `*`.
  const withStars = withSentinel
    .replace(/\*\*/g, '.*')     // ** at end: match anything
    .replace(/\*/g, '[^/]*')    // *: match within one segment
    .replace(/\?/g, '[^/]');    // ?: match one non-separator char

  // Step 4: substitute the sentinel back with the actual zero-or-more-segments
  // fragment. Done last so `[^/]+` and `*` inside it are never touched above.
  const final = withStars.replace(/\x00/g, '(?:[^/]+/)*');

  return new RegExp(`^${final}$`);
}
