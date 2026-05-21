/**
 * Content script entry point — runs once on initial load, then handles
 * GitHub's SPA navigation by re-running page detection on every navigation.
 *
 * GitHub uses the History API for in-app navigation; there are no full page
 * reloads. We observe both `popstate` events and `<title>` changes (which
 * GitHub triggers on every pushState navigation) to catch all transitions.
 */

import { initReviewDashboard, destroyReviewDashboard } from './reviewDashboard';
import { initDiffPreview, destroyDiffPreview } from './diffPreview';
import { initIssueActions, destroyIssueActions } from './issueActions';

// ─── Page type detection ──────────────────────────────────────────────────────

export type PageType = 'pr-list' | 'pr-detail' | 'issue-detail' | 'other';

/**
 * Classifies the current page based on the URL path.
 * These patterns are stable across GitHub's URL scheme.
 */
export function detectPageType(pathname: string = window.location.pathname): PageType {
  // /owner/repo/pulls — PR list (also handles /pulls?q=... filter state)
  if (/^\/[^/]+\/[^/]+\/pulls\/?/.test(pathname)) return 'pr-list';

  // /owner/repo/pull/123 — individual PR (may have /files, /commits suffix)
  if (/^\/[^/]+\/[^/]+\/pull\/\d+/.test(pathname)) return 'pr-detail';

  // /owner/repo/issues/123 — individual issue
  if (/^\/[^/]+\/[^/]+\/issues\/\d+/.test(pathname)) return 'issue-detail';

  return 'other';
}

// ─── Module lifecycle ─────────────────────────────────────────────────────────

let currentPageType: PageType = 'other';

function teardownAll(): void {
  destroyReviewDashboard();
  destroyDiffPreview();
  destroyIssueActions();
}

function setupForPage(type: PageType): void {
  switch (type) {
    case 'pr-list':
      initReviewDashboard();
      break;
    case 'pr-detail':
      initDiffPreview();
      break;
    case 'issue-detail':
      initIssueActions();
      break;
    case 'other':
      // Nothing to initialise on unrecognised pages
      break;
  }
}

function onNavigate(): void {
  const next = detectPageType();
  if (next === currentPageType) return; // URL changed but page type didn't (e.g. filter change)

  teardownAll();
  currentPageType = next;
  setupForPage(next);
}

// ─── SPA navigation detection ─────────────────────────────────────────────────

// The History API's pushState/replaceState don't fire popstate, but GitHub
// fires a 'popstate'-compatible event AND mutates <title> on every navigation.
// Observing <title> is the most reliable cross-version hook.

let lastTitle = document.title;

const titleObserver = new MutationObserver(() => {
  if (document.title !== lastTitle) {
    lastTitle = document.title;
    onNavigate();
  }
});

const titleEl = document.querySelector('title');
if (titleEl !== null) {
  titleObserver.observe(titleEl, { childList: true });
}

// Also handle browser back/forward
window.addEventListener('popstate', onNavigate);

// ─── Initial run ──────────────────────────────────────────────────────────────

currentPageType = detectPageType();
setupForPage(currentPageType);
