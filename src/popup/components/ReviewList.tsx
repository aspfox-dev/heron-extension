import type { PendingReview } from '@/api/types';
import { PRRow } from './PRRow';

interface ReviewListProps {
  reviews: PendingReview[];
}

export function ReviewList({ reviews }: ReviewListProps): JSX.Element {
  if (reviews.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center flex-1 py-10 px-4 gap-2">
        <svg
          width="32"
          height="32"
          viewBox="0 0 16 16"
          fill="#3fb950"
          className="opacity-60"
        >
          <path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z" />
        </svg>
        <p className="text-gh-text-muted text-xs text-center">
          No PRs waiting for your review
        </p>
      </div>
    );
  }

  // Group by repository for visual clarity
  const grouped = reviews.reduce<Record<string, PendingReview[]>>((acc, review) => {
    const key = review.repoFullName;
    if (acc[key] === undefined) acc[key] = [];
    acc[key].push(review);
    return acc;
  }, {});

  const repoKeys = Object.keys(grouped).sort();

  return (
    <div className="flex flex-col flex-1 heron-scroll" style={{ maxHeight: 'calc(600px - 88px)' }}>
      {/* Summary header */}
      <div className="px-3 py-1.5 text-xs text-gh-text-muted border-b border-gh-border/40 bg-gh-canvas">
        {reviews.length} PR{reviews.length === 1 ? '' : 's'} across {repoKeys.length} repo
        {repoKeys.length === 1 ? '' : 's'}
      </div>

      {repoKeys.map((repoKey) => (
        <div key={repoKey}>
          {/* Repo group header — only if there are multiple repos */}
          {repoKeys.length > 1 && (
            <div className="px-3 py-1 text-xs font-medium text-gh-text-muted bg-gh-canvas-subtle/50 border-b border-gh-border/30 sticky top-0">
              {repoKey}
            </div>
          )}
          {grouped[repoKey].map((review) => (
            <PRRow key={review.id} review={review} />
          ))}
        </div>
      ))}
    </div>
  );
}
