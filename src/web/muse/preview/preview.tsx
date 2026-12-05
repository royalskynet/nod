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
      {config.path === '/settings' ? <MuseSettingsModal open onClose={() => {}} /> : null}
    </>,
  );
});
measure();
