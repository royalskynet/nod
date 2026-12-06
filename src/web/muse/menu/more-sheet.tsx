import { useEffect, useRef } from 'react';
import { navigate } from '../../lib/navigation';
import { musePrimaryNavItems, museSecondaryNavItems, museTabItems } from '../nav';

const moreTabs = museTabItems.filter((item) => item.key !== 'menu');
const searchItem = musePrimaryNavItems.find((item) => item.key === 'search');
const menuOnlyItems = [
  ...(searchItem ? [searchItem] : []),
  ...museSecondaryNavItems.filter((item) => item.key !== 'create-space' && item.key !== 'settings'),
];

export function MuseMoreSheet({
  open,
  spaces = [],
  onClose,
  onReport,
  onLayout,
  onVariant,
}: {
  open: boolean;
  spaces?: Array<{ id: string; name: string }>;
  onClose: () => void;
  onReport?: () => void;
  onLayout?: () => void;
  onVariant?: () => void;
}) {
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const node = sheet.current;
    if (!node) return;
    const tabbar =
      node.parentElement?.querySelector<HTMLElement>('[data-testid="muse-tabbar"]') ?? null;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const inScope = (target: EventTarget | null) =>
      target instanceof Node && (node.contains(target) || Boolean(tabbar?.contains(target)));
    const focusableItems = () => {
      const tabbarVisible = tabbar ? getComputedStyle(tabbar).display !== 'none' : false;
      return [
        ...(tabbarVisible
          ? Array.from(tabbar?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])
          : []),
        ...Array.from(node.querySelectorAll<HTMLElement>('button:not(:disabled)')),
      ];
    };
    const firstSheetItem = () => node.querySelector<HTMLElement>('button:not(:disabled)');
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
      if (!inScope(event.target)) return;
      const items = focusableItems();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      event.preventDefault();
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const index = active ? items.indexOf(active) : -1;
      const next = event.shiftKey
        ? items[index <= 0 ? items.length - 1 : index - 1]
        : items[index === -1 || index === items.length - 1 ? 0 : index + 1];
      next.focus({ preventScroll: true });
    };
    firstSheetItem()?.focus({ preventScroll: true });
    document.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('keydown', keydown);
      const active = document.activeElement;
      if (active instanceof Node && tabbar?.contains(active)) return;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, onClose]);

  if (!open) return null;

  const go = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <>
      <div data-testid="muse-more-backdrop" className="muse-more-backdrop" onClick={onClose} />
      <div
        data-testid="muse-more-sheet"
        className="muse-more-sheet"
        role="dialog"
        aria-modal="true"
        aria-owns="muse-tabbar"
        aria-label="More"
        ref={sheet}
      >
        <h2 className="muse-more-title">More</h2>
        <section className="muse-more-section" aria-label="Menu">
          <h3 className="muse-more-heading">Menu</h3>
          {menuOnlyItems.map((item) => (
            <button
              key={item.key}
              type="button"
              data-testid={`muse-more-menu-${item.key}`}
              className="muse-more-item"
              onClick={() => go(item.path)}
            >
              {item.label}
            </button>
          ))}
        </section>
        <section className="muse-more-section" aria-label="Tabs">
          <h3 className="muse-more-heading">Tabs</h3>
          {moreTabs.map((item) => (
            <button
              key={item.key}
              type="button"
              data-testid={`muse-more-tab-${item.key}`}
              className="muse-more-item"
              onClick={() => go(item.path)}
            >
              {item.label}
            </button>
          ))}
        </section>
        <section className="muse-more-section" aria-label="Spaces">
          <h3 className="muse-more-heading">Spaces</h3>
          {spaces.map((space) => (
            <button
              key={space.id}
              type="button"
              data-testid="muse-more-space"
              data-space={space.id}
              className="muse-more-item"
              onClick={() => go('/library')}
            >
              {space.name}
            </button>
          ))}
        </section>
        <button
          type="button"
          data-testid="muse-more-create-space"
          className="muse-more-item"
          onClick={() => go('/spaces/new')}
        >
          Create space
        </button>
        <div className="muse-more-separator" />
        <button
          type="button"
          data-testid="muse-more-report"
          className="muse-more-item"
          disabled={!onReport}
          onClick={() => {
            if (!onReport) return;
            onReport();
            onClose();
          }}
        >
          Report a problem
        </button>
        {onLayout ? (
          <button
            type="button"
            data-testid="muse-more-layout"
            className="muse-more-item"
            onClick={onLayout}
          >
            Desktop layout
          </button>
        ) : null}
        {onVariant ? (
          <button
            type="button"
            data-testid="muse-more-variant"
            className="muse-more-item"
            onClick={onVariant}
          >
            App style
          </button>
        ) : null}
        <button
          type="button"
          data-testid="muse-more-settings"
          className="muse-more-item"
          onClick={() => go('/settings')}
        >
          Settings
        </button>
      </div>
    </>
  );
}
