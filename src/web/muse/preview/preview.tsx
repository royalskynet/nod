import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { MuseSettingsModal } from '../settings/settings-modal';
import { MuseShell } from '../shell';
import { MuseCenter, MuseDrawer, MusePanel } from '../wiring';
import '../../styles.css';
import '../tokens.css';

function measure() {
  const measurements = Array.from(
    document.querySelectorAll<HTMLElement>('[data-testid^="muse-"]'),
  ).map((element) => {
    const testid = element.dataset.testid;
    if (!testid) throw new Error('Measured element is missing data-testid.');
    const rect = element.getBoundingClientRect();
    return {
      testid,
      rect: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      },
      background: getComputedStyle(element).backgroundColor,
    };
  });
  const output = document.getElementById('muse-measure');
  if (!output) throw new Error('Missing #muse-measure.');
  output.textContent = JSON.stringify(measurements);
  document.body.dataset.museMeasured = '1';
}

function screenConfig(screen: string | null) {
  if (screen === 'sidechat') return { path: '/', panel: true, drawer: true };
  if (screen === 'feed') return { path: '/feed', panel: false, drawer: false };
  if (screen === 'goals') return { path: '/goals', panel: false, drawer: false };
  if (screen === 'library' || screen === 'library_mobile')
    return { path: '/library', panel: false, drawer: false };
  if (screen === 'settings') return { path: '/settings', panel: false, drawer: false };
  return { path: '/', panel: true, drawer: false };
}

const libraryCategories = (
  <div
    data-testid="muse-empty-library-categories"
    className="muse-library-categories"
    aria-label="Library categories"
  >
    <input
      type="search"
      className="muse-library-category-search"
      aria-label="Search library"
      placeholder="Search library"
      disabled
    />
    {['Files', 'Spaces', 'Documents', 'Media', 'Images', 'Videos', 'Podcast', 'System files'].map(
      (label) => (
        <button type="button" className="muse-library-category" key={label} disabled>
          {label}
        </button>
      ),
    )}
  </div>
);

const libraryControls = (
  <div className="muse-library-control-bar">
    <button type="button" disabled>
      Select
    </button>
    <button type="button" disabled>
      Sort: Recent
    </button>
    <button type="button" className="muse-library-create" disabled>
      Create space
    </button>
  </div>
);

const libraryContent = (
  <div className="muse-library-spaces" aria-labelledby="muse-library-spaces-title">
    <div className="muse-library-space-header">
      <h1 id="muse-library-spaces-title">Spaces</h1>
      <span>Recent</span>
    </div>
    <div className="muse-library-space-card">
      <p>No spaces yet.</p>
      <p>Spaces you create will show up here.</p>
    </div>
  </div>
);

const settingsExtraCategories = [
  { key: 'browser', label: 'Browser' },
  { key: 'vault', label: 'Vault' },
  { key: 'permissions', label: 'Permissions' },
  { key: 'channels', label: 'Channels' },
  { key: 'devices', label: 'Devices' },
  { key: 'dataControls', label: 'Data controls' },
  { key: 'voiceAvatar', label: 'Voice & avatar' },
  { key: 'support', label: 'Help & support' },
  { key: 'legal', label: 'Legal' },
  { key: 'signOut', label: 'Sign out' },
];

const settingsGeneral = (
  <>
    <section className="muse-settings-general-slot" aria-labelledby="muse-preview-meta-account">
      <div>
        <h3 id="muse-preview-meta-account">Meta account</h3>
        <p>Password, account security, and personal details.</p>
      </div>
      <button type="button" disabled>
        Open
      </button>
    </section>
    <section className="muse-settings-general-slot" aria-labelledby="muse-preview-usage">
      <div>
        <h3 id="muse-preview-usage">Usage</h3>
        <p>Plan usage and reset dates appear here.</p>
      </div>
    </section>
    <section className="muse-settings-general-slot" aria-labelledby="muse-preview-upgrade">
      <div>
        <h3 id="muse-preview-upgrade">Upgrade</h3>
        <p>Plan upgrade options appear here.</p>
      </div>
      <button type="button" disabled>
        Upgrade
      </button>
    </section>
    <section className="muse-settings-general-slot" aria-labelledby="muse-preview-invite">
      <div>
        <h3 id="muse-preview-invite">Redeem invite code</h3>
        <p>Enter an invitation code to activate it.</p>
      </div>
      <button type="button" disabled>
        Redeem
      </button>
    </section>
    <section className="muse-settings-general-slot" aria-labelledby="muse-preview-language">
      <div>
        <h3 id="muse-preview-language">Language</h3>
        <p>Choose the display language.</p>
      </div>
      <button type="button" disabled>
        System
      </button>
    </section>
    <section className="muse-settings-general-slot" aria-labelledby="muse-preview-appearance">
      <div>
        <h3 id="muse-preview-appearance">Appearance</h3>
        <p>Choose the interface theme.</p>
      </div>
      <button type="button" disabled>
        System
      </button>
    </section>
  </>
);

const config = screenConfig(new URLSearchParams(location.search).get('screen'));
const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root.');
const root = createRoot(rootElement);
flushSync(() => {
  root.render(
    <>
      <MuseShell
        path={config.path}
        center={
          <MuseCenter
            path={config.path}
            chat={null}
            workspaceMain={null}
            feedCards={[
              {
                id: 'preview-feed-structure',
                title: 'Feed',
                summary: 'Updates and suggested actions appear here.',
                time: 'Now',
              },
            ]}
            goalRows={[
              {
                id: 'preview-goal-structure',
                title: 'Goal',
                detail: 'Progress and next steps appear here.',
              },
            ]}
            libraryCategories={libraryCategories}
            libraryControls={libraryControls}
            libraryContent={libraryContent}
          />
        }
        panel={config.panel ? <MusePanel /> : undefined}
        drawer={config.drawer ? <MuseDrawer /> : undefined}
      />
      {config.path === '/settings' ? (
        <MuseSettingsModal
          open
          onClose={() => {}}
          general={settingsGeneral}
          extraCategories={settingsExtraCategories}
        />
      ) : null}
    </>,
  );
});
measure();
