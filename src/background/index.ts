import { GitHubClient, createClientFromStorage } from '@/api/github';
import { GitHubApiError } from '@/api/types';
import * as storage from '@/storage';
import {
  ALARM_REFRESH_REVIEWS,
  BADGE_COLOR,
  GITHUB_CLIENT_ID,
  GITHUB_DEVICE_ACTIVATE_URL,
  GITHUB_DEVICE_CODE_URL,
  GITHUB_OAUTH_SCOPE,
  GITHUB_TOKEN_URL,
  MSG,
  OAUTH_MIN_POLL_INTERVAL_S,
  OAUTH_POLL_TIMEOUT_MS,
  type ExtensionMessage,
  type FetchPRFilesMsg,
  type OAuthErrorPayload,
  type OAuthSuccessPayload,
  type OAuthUserCodePayload,
} from '@/shared/constants';
import { sleep } from '@/shared/utils';

// ─── Badge ────────────────────────────────────────────────────────────────────

async function updateBadge(count: number): Promise<void> {
  const enabled = await storage.get('badgeEnabled');
  if (!enabled) {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }
  await chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
  await chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
}

// ─── Review refresh ───────────────────────────────────────────────────────────

async function refreshReviews(): Promise<void> {
  const client = await createClientFromStorage();
  if (client === null) return;

  try {
    const reviews = await client.getPendingReviews({ force: true });
    await updateBadge(reviews.length);
    // Notify any open popup that data changed
    chrome.runtime
      .sendMessage({ type: MSG.REVIEWS_UPDATED, count: reviews.length })
      .catch(() => {
        // Popup not open — this is normal, suppress the "no receiver" error
      });
  } catch (err) {
    if (err instanceof GitHubApiError && err.kind === 'unauthorized') {
      // Token is no longer valid — clear it so the popup shows the sign-in screen
      await storage.set('githubToken', null);
      await storage.set('githubUsername', null);
      await updateBadge(0);
    }
    // Other errors (rate limit, network) are transient — we'll retry on the
    // next alarm fire rather than clearing state.
  }
}

async function scheduleAlarm(): Promise<void> {
  const intervalMinutes = await storage.get('refreshIntervalMinutes');
  await chrome.alarms.clear(ALARM_REFRESH_REVIEWS);
  chrome.alarms.create(ALARM_REFRESH_REVIEWS, {
    delayInMinutes: intervalMinutes,
    periodInMinutes: intervalMinutes,
  });
}

// ─── OAuth Device Flow ────────────────────────────────────────────────────────

interface DeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

interface AccessTokenResponse {
  access_token?: string;
  token_type?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}

/** Tracks the in-flight OAuth poll so CANCEL_OAUTH can stop it. */
let oauthAbortController: AbortController | null = null;

/**
 * MV3 service workers are killed after ~30 s of inactivity. During the OAuth
 * polling loop our only async work is sleeping + fetch, but Chrome doesn't
 * always count those. A periodic no-op storage read keeps the SW registered
 * as active so it isn't evicted mid-poll.
 */
let oauthKeepAliveTimer: ReturnType<typeof setInterval> | null = null;

function startKeepAlive(): void {
  if (oauthKeepAliveTimer !== null) return;
  oauthKeepAliveTimer = setInterval(() => {
    // Storage access is cheap and reliably resets Chrome's idle timer
    chrome.storage.local.get('githubToken', () => {});
  }, 20_000);
}

function stopKeepAlive(): void {
  if (oauthKeepAliveTimer === null) return;
  clearInterval(oauthKeepAliveTimer);
  oauthKeepAliveTimer = null;
}

