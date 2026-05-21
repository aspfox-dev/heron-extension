import type { PendingReview, ReviewTemplate } from '@/api/types';
import { DEFAULT_REFRESH_INTERVAL_MINUTES } from '@/shared/constants';

// ─── Schema ───────────────────────────────────────────────────────────────────

export interface StorageSchema {
  githubToken: string | null;
  githubUsername: string | null;
  githubAvatarUrl: string | null;
  licenseKey: string | null;
  licenseStatus: 'free' | 'pro' | 'invalid' | null;
  licenseEmail: string | null;
  refreshIntervalMinutes: number;
  defaultTaskFormat: 'markdown' | 'notion' | 'linear';
  hoverCardsEnabled: boolean;
  badgeEnabled: boolean;
  templates: ReviewTemplate[];
  cachedReviews: {
    data: PendingReview[];
    fetchedAt: number;
  } | null;
  rateLimitWarning: {
    remaining: number;
    resetAt: number;
    warnedAt: number;
  } | null;
  // Persisted during the OAuth device flow so the popup can restore the
  // "enter this code" screen if it gets closed and reopened mid-flow.
  oauthPending: {
    userCode: string;
    verificationUri: string;
    expiresAt: number; // ms timestamp — Date.now() + expires_in * 1000
  } | null;
}

// ─── Defaults ────────────────────────────────────────────────────────────────

const DEFAULTS: StorageSchema = {
  githubToken: null,
  githubUsername: null,
  githubAvatarUrl: null,
  licenseKey: null,
  licenseStatus: null,
  licenseEmail: null,
  refreshIntervalMinutes: DEFAULT_REFRESH_INTERVAL_MINUTES,
  defaultTaskFormat: 'markdown',
  hoverCardsEnabled: true,
  badgeEnabled: true,
  templates: [],
  cachedReviews: null,
  rateLimitWarning: null,
  oauthPending: null,
};

// ─── Typed accessors ─────────────────────────────────────────────────────────

/**
 * Reads a single key from chrome.storage.local.
 * Falls back to the schema default if the key has never been written.
 */
export async function get<K extends keyof StorageSchema>(key: K): Promise<StorageSchema[K]> {
  const result = await chrome.storage.local.get(key);
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (result[key] === undefined) {
    return DEFAULTS[key];
  }
  return result[key] as StorageSchema[K];
}

/**
 * Writes a single key to chrome.storage.local.
 * The type system ensures the value matches the schema for that key.
 */
export async function set<K extends keyof StorageSchema>(
  key: K,
  value: StorageSchema[K],
): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}

/**
 * Reads multiple keys in a single storage call.
 * Returns a partial object with only the requested keys.
 */
export async function getMany<K extends keyof StorageSchema>(
  keys: K[],
): Promise<Pick<StorageSchema, K>> {
  const result = await chrome.storage.local.get(keys);
  const out = {} as Pick<StorageSchema, K>;
  for (const key of keys) {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    out[key] = result[key] !== undefined ? (result[key] as StorageSchema[K]) : DEFAULTS[key];
  }
  return out;
}

/**
 * Removes a key from storage (resets it to its default on next read).
 */
export async function remove(key: keyof StorageSchema): Promise<void> {
  await chrome.storage.local.remove(key);
}

/**
 * Clears all extension storage. Used on sign-out.
 */
export async function clearAll(): Promise<void> {
  await chrome.storage.local.clear();
}

/**
 * Subscribes to changes on a specific key.
 * Returns an unsubscribe function.
 */
export function onChange<K extends keyof StorageSchema>(
  key: K,
  callback: (newValue: StorageSchema[K], oldValue: StorageSchema[K] | undefined) => void,
): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>): void => {
    if (Object.prototype.hasOwnProperty.call(changes, key)) {
      callback(
        changes[key].newValue as StorageSchema[K],
        changes[key].oldValue as StorageSchema[K] | undefined,
      );
    }
  };
  chrome.storage.local.onChanged.addListener(listener);
  return () => chrome.storage.local.onChanged.removeListener(listener);
}
