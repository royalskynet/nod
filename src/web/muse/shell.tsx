import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { navigate } from '../lib/navigation';
import { museLayout, museVariant, setMuseLayout } from './layout';
import { MuseMoreSheet } from './menu/more-sheet';
import { musePrimaryNavItems, museSecondaryNavItems, museTabItems, type MuseNavItem } from './nav';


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
}: {
  center: ReactNode;
  panel?: ReactNode;
  drawer?: ReactNode;
  path: string;
}) {
  const [layout, setLayout] = useState(museLayout);
  const variant = museVariant();
  const [moreOpen, setMoreOpen] = useState(false);
  const sheetOpen = moreOpen || path === '/menu';
  const closeMore = useCallback(() => {
    setMoreOpen(false);
    if (window.location.pathname === '/menu') navigate('/');
  }, []);
  useEffect(() => {
    setMoreOpen(false);
  }, [path]);
  const [cssReady, setCssReady] = useState(false);
  const [cssError, setCssError] = useState<unknown>();
  useEffect(() => {
    if (!import.meta.env) {
      setCssReady(true);
      return;
    }
    let cancelled = false;
    void import('./layout.css').then(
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
  const choosePhone = () => {
    setMuseLayout('phone');
    setLayout('phone');
  };
  const chooseDesktop = () => {
    setMuseLayout('desktop');
    setLayout('desktop');
    closeMore();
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
          {museTabItems.map((item) => (
            <MuseNavButton
              key={item.key}
              item={item}
              path={path}
              expanded={item.key === 'menu' ? sheetOpen : undefined}
              onClick={item.key === 'menu' ? toggleMore : () => openTab(item)}
            />
          ))}
        </nav>
        <MuseMoreSheet open={sheetOpen} onClose={closeMore} onLayout={chooseDesktop} />
      </div>
    </div>
  );
}