async function startOAuthFlow(): Promise<void> {
  // Cancel any existing flow first
  oauthAbortController?.abort();
  oauthAbortController = new AbortController();
  const signal = oauthAbortController.signal;

  // Step 1: Request a device code
  let deviceResponse: DeviceCodeResponse;
  try {
    const res = await fetch(GITHUB_DEVICE_CODE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        client_id: GITHUB_CLIENT_ID,
        scope: GITHUB_OAUTH_SCOPE,
      }).toString(),
    });
    deviceResponse = (await res.json()) as DeviceCodeResponse;
  } catch (err) {
    broadcastOAuthError({
      reason: 'unknown',
      message: `Failed to start OAuth: ${err instanceof Error ? err.message : String(err)}`,
    });
    return;
  }

  const { device_code, user_code, verification_uri, expires_in, interval } = deviceResponse;

  // Step 2: Persist the pending code BEFORE opening the GitHub tab.
  // Opening a new tab causes Chrome to close the popup, wiping all React
  // state. Writing to storage first means the popup can restore the
  // "enter this code" screen when it's reopened.
  await storage.set('oauthPending', {
    userCode: user_code,
    verificationUri: verification_uri,
    expiresAt: Date.now() + expires_in * 1000,
  });
  await storage.set('githubToken', null); // clear any stale token

  // Tell the popup to update if it's still open
  const userCodePayload: OAuthUserCodePayload = {
    userCode: user_code,
    verificationUri: verification_uri,
    expiresIn: expires_in,
  };
  chrome.runtime.sendMessage({ type: MSG.OAUTH_USER_CODE, payload: userCodePayload }).catch(() => {
    // Popup is closed — it will read oauthPending from storage on next open
  });

  // Step 3: Open the device activation page (this closes the popup)
  const tab = await chrome.tabs.create({ url: GITHUB_DEVICE_ACTIVATE_URL });

  // Step 4: Poll for the access token
  startKeepAlive();
  let pollIntervalS = Math.max(interval, OAUTH_MIN_POLL_INTERVAL_S);
  const deadline = Date.now() + OAUTH_POLL_TIMEOUT_MS;

  const cleanup = (): void => {
    oauthAbortController = null;
    stopKeepAlive();
    storage.set('oauthPending', null).catch(() => {});
    if (tab.id !== undefined) {
      chrome.tabs.remove(tab.id).catch(() => {
        // Tab may already be closed
      });
    }
  };

  while (Date.now() < deadline) {
    await sleep(pollIntervalS * 1000);

    if (signal.aborted) return; // CANCEL_OAUTH was received

    let tokenResponse: AccessTokenResponse;
    try {
      const res = await fetch(GITHUB_TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: new URLSearchParams({
          client_id: GITHUB_CLIENT_ID,
          device_code,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        }).toString(),
      });
      tokenResponse = (await res.json()) as AccessTokenResponse;
    } catch {
      // Network blip — retry on the next interval
      continue;
    }

    if (signal.aborted) return;

    if (tokenResponse.error !== undefined) {
      switch (tokenResponse.error) {
        case 'authorization_pending':
          // Expected — user hasn't approved yet
          break;
        case 'slow_down':
          // GitHub wants us to back off
          pollIntervalS += 5;
          break;
        case 'expired_token':
          cleanup();
          broadcastOAuthError({ reason: 'expired_token', message: 'The device code expired.' });
          return;
        case 'access_denied':
          cleanup();
          broadcastOAuthError({ reason: 'access_denied', message: 'Access was denied.' });
          return;
        default:
          cleanup();
          broadcastOAuthError({
            reason: 'unknown',
            message: tokenResponse.error_description ?? tokenResponse.error,
          });
          return;
      }
      continue;
    }

    if (tokenResponse.access_token !== undefined) {
      // Success — validate and store the token
      const client = new GitHubClient(tokenResponse.access_token);
      let username: string;
      let avatarUrl: string;
      try {
        const validated = await client.validateToken();
        username = validated.username;
        avatarUrl = validated.avatarUrl;
      } catch {
        cleanup();
        broadcastOAuthError({ reason: 'unknown', message: 'Token validation failed.' });
        return;
      }

      await storage.set('githubToken', tokenResponse.access_token);
      await storage.set('githubUsername', username);
      await storage.set('githubAvatarUrl', avatarUrl);

      cleanup();

      const successPayload: OAuthSuccessPayload = { username, avatarUrl };
      chrome.runtime
        .sendMessage({ type: MSG.OAUTH_SUCCESS, payload: successPayload })
        .catch(() => {});

      // Kick off the first review fetch and schedule recurring alarm
      await refreshReviews();
      await scheduleAlarm();
      return;
    }
  }

  // Deadline passed without completing auth
  cleanup();
  broadcastOAuthError({ reason: 'timeout', message: 'Authentication timed out (15 minutes).' });
}

