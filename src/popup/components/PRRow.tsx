import type { PendingReview } from '@/api/types';
import { relativeTime } from '@/shared/utils';

interface PRRowProps {
  review: PendingReview;
}

export function PRRow({ review }: PRRowProps): JSX.Element {
  function open(): void {
    chrome.tabs.create({ url: review.htmlUrl });
  }

  return (
    <button
      onClick={open}
      className="w-full text-left px-3 py-2.5 hover:bg-gh-canvas-subtle border-b border-gh-border/60 last:border-0 transition-colors group"
    >
      <div className="flex items-start gap-2">
        {/* PR status dot */}
        <span
          className="mt-1 flex-shrink-0 w-2 h-2 rounded-full bg-gh-success"
          title={review.draft ? 'Draft PR' : 'Open PR'}
          style={{ background: review.draft ? '#7d8590' : '#3fb950' }}
        />
        <div className="flex-1 min-w-0">
          {/* Repo + number */}
          <div className="flex items-center gap-1 mb-0.5">
            <span className="text-xs text-gh-text-muted font-mono truncate">
              {review.repoFullName}
            </span>
            <span className="text-xs text-gh-text-muted">#{review.number}</span>
          </div>
          {/* Title */}
          <p className="text-xs text-gh-text leading-snug line-clamp-2 group-hover:text-white">
            {review.title}
          </p>
          {/* Meta row */}
          <div className="flex items-center gap-2 mt-1">
            <img
              src={review.author.avatarUrl}
              width={12}
              height={12}
              alt={review.author.login}
              className="rounded-full flex-shrink-0"
            />
            <span className="text-xs text-gh-text-muted truncate">{review.author.login}</span>
            <span className="text-xs text-gh-text-muted">·</span>
            <span className="text-xs text-gh-text-muted">{relativeTime(review.updatedAt)}</span>
            {review.commentCount > 0 && (
              <>
                <span className="text-xs text-gh-text-muted">·</span>
                <span className="text-xs text-gh-text-muted">{review.commentCount} comments</span>
              </>
            )}
          </div>
          {/* Labels */}
          {review.labels.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {review.labels.slice(0, 3).map((label) => (
                <span
                  key={label.name}
                  className="px-1.5 py-px rounded-full text-xs font-medium leading-none"
                  style={{
                    background: `#${label.color}22`,
                    color: `#${label.color}`,
                    border: `1px solid #${label.color}44`,
                  }}
                >
                  {label.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </button>
  );
}
