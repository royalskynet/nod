import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { navigate } from '../lib/navigation';
import { useMuseData, type MuseLoad } from './data';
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
import { MuseMoreSheet } from './menu/more-sheet';
import {
  museAppTabItems,
  musePrimaryNavItems,
  museSecondaryNavItems,
  museTabItems,
  type MuseNavItem,
} from './nav';

function active(path: string, itemPath: string) {
  return itemPath === '/' ? path === '/' : path === itemPath || path.startsWith(`${itemPath}/`);
}

function MuseNavButton({
  item,
  path,
  onClick,
  expanded,
}: {
  item: MuseNavItem;
  path: string;
  onClick?: () => void;
  expanded?: boolean;
}) {
  const Icon = item.icon;
  const menu = item.key === 'menu';
  return (
    <button
      type="button"
      data-testid={item.testid}
      className="muse-nav-button"
      aria-current={active(path, item.path) ? 'page' : undefined}
      aria-haspopup={menu ? 'dialog' : undefined}
      aria-expanded={menu ? expanded : undefined}
      onClick={onClick ?? (() => navigate(item.path))}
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
  load,
}: {
  center: ReactNode;
  panel?: ReactNode;
  drawer?: ReactNode;
  path: string;
  name?: string;
  avatar?: string;
  onTopAction?: (kind: MuseTopAction) => void;
  load?: MuseLoad;
}) {
  const [layout, setLayout] = useState(museLayout);
  const [variant, setVariant] = useState(museVariant);
  const [moreOpen, setMoreOpen] = useState(false);
  const spacesState = useMuseData<{
    available: boolean;
    spaces: Array<{ id: string; name: string }>;
  }>(variant === 'web' && moreOpen ? '/api/muse/spaces' : null, load);
  const [menuOpen, setMenuOpen] = useState(false);
  const sheetOpen = moreOpen || path === '/menu';
  const closeMore = useCallback(() => {
    setMoreOpen(false);
    if (window.location.pathname === '/menu') navigate('/');
  }, []);
  useEffect(() => {
    setMoreOpen(false);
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
  const openTab = (item: MuseNavItem) => {
    const before = window.location.pathname + window.location.search + window.location.hash;
    navigate(item.path);
    if (window.location.pathname + window.location.search + window.location.hash !== before)
      closeMore();
  };
  const toggleMore = () => {
    if (sheetOpen) closeMore();
    else setMoreOpen(true);
  };
  const chooseLayout = (next: MuseLayout) => {
    setMuseLayout(next);
    setLayout(next);
    if (next === 'desktop') closeMore();
    setMenuOpen(false);
  };
  const choosePhone = () => chooseLayout('phone');
  const chooseDesktop = () => chooseLayout('desktop');
  const chooseVariant = (next: MuseVariant) => {
    setMuseVariant(next);
    setVariant(next);
    closeMore();
    setMenuOpen(false);
  };

  if (cssError) throw cssError;
  if (!cssReady) return null;

  const tabs = variant === 'app' ? museAppTabItems : museTabItems;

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
            <button
              type="button"
              data-testid="muse-layout-toggle"
              className="muse-nav-button"
              onClick={choosePhone}
            >
              Phone layout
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
            onIdentity={toggleMore}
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
        <nav
          id="muse-tabbar"
          data-testid="muse-tabbar"
          className="muse-tabbar"
          aria-label="Muse tabs"
        >
          {tabs.map((item) => (
            <MuseNavButton
              key={item.key}
              item={item}
              path={path}
              expanded={item.key === 'menu' ? sheetOpen : undefined}
              onClick={item.key === 'menu' ? toggleMore : () => openTab(item)}
            />
          ))}
        </nav>
        {(
          <MuseMoreSheet
            open={sheetOpen}
            spaces={(spacesState.data?.available === false
              ? []
              : (spacesState.data?.spaces ?? [])
            ).filter((space) => space.id !== '_root' && space.id !== 'muse')}
            onClose={closeMore}
            onLayout={chooseDesktop}
            onVariant={() => chooseVariant('app')}
          />
        )}
      </div>
    </div>
  );
}
