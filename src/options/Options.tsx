import { useEffect, useState } from 'react';
import type { StorageSchema } from '@/storage';

type TaskFormat = StorageSchema['defaultTaskFormat'];

interface SettingsState {
  refreshIntervalMinutes: number;
  defaultTaskFormat: TaskFormat;
  hoverCardsEnabled: boolean;
  badgeEnabled: boolean;
}

const DEFAULTS: SettingsState = {
  refreshIntervalMinutes: 5,
  defaultTaskFormat: 'markdown',
  hoverCardsEnabled: true,
  badgeEnabled: true,
};

export function Options(): JSX.Element {
  const [settings, setSettings] = useState<SettingsState>(DEFAULTS);
  const [saved, setSaved] = useState(false);
  const [username, setUsername] = useState<string | null>(null);

  useEffect(() => {
    chrome.storage.local.get(
      [...Object.keys(DEFAULTS), 'githubUsername'],
      (result: Record<string, unknown>) => {
        setSettings({
          refreshIntervalMinutes:
            (result['refreshIntervalMinutes'] as number | undefined) ?? DEFAULTS.refreshIntervalMinutes,
          defaultTaskFormat:
            (result['defaultTaskFormat'] as TaskFormat | undefined) ?? DEFAULTS.defaultTaskFormat,
          hoverCardsEnabled:
            (result['hoverCardsEnabled'] as boolean | undefined) ?? DEFAULTS.hoverCardsEnabled,
          badgeEnabled: (result['badgeEnabled'] as boolean | undefined) ?? DEFAULTS.badgeEnabled,
        });
        setUsername((result['githubUsername'] as string | null | undefined) ?? null);
      },
    );
  }, []);

  function save(): void {
    chrome.storage.local.set(settings, () => {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    });
  }

  function update<K extends keyof SettingsState>(key: K, value: SettingsState[K]): void {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <div className="min-h-screen bg-gh-canvas text-gh-text" style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' }}>
      <div className="max-w-xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <img src={chrome.runtime.getURL('icons/heron-48.png')} width={32} height={32} alt="Heron" className="rounded" />
          <div>
            <h1 className="text-base font-semibold text-gh-text">Heron Settings</h1>
            {username !== null && (
              <p className="text-xs text-gh-text-muted">Signed in as {username}</p>
            )}
          </div>
        </div>

        <div className="space-y-6">
          {/* Refresh interval */}
          <SettingRow
            label="Refresh interval"
            description="How often to check for new review requests in the background"
          >
            <select
              value={settings.refreshIntervalMinutes}
              onChange={(e) => update('refreshIntervalMinutes', parseInt(e.target.value, 10))}
              className="bg-gh-canvas-subtle border border-gh-border rounded px-2 py-1 text-sm text-gh-text focus:outline-none focus:border-gh-accent"
            >
              <option value={1}>Every minute</option>
              <option value={5}>Every 5 minutes</option>
              <option value={15}>Every 15 minutes</option>
              <option value={30}>Every 30 minutes</option>
              <option value={60}>Every hour</option>
            </select>
          </SettingRow>

          {/* Task format */}
          <SettingRow
            label="Copy-as-task format"
            description='Format used by the "Copy as task" button on issue pages'
          >
            <select
              value={settings.defaultTaskFormat}
              onChange={(e) => update('defaultTaskFormat', e.target.value as TaskFormat)}
              className="bg-gh-canvas-subtle border border-gh-border rounded px-2 py-1 text-sm text-gh-text focus:outline-none focus:border-gh-accent"
            >
              <option value="markdown">Markdown</option>
              <option value="notion">Notion</option>
              <option value="linear">Linear</option>
            </select>
          </SettingRow>

          {/* Hover cards */}
          <SettingRow
            label="Diff preview hover cards"
            description="Show file change summaries when hovering PR file links"
          >
            <Toggle
              checked={settings.hoverCardsEnabled}
              onChange={(v) => update('hoverCardsEnabled', v)}
            />
          </SettingRow>

          {/* Badge */}
          <SettingRow
            label="Extension badge"
            description="Show the pending review count on the toolbar icon"
          >
            <Toggle
              checked={settings.badgeEnabled}
              onChange={(v) => update('badgeEnabled', v)}
            />
          </SettingRow>
        </div>

        {/* Save */}
        <div className="mt-8 flex items-center gap-3">
          <button
            onClick={save}
            className="bg-gh-accent hover:bg-blue-400 text-white font-medium text-sm py-1.5 px-4 rounded-md transition-colors"
          >
            Save settings
          </button>
          {saved && <span className="text-xs text-gh-success">Saved</span>}
        </div>

        <p className="mt-8 text-xs text-gh-text-muted">
          Heron v0.1.0 ·{' '}
          <a href="https://github.com/your-org/heron-extension" className="text-gh-accent hover:underline" target="_blank" rel="noreferrer">
            Source on GitHub
          </a>
        </p>
      </div>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface SettingRowProps {
  label: string;
  description: string;
  children: React.ReactNode;
}

function SettingRow({ label, description, children }: SettingRowProps): JSX.Element {
  return (
    <div className="flex items-start justify-between gap-6 py-4 border-b border-gh-border/40">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gh-text">{label}</p>
        <p className="text-xs text-gh-text-muted mt-0.5">{description}</p>
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  );
}

interface ToggleProps {
  checked: boolean;
  onChange: (value: boolean) => void;
}

function Toggle({ checked, onChange }: ToggleProps): JSX.Element {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={[
        'relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent',
        'transition-colors duration-200 ease-in-out focus:outline-none',
        checked ? 'bg-gh-accent' : 'bg-gh-border',
      ].join(' ')}
    >
      <span
        className={[
          'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow',
          'ring-0 transition duration-200 ease-in-out',
          checked ? 'translate-x-4' : 'translate-x-0',
        ].join(' ')}
      />
    </button>
  );
}
