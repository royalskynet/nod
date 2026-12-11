import type { Ref } from 'react';
import { desktopSettingsAvailable } from '../lib/desktop';

export function MuseDesktopToolbar({ actionsRef }: { actionsRef?: Ref<HTMLDivElement> }) {
  if (!desktopSettingsAvailable()) return null;
  return (
    <div data-testid="muse-toolbar" className="muse-toolbar">
      <header className="desktop-toolbar">
        <div className="desktop-toolbar-actions" ref={actionsRef} />
      </header>
    </div>
  );
}

export function MuseMobileActions({ actionsRef }: { actionsRef?: Ref<HTMLDivElement> }) {
  return <div data-testid="muse-mobile-actions" className="muse-mobile-actions" ref={actionsRef} />;
}
