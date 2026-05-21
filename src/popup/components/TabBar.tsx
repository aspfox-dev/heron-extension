export type Tab = 'reviews' | 'settings';

interface TabBarProps {
  activeTab: Tab;
  onTabChange?: (tab: Tab) => void;
}

export function TabBar({ activeTab, onTabChange }: TabBarProps): JSX.Element {
  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'reviews', label: 'Reviews' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="flex border-b border-gh-border bg-gh-canvas px-3 gap-0">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onTabChange?.(tab.id)}
          className={[
            'px-3 py-2 text-xs font-medium border-b-2 transition-colors -mb-px',
            activeTab === tab.id
              ? 'border-gh-accent text-gh-accent'
              : 'border-transparent text-gh-text-muted hover:text-gh-text',
          ].join(' ')}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
