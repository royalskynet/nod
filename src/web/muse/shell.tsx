import type { ReactNode } from 'react';
import { navigate } from '../lib/navigation';
import { musePrimaryNavItems, museSecondaryNavItems, museTabItems, type MuseNavItem } from './nav';

function active(path: string, itemPath: string) {
  return itemPath === '/' ? path === '/' : path === itemPath || path.startsWith(`${itemPath}/`);
}

function MuseNavButton({ item, path }: { item: MuseNavItem; path: string }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      data-testid={item.testid}
      className="muse-nav-button"
      aria-current={active(path, item.path) ? 'page' : undefined}
      onClick={() => navigate(item.path)}
    >
      <Icon size={20} />
      <span className="muse-nav-label">{item.label}</span>
    </button>
  );
}

export function MuseShell({
  center,
  panel,
  drawer,
  path,
}: {
  center: ReactNode;
  panel?: ReactNode;
  drawer?: ReactNode;
  path: string;
}) {
  return (
    <div data-testid="muse-shell" className="muse-shell">
      <nav data-testid="muse-nav" className="muse-nav" aria-label="Muse navigation">
        <div className="muse-nav-section">
          {musePrimaryNavItems.map((item) => (
            <MuseNavButton key={item.key} item={item} path={path} />
          ))}
        </div>
        <div className="muse-nav-section">
          {museSecondaryNavItems.map((item) => (
            <MuseNavButton key={item.key} item={item} path={path} />
          ))}
        </div>
      </nav>
      <div className="muse-main">
        {drawer ? (
          <aside data-testid="muse-drawer" className="muse-drawer">
            {drawer}
          </aside>
        ) : null}
        <div data-testid="muse-center" className="muse-center">
          {center}
        </div>
      </div>
      {panel ? (
        <aside data-testid="muse-panel" className="muse-panel">
          {panel}
        </aside>
      ) : null}
      <nav data-testid="muse-tabbar" className="muse-tabbar" aria-label="Muse tabs">
        {museTabItems.map((item) => (
          <MuseNavButton key={item.key} item={item} path={path} />
        ))}
      </nav>
    </div>
  );
}
