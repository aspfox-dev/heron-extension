/**
 * Review dashboard sidebar — injected on PR list pages.
 *
 * Phase 1: skeleton only. Reads cached reviews from the background worker
 * and injects a count indicator into the PR list page header. Full sidebar
 * UI comes in Phase 2.
 */

import { MSG } from '@/shared/constants';
import type { PendingReview } from '@/api/types';

const CONTAINER_ID = 'heron-review-dashboard';

// ─── DOM injection ────────────────────────────────────────────────────────────

function buildContainer(reviews: PendingReview[]): HTMLElement {
  const container = document.createElement('div');
  container.id = CONTAINER_ID;
  container.setAttribute('data-heron', 'true');

  // Minimal, non-intrusive indicator that blends with GitHub's styling.
  // Full sidebar replaces this in Phase 2.
  container.style.cssText = [
    'display: flex',
    'align-items: center',
    'gap: 6px',
    'padding: 4px 10px',
    'margin-bottom: 8px',
    'background: #161b22',
    'border: 1px solid #30363d',
    'border-radius: 6px',
    'font-size: 12px',
    'color: #7d8590',
    'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  ].join('; ');

  const dot = document.createElement('span');
  dot.style.cssText =
    'width:8px;height:8px;border-radius:50%;background:#58a6ff;flex-shrink:0';

  const label = document.createElement('span');
  label.textContent =
    reviews.length === 0
      ? 'Heron — no reviews waiting'
      : `Heron — ${reviews.length} PR${reviews.length === 1 ? '' : 's'} waiting for your review`;

  container.append(dot, label);
  return container;
}

function inject(reviews: PendingReview[]): void {
  if (document.getElementById(CONTAINER_ID) !== null) return;

  // GitHub's PR list container — find the most stable anchor point
  const anchor =
    document.querySelector<HTMLElement>('[data-target="issues-index.titleText"]')?.parentElement ??
    document.querySelector<HTMLElement>('.js-navigation-container')?.parentElement ??
    document.querySelector<HTMLElement>('.repository-content');

  if (anchor === null) return;

  const container = buildContainer(reviews);
  anchor.insertBefore(container, anchor.firstChild);
}

// ─── Public interface ─────────────────────────────────────────────────────────

export function initReviewDashboard(): void {
  chrome.runtime.sendMessage({ type: MSG.GET_CACHED_REVIEWS }, (response: unknown) => {
    if (chrome.runtime.lastError !== undefined) return;
    const res = response as { ok: boolean; data: { data: PendingReview[] } | null };
    if (res.ok && res.data !== null) {
      inject(res.data.data);
    }
  });
}

export function destroyReviewDashboard(): void {
  document.getElementById(CONTAINER_ID)?.remove();
}
