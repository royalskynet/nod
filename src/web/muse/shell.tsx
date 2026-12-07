import { useEffect, useState, type ReactNode } from 'react';
import { navigate } from '../lib/navigation';
import { MuseNavDrawer } from './app-chrome/nav-drawer';
import { MuseTopBar, type MuseTopAction } from './app-chrome/top-bar';
import {
  museLayout,
  museVariant,
  setMuseLayout,
  setMuseVariant,
  type MuseLayout,
  type MuseVariant,
} from './layout';
import { musePrimaryNavItems, museSecondaryNavItems, type MuseNavItem } from './nav';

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
  name = 'Nod',
  avatar,
  onTopAction,
}: {
  center: ReactNode;
  panel?: ReactNode;
  drawer?: ReactNode;
  path: string;
  name?: string;
  avatar?: string;
  onTopAction?: (kind: MuseTopAction) => void;
}) {
  const [layout, setLayout] = useState(museLayout);
  const [variant, setVariant] = useState(museVariant);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    setMenuOpen(false);
  }, [path]);
  const [cssReady, setCssReady] = useState(false);
  const [cssError, setCssError] = useState<unknown>();
  useEffect(() => {
    if (!import.meta.env) {
      setCssReady(true);
      return;
    }
    let cancelled = false;
    void Promise.all([import('./layout.css'), import('./app-chrome/app-chrome.css')]).then(
      () => {
        if (!cancelled) setCssReady(true);
      },
      (error) => {
        if (!cancelled) setCssError(error);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);
  const chooseLayout = (next: MuseLayout) => {
    setMuseLayout(next);
    setLayout(next);
    setMenuOpen(false);
  };
  const choosePhone = () => chooseLayout('phone');
  const chooseVariant = (next: MuseVariant) => {
    setMuseVariant(next);
    setVariant(next);
    setMenuOpen(false);
  };

  if (cssError) throw cssError;
  if (!cssReady) return null;

  return (
    <div
      data-testid="muse-frame"
      className="muse-frame"
      data-layout={layout}
      data-variant={variant}
    >
      {variant === 'app' ? (
        <MuseNavDrawer
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          layout={layout}
          onLayout={chooseLayout}
          onVariant={chooseVariant}
        >
          {drawer}
        </MuseNavDrawer>
      ) : null}
      <div data-testid="muse-shell" className="muse-shell">
        <nav data-testid="muse-nav" className="muse-nav" aria-label="Muse 導覽">
          <div className="muse-nav-section">
            {musePrimaryNavItems.map((item) => (
              <MuseNavButton key={item.key} item={item} path={path} />
            ))}
          </div>
          <div className="muse-nav-section">
            {museSecondaryNavItems.map((item) => (
              <MuseNavButton key={item.key} item={item} path={path} />
            ))}
            <button
              type="button"
              data-testid="muse-layout-toggle"
              className="muse-nav-button"
              onClick={choosePhone}
            >
              手機版面
            </button>
          </div>
        </nav>
        {variant === 'app' ? (
          <MuseTopBar
            path={path}
            name={name}
            avatar={avatar}
            menuOpen={menuOpen}
            onMenu={() => setMenuOpen((open) => !open)}
            onAction={onTopAction}
          />
        ) : null}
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
      </div>
    </div>
  );
}
