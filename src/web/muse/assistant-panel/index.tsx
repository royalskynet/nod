import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import './assistant-panel.css';

const tabs = [
  { id: 'activity', label: '活動' },
  { id: 'approved-tools', label: '已核准的工具' },
  { id: 'identity', label: '身分' },
] as const;

type MuseAssistantTab = (typeof tabs)[number]['id'];

function initials(name: string) {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('');
  return letters.toUpperCase() || '?';
}

const emptyUpcoming = (
  <section aria-label="即將到來">
    <h2>即將到來</h2>
    <p>沒有排程任務。</p>
  </section>
);

const emptyActivity = (
  <section aria-label="活動">
    <h2>活動</h2>
    <div data-testid="muse-empty-status" className="muse-assistant-empty">
      還沒有項目。
    </div>
  </section>
);

export function MuseAssistantPanel({
  name,
  status,
  upcoming,
  activity,
  computer,
}: {
  name: string;
  status?: string;
  upcoming?: ReactNode;
  activity?: ReactNode;
  computer?: ReactNode;
}) {
  const [selected, setSelected] = useState<MuseAssistantTab>('activity');
  const baseId = useId();

  function moveTab(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const current = tabs.findIndex((tab) => tab.id === selected);
    const next =
      event.key === 'ArrowRight'
        ? (current + 1) % tabs.length
        : (current + tabs.length - 1) % tabs.length;
    setSelected(tabs[next].id);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  return (
    <section className="muse-assistant-panel" aria-label={`${name}助理面板`}>
      <header data-testid="muse-assistant-avatar" className="muse-assistant-header">
        <span className="muse-assistant-avatar-mark" aria-hidden="true">
          {initials(name)}
        </span>
        <span className="muse-assistant-heading">
          <span className="muse-assistant-name">{name}</span>
          <span className="muse-assistant-status">{status ?? '狀態無法取得'}</span>
        </span>
        <button type="button" aria-label={`編輯 ${name}`} disabled>
          編輯
        </button>
      </header>
      <div
        data-testid="muse-assistant-tabs"
        className="muse-assistant-tabs"
        role="tablist"
        aria-label="助理詳細資訊"
        onKeyDown={moveTab}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={`${baseId}-${tab.id}-tab`}
            type="button"
            role="tab"
            aria-selected={selected === tab.id}
            aria-controls={`${baseId}-${tab.id}-panel`}
            tabIndex={selected === tab.id ? 0 : -1}
            className="muse-assistant-tab"
            onClick={() => setSelected(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="muse-assistant-panels">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            id={`${baseId}-${tab.id}-panel`}
            role="tabpanel"
            aria-labelledby={`${baseId}-${tab.id}-tab`}
            hidden={selected !== tab.id}
            className="muse-assistant-tabpanel"
          >
            {tab.id === 'activity' ? (
              <>
                {upcoming !== null && (
                  <div data-testid="muse-schedule-run" className="muse-assistant-section">
                    {upcoming === undefined ? emptyUpcoming : upcoming}
                  </div>
                )}
                {activity !== null && (
                  <div data-testid="muse-vault-activity" className="muse-assistant-section">
                    {activity === undefined ? emptyActivity : activity}
                  </div>
                )}
                {computer != null && (
                  <div data-testid="muse-browser-screen" className="muse-assistant-section">
                    {computer}
                  </div>
                )}
                {upcoming === null && activity === null && (
                  <div data-testid="muse-empty-status" className="muse-assistant-empty">
                    還沒有項目。
                  </div>
                )}
              </>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
