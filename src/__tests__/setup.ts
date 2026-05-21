/**
 * Vitest global setup — runs before every test file.
 * Provides a chrome API mock that's minimal but correct enough for our tests.
 */

import { vi, beforeEach } from 'vitest';

// ─── chrome.storage mock ──────────────────────────────────────────────────────

const storageData: Record<string, unknown> = {};
const changeListeners: Array<(changes: Record<string, { newValue: unknown; oldValue?: unknown }>) => void> = [];

const storageMock = {
  local: {
    get: vi.fn((keys: string | string[] | Record<string, unknown>, callback?: (result: Record<string, unknown>) => void) => {
      const keyList = Array.isArray(keys)
        ? keys
        : typeof keys === 'string'
          ? [keys]
          : Object.keys(keys);
      const result: Record<string, unknown> = {};
      for (const k of keyList) result[k] = storageData[k];
      if (callback !== undefined) {
        callback(result);
        return undefined;
      }
      return Promise.resolve(result);
    }),
    set: vi.fn((items: Record<string, unknown>, callback?: () => void) => {
      const changes: Record<string, { newValue: unknown; oldValue?: unknown }> = {};
      for (const [k, v] of Object.entries(items)) {
        changes[k] = { newValue: v, oldValue: storageData[k] };
        storageData[k] = v;
      }
      for (const listener of changeListeners) listener(changes);
      if (callback !== undefined) {
        callback();
        return undefined;
      }
      return Promise.resolve();
    }),
    remove: vi.fn((keys: string | string[], callback?: () => void) => {
      const keyList = Array.isArray(keys) ? keys : [keys];
      for (const k of keyList) delete storageData[k];
      if (callback !== undefined) {
        callback();
        return undefined;
      }
      return Promise.resolve();
    }),
    clear: vi.fn((callback?: () => void) => {
      for (const k of Object.keys(storageData)) delete storageData[k];
      if (callback !== undefined) {
        callback();
        return undefined;
      }
      return Promise.resolve();
    }),
    onChanged: {
      addListener: vi.fn((listener: (changes: Record<string, unknown>) => void) => {
        changeListeners.push(listener as typeof changeListeners[number]);
      }),
      removeListener: vi.fn((listener: (changes: Record<string, unknown>) => void) => {
        const idx = changeListeners.indexOf(listener as typeof changeListeners[number]);
        if (idx !== -1) changeListeners.splice(idx, 1);
      }),
    },
  },
};

// ─── chrome.runtime mock ──────────────────────────────────────────────────────

const runtimeMock = {
  sendMessage: vi.fn(),
  onMessage: {
    addListener: vi.fn(),
    removeListener: vi.fn(),
  },
  lastError: undefined as chrome.runtime.LastError | undefined,
};

// ─── Attach to global ─────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
(globalThis as any).chrome = {
  storage: storageMock,
  runtime: runtimeMock,
  action: {
    setBadgeText: vi.fn().mockResolvedValue(undefined),
    setBadgeBackgroundColor: vi.fn().mockResolvedValue(undefined),
  },
  alarms: {
    create: vi.fn(),
    clear: vi.fn().mockResolvedValue(true),
    get: vi.fn(),
    onAlarm: { addListener: vi.fn() },
  },
  tabs: {
    create: vi.fn().mockResolvedValue({ id: 1 }),
    remove: vi.fn().mockResolvedValue(undefined),
  },
};

// Reset storage between tests
beforeEach(() => {
  for (const k of Object.keys(storageData)) delete storageData[k];
  vi.clearAllMocks();
});
