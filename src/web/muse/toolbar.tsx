import type { Ref } from 'react';
import { DesktopToolbar } from '../components/desktop-toolbar';
import { desktopSettingsAvailable } from '../lib/desktop';

export function MuseDesktopToolbar({ actionsRef }: { actionsRef?: Ref<HTMLDivElement> }) {
  if (!desktopSettingsAvailable()) return null;
  return (
    <div data-testid="muse-toolbar" className="muse-toolbar">
      <DesktopToolbar actionsRef={actionsRef} />
    </div>
  );
}

export function MuseMobileActions({ actionsRef }: { actionsRef?: Ref<HTMLDivElement> }) {
  return <div data-testid="muse-mobile-actions" className="muse-mobile-actions" ref={actionsRef} />;
}