function broadcastOAuthError(payload: OAuthErrorPayload): void {
  chrome.runtime.sendMessage({ type: MSG.OAUTH_ERROR, payload }).catch(() => {});
}

// ─── Message handlers ─────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener(
  (
    message: ExtensionMessage,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: unknown) => void,
  ) => {
    switch (message.type) {
      case MSG.START_OAUTH: {
        startOAuthFlow().catch(console.error);
        sendResponse({ ok: true });
        return false;
      }

      case MSG.CANCEL_OAUTH: {
        oauthAbortController?.abort();
        oauthAbortController = null;
        storage.set('oauthPending', null).catch(() => {});
        sendResponse({ ok: true });
        return false;
      }

      case MSG.REFRESH_REVIEWS: {
        refreshReviews()
          .then(() => sendResponse({ ok: true }))
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: String(err) });
          });
        return true; // async response
      }

      case MSG.GET_CACHED_REVIEWS: {
        storage
          .get('cachedReviews')
          .then((cached) => sendResponse({ ok: true, data: cached }))
          .catch((err: unknown) => sendResponse({ ok: false, error: String(err) }));
        return true;
      }

      case MSG.FETCH_PR_FILES: {
        const { owner, repo, prNumber } = message as FetchPRFilesMsg;
        createClientFromStorage()
          .then((client) => {
            if (client === null) {
              sendResponse({ ok: false, error: 'not_authenticated' });
              return;
            }
            return client.getPRFiles(owner, repo, prNumber).then((files) => {
              sendResponse({ ok: true, data: files });
            });
          })
          .catch((err: unknown) => sendResponse({ ok: false, error: String(err) }));
        return true;
      }

      case MSG.SIGN_OUT: {
        oauthAbortController?.abort();
        oauthAbortController = null;
        Promise.all([
          storage.clearAll(),
          chrome.alarms.clear(ALARM_REFRESH_REVIEWS),
          updateBadge(0),
        ])
          .then(() => sendResponse({ ok: true }))
          .catch((err: unknown) => sendResponse({ ok: false, error: String(err) }));
        return true;
      }

      default: {
        // TypeScript's control flow knows this is unreachable if all
        // message types are handled. If you add a new type and forget to
        // handle it, the assertNever import will surface it at compile time.
        sendResponse({ ok: false, error: 'unknown_message_type' });
        return false;
      }
    }
  },
);

// ─── Alarm listener ───────────────────────────────────────────────────────────

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_REFRESH_REVIEWS) {
    refreshReviews().catch(console.error);
  }
});

// ─── Extension lifecycle ──────────────────────────────────────────────────────

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install' || details.reason === 'update') {
    const token = await storage.get('githubToken');
    if (token !== null) {
      await refreshReviews();
      await scheduleAlarm();
    }
  }
});

// Re-establish the alarm when the service worker restarts (it can be terminated
// by Chrome and restarted without onInstalled firing).
chrome.runtime.onStartup.addListener(() => {
  storage
    .get('githubToken')
    .then(async (token) => {
      if (token !== null) {
        await refreshReviews();
        await scheduleAlarm();
      }
    })
    .catch(console.error);
});

// Also restore alarm on service worker wake if the alarm is missing
// (handles Chrome killing the SW mid-session).
chrome.alarms.get(ALARM_REFRESH_REVIEWS, (alarm) => {
  if (alarm === undefined) {
    storage
      .get('githubToken')
      .then(async (token) => {
        if (token !== null) await scheduleAlarm();
      })
      .catch(console.error);
  }
});
