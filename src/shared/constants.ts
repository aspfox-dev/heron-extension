// ─── GitHub OAuth (Device Flow) ──────────────────────────────────────────────

// This is a public identifier, not a secret. Device flow does not use a
// client_secret — the flow is designed for clients that cannot keep a secret.
// Register your app at https://github.com/settings/developers (OAuth Apps).
// Leave "Authorization callback URL" blank; device flow doesn't use it.
export const GITHUB_CLIENT_ID = 'YOUR_GITHUB_OAUTH_APP_CLIENT_ID'; // TODO: replace before publishing

export const GITHUB_DEVICE_CODE_URL = 'https://github.com/login/device/code';
export const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
export const GITHUB_DEVICE_ACTIVATE_URL = 'https://github.com/login/device';
export const GITHUB_OAUTH_SCOPE = 'repo read:user';

/** Device-flow polling is capped at 15 minutes before we give up. */
export const OAUTH_POLL_TIMEOUT_MS = 15 * 60 * 1000;
/** GitHub's minimum polling interval (enforced server-side). */
export const OAUTH_MIN_POLL_INTERVAL_S = 5;

// ─── Storage defaults ────────────────────────────────────────────────────────

export const DEFAULT_REFRESH_INTERVAL_MINUTES = 5;

// ─── Alarms ──────────────────────────────────────────────────────────────────

export const ALARM_REFRESH_REVIEWS = 'heron:refresh-reviews';

// ─── Rate limiting ───────────────────────────────────────────────────────────

/** Warn (write to storage) when remaining API calls drops below this. */
export const RATE_LIMIT_WARN_THRESHOLD = 100;

// ─── Badge ───────────────────────────────────────────────────────────────────

/** GitHub's notification badge red — keep it consistent. */
export const BADGE_COLOR = '#da3633';

// ─── Message passing (background ↔ content ↔ popup) ─────────────────────────
// All messages use a discriminated union keyed on `type`.

export const MSG = {
  FETCH_PR_FILES: 'heron:fetch-pr-files',
  GET_CACHED_REVIEWS: 'heron:get-cached-reviews',
  START_OAUTH: 'heron:start-oauth',
  CANCEL_OAUTH: 'heron:cancel-oauth',
  REFRESH_REVIEWS: 'heron:refresh-reviews',
  SIGN_OUT: 'heron:sign-out',
  // Background → popup push events
  OAUTH_USER_CODE: 'heron:oauth-user-code',
  OAUTH_SUCCESS: 'heron:oauth-success',
  OAUTH_ERROR: 'heron:oauth-error',
  REVIEWS_UPDATED: 'heron:reviews-updated',
} as const;

export type MsgType = (typeof MSG)[keyof typeof MSG];

// ─── Typed message shapes ─────────────────────────────────────────────────────

export interface FetchPRFilesMsg {
  type: typeof MSG.FETCH_PR_FILES;
  owner: string;
  repo: string;
  prNumber: number;
}

export interface GetCachedReviewsMsg {
  type: typeof MSG.GET_CACHED_REVIEWS;
}

export interface StartOAuthMsg {
  type: typeof MSG.START_OAUTH;
}

export interface CancelOAuthMsg {
  type: typeof MSG.CANCEL_OAUTH;
}

export interface RefreshReviewsMsg {
  type: typeof MSG.REFRESH_REVIEWS;
}

export interface SignOutMsg {
  type: typeof MSG.SIGN_OUT;
}

export type ExtensionMessage =
  | FetchPRFilesMsg
  | GetCachedReviewsMsg
  | StartOAuthMsg
  | CancelOAuthMsg
  | RefreshReviewsMsg
  | SignOutMsg;

// ─── Typed response shapes ────────────────────────────────────────────────────

export interface OAuthUserCodePayload {
  userCode: string;
  verificationUri: string;
  expiresIn: number;
}

export interface OAuthSuccessPayload {
  username: string;
  avatarUrl: string;
}

export interface OAuthErrorPayload {
  reason: 'expired_token' | 'access_denied' | 'timeout' | 'unknown';
  message: string;
}
