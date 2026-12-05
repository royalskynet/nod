import type { ReactNode } from 'react';
import { navigate } from '../../lib/navigation';
import type { MuseLayout, MuseVariant } from '../layout';
import { musePrimaryNavItems, museSecondaryNavItems, type MuseNavItem } from '../nav';

export function MuseNavDrawer({
  open,
  onClose,
  layout,
  onLayout,
  onVariant,
  children,
}: {
  open: boolean;
  onClose: () => void;
  layout: MuseLayout;
  onLayout: (next: MuseLayout) => void;
  onVariant: (next: MuseVariant) => void;
  children?: ReactNode;
}) {
  if (!open) return null;
  const search = musePrimaryNavItems.find((item) => item.key === 'search');
  if (!search) return null;
  const go = (item: MuseNavItem) => {
    navigate(item.path);
    onClose();
  };
  return (
    <>
      <div
        data-testid="muse-navdrawer-backdrop"
        className="muse-navdrawer-backdrop"
        onClick={onClose}
      />
      <div
        data-testid="muse-navdrawer"
        className="muse-navdrawer"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose();
        }}
      >
        <button
          type="button"
          data-testid="muse-navdrawer-item-search"
          className="muse-navdrawer-item"
          onClick={() => go(search)}
        >
          {search.label}
        </button>
        {museSecondaryNavItems.map((item) => (
          <button
            key={item.key}
            type="button"
            data-testid={`muse-navdrawer-item-${item.key}`}
            className="muse-navdrawer-item"
            onClick={() => go(item)}
          >
            {item.label}
          </button>
        ))}
        {children ? (
          <div data-testid="muse-navdrawer-rooms" className="muse-navdrawer-rooms">
            {children}
          </div>
        ) : null}
        <button
          type="button"
          data-testid="muse-navdrawer-layout"
          className="muse-navdrawer-item"
          onClick={() => onLayout(layout === 'phone' ? 'desktop' : 'phone')}
        >
          {layout === 'phone' ? 'Desktop layout' : 'Phone layout'}
        </button>
        <button
          type="button"
          data-testid="muse-navdrawer-variant"
          className="muse-navdrawer-item"
          onClick={() => onVariant('web')}
        >
          Web style
        </button>
      </div>
    </>
  );
}
