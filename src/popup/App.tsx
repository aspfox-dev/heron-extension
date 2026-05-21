import { useEffect, useState } from 'react';
import { MSG } from '@/shared/constants';
import type { OAuthErrorPayload, OAuthSuccessPayload, OAuthUserCodePayload } from '@/shared/constants';
import type { PendingReview } from '@/api/types';
import { ReviewList } from './components/ReviewList';
import { TabBar } from './components/TabBar';

// ─── Auth state machine ───────────────────────────────────────────────────────

type AuthStatus =
  | { kind: 'loading' }
  | { kind: 'unauthenticated' }
  | { kind: 'awaiting_user_code'; userCode: string; verificationUri: string }
  | { kind: 'authenticated'; username: string; avatarUrl: string }
  | { kind: 'error'; message: string };

// ─── App ──────────────────────────────────────────────────────────────────────

export function App(): JSX.Element {
  const [auth, setAuth] = useState<AuthStatus>({ kind: 'loading' });
  const [reviews, setReviews] = useState<PendingReview[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // ── Bootstrap: read stored credentials ──────────────────────────────────

  useEffect(() => {
    chrome.storage.local.get(
      ['githubToken', 'githubUsername', 'githubAvatarUrl', 'cachedReviews'],
      (result: Record<string, unknown>) => {
        if (chrome.runtime.lastError !== undefined) {
          setAuth({ kind: 'error', message: 'Failed to read storage.' });
          return;
        }

        const token = result['githubToken'] as string | null | undefined;
        const username = result['githubUsername'] as string | null | undefined;
        const avatarUrl = result['githubAvatarUrl'] as string | null | undefined;
        const cached = result['cachedReviews'] as { data: PendingReview[] } | null | undefined;

        if (token !== null && token !== undefined && username !== null && username !== undefined) {
          setAuth({
            kind: 'authenticated',
            username,
            avatarUrl: avatarUrl ?? '',
          });
          if (cached?.data !== undefined) {
            setReviews(cached.data);
          }
        } else {
          setAuth({ kind: 'unauthenticated' });
        }
      },
    );
  }, []);

  // ── Listen for background → popup push events ─────────────────────────────

  useEffect(() => {
    const listener = (message: Record<string, unknown>): void => {
      switch (message['type']) {
        case MSG.OAUTH_USER_CODE: {
          const payload = message['payload'] as OAuthUserCodePayload;
          setAuth({
            kind: 'awaiting_user_code',
            userCode: payload.userCode,
            verificationUri: payload.verificationUri,
          });
          break;
        }
        case MSG.OAUTH_SUCCESS: {
          const payload = message['payload'] as OAuthSuccessPayload;
          setAuth({ kind: 'authenticated', username: payload.username, avatarUrl: payload.avatarUrl });
          break;
        }
        case MSG.OAUTH_ERROR: {
          const payload = message['payload'] as OAuthErrorPayload;
          setAuth({ kind: 'error', message: payload.message });
          break;
        }
        case MSG.REVIEWS_UPDATED: {
          // Refresh reviews from storage when background signals an update
          chrome.storage.local.get('cachedReviews', (result: Record<string, unknown>) => {
            const cached = result['cachedReviews'] as { data: PendingReview[] } | null | undefined;
            if (cached?.data !== undefined) setReviews(cached.data);
          });
          break;
        }
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  // ── Action handlers ────────────────────────────────────────────────────────

  function handleSignIn(): void {
    chrome.runtime.sendMessage({ type: MSG.START_OAUTH });
    // Auth state will update via the OAUTH_USER_CODE message listener above
  }

  function handleCancelSignIn(): void {
    chrome.runtime.sendMessage({ type: MSG.CANCEL_OAUTH });
    setAuth({ kind: 'unauthenticated' });
  }

  function handleRefresh(): void {
    setIsRefreshing(true);
    chrome.runtime.sendMessage({ type: MSG.REFRESH_REVIEWS }, () => {
      setIsRefreshing(false);
    });
  }

  function handleSignOut(): void {
    chrome.runtime.sendMessage({ type: MSG.SIGN_OUT }, () => {
      setAuth({ kind: 'unauthenticated' });
      setReviews([]);
    });
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  if (auth.kind === 'loading') {
    return (
      <div className="flex items-center justify-center h-full min-h-48">
        <div className="text-gh-text-muted text-sm">Loading…</div>
      </div>
    );
  }

  if (auth.kind === 'unauthenticated' || auth.kind === 'error') {
    return (
      <div className="flex flex-col h-full">
        <Header />
        <div className="flex flex-col items-center justify-center flex-1 px-6 py-8 gap-4">
          <div className="text-center">
            <h2 className="text-gh-text font-semibold text-sm mb-1">Connect your GitHub account</h2>
            <p className="text-gh-text-muted text-xs leading-relaxed">
              Heron uses GitHub's device flow — no passwords, no redirect URIs. Your token is
              stored only in this browser.
            </p>
          </div>
          {auth.kind === 'error' && (
            <div className="w-full bg-red-900/20 border border-gh-danger/40 rounded px-3 py-2 text-xs text-red-300">
              {auth.message}
            </div>
          )}
          <button
            onClick={handleSignIn}
            className="w-full bg-gh-accent hover:bg-blue-400 text-white font-medium text-sm py-2 px-4 rounded-md transition-colors"
          >
            Sign in with GitHub
          </button>
          <p className="text-gh-text-muted text-xs text-center">
            Requires <code className="font-mono bg-gh-canvas-subtle px-1 rounded">repo</code> and{' '}
            <code className="font-mono bg-gh-canvas-subtle px-1 rounded">read:user</code> scopes
          </p>
        </div>
      </div>
    );
  }

  if (auth.kind === 'awaiting_user_code') {
    return (
      <div className="flex flex-col h-full">
        <Header />
        <div className="flex flex-col items-center justify-center flex-1 px-6 py-8 gap-4">
          <div className="text-center">
            <p className="text-gh-text-muted text-xs mb-3">
              Enter this code at{' '}
              <a
                href={auth.verificationUri}
                target="_blank"
                rel="noreferrer"
                className="text-gh-accent hover:underline"
              >
                github.com/login/device
              </a>
            </p>
            <div className="bg-gh-canvas-subtle border border-gh-border rounded-lg px-6 py-4 font-mono text-2xl font-bold tracking-widest text-gh-text select-all">
              {auth.userCode}
            </div>
          </div>
          <p className="text-gh-text-muted text-xs text-center">
            A tab has been opened for you. Return here once you've approved.
          </p>
          <button
            onClick={handleCancelSignIn}
            className="text-gh-text-muted hover:text-gh-text text-xs underline"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  // Authenticated
  return (
    <div className="flex flex-col h-full">
      <Header
        username={auth.username}
        avatarUrl={auth.avatarUrl}
        isRefreshing={isRefreshing}
        onRefresh={handleRefresh}
        onSignOut={handleSignOut}
      />
      <TabBar activeTab="reviews" />
      <ReviewList reviews={reviews} />
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface HeaderProps {
  username?: string;
  avatarUrl?: string;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  onSignOut?: () => void;
}

function Header({ username, avatarUrl, isRefreshing, onRefresh, onSignOut }: HeaderProps): JSX.Element {
  return (
    <div className="flex items-center justify-between px-3 py-2 border-b border-gh-border bg-gh-canvas-subtle">
      <div className="flex items-center gap-2">
        <img src={chrome.runtime.getURL('icons/heron-16.png')} width={16} height={16} alt="Heron" className="rounded-sm" />
        <span className="font-semibold text-sm text-gh-text">Heron</span>
      </div>
      {username !== undefined ? (
        <div className="flex items-center gap-2">
          <button
            onClick={onRefresh}
            disabled={isRefreshing === true}
            title="Refresh reviews"
            className="text-gh-text-muted hover:text-gh-text disabled:opacity-40 transition-colors p-1 rounded"
          >
            <RefreshIcon spinning={isRefreshing === true} />
          </button>
          <button
            title={`Signed in as ${username}`}
            onClick={onSignOut}
            className="flex items-center gap-1 text-xs text-gh-text-muted hover:text-gh-text transition-colors"
          >
            {avatarUrl !== undefined && avatarUrl.length > 0 && (
              <img src={avatarUrl} width={18} height={18} alt={username} className="rounded-full" />
            )}
            <span className="max-w-[80px] truncate">{username}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

function RefreshIcon({ spinning }: { spinning: boolean }): JSX.Element {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="currentColor"
      style={{ animation: spinning ? 'spin 1s linear infinite' : 'none' }}
    >
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      <path d="M8 2.5a5.487 5.487 0 0 0-4.131 1.869l1.204 1.204A.25.25 0 0 1 4.896 6H1.25A.25.25 0 0 1 1 5.75V2.104a.25.25 0 0 1 .427-.177l1.38 1.38A7.001 7.001 0 0 1 14.95 7.16a.75.75 0 0 1-1.49.178A5.501 5.501 0 0 0 8 2.5ZM1.705 8.005a.75.75 0 0 1 .834.656 5.501 5.501 0 0 0 9.592 2.97l-1.204-1.204a.25.25 0 0 1 .177-.427h3.646a.25.25 0 0 1 .25.25v3.646a.25.25 0 0 1-.427.177l-1.38-1.38A7.001 7.001 0 0 1 1.05 8.84a.75.75 0 0 1 .656-.834Z" />
    </svg>
  );
}
