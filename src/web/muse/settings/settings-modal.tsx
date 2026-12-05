import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './settings.css';

type MuseSettingsCategory = string;

export type MuseSettingsModalProps = {
  open: boolean;
  onClose: () => void;
  general?: ReactNode;
  usage?: ReactNode;
  connectors?: ReactNode;
  extraCategories?: Array<{ key: string; label: string }>;
};

const categories: Array<{ key: MuseSettingsCategory; label: string }> = [
  { key: 'general', label: 'General' },
  { key: 'usage', label: 'Usage' },
  { key: 'connectors', label: 'Connectors' },
  { key: 'wallet', label: 'Wallet' },
];

export function MuseSettingsModal({
  open,
  onClose,
  general,
  usage,
  connectors,
  extraCategories = [],
}: MuseSettingsModalProps) {
  const [category, setCategory] = useState<MuseSettingsCategory>('general');
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);

  useLayoutEffect(() => {
    close.current = onClose;
  });

  useLayoutEffect(() => {
    if (!open) return;
    const dialogElement = dialog.current;
    if (!dialogElement) return;
    if (typeof dialogElement.showModal === 'function') {
      if (!dialogElement.open) dialogElement.showModal();
    } else {
      dialogElement.setAttribute('open', '');
    }
    closeButton.current?.focus();
  }, [open]);

  if (!open) return null;

  const empty = <p className="muse-settings-empty">No items yet.</p>;
  const allCategories = [...categories, ...extraCategories];
  const activeCategory = allCategories.find((item) => item.key === category) ?? categories[0];

  return createPortal(
    <dialog
      ref={dialog}
      data-testid="muse-settings-modal"
      className="muse-settings-modal"
      aria-modal="true"
      aria-labelledby="muse-settings-title"
      onCancel={(event) => {
        event.preventDefault();
        close.current();
      }}
      onClose={() => close.current()}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          close.current();
      }}
    >
      <header className="muse-settings-header">
        <h2 id="muse-settings-title">Settings</h2>
        <button
          ref={closeButton}
          type="button"
          className="muse-settings-close"
          onClick={() => close.current()}
        >
          Close
        </button>
      </header>
      <div className="muse-settings-body">
        <nav
          data-testid="muse-settings-nav"
          className="muse-settings-nav"
          aria-label="Settings categories"
        >
          {allCategories.map((item) => (
            <button
              key={item.key}
              type="button"
              className={
                item.key === category
                  ? 'muse-settings-nav-button is-active'
                  : 'muse-settings-nav-button'
              }
              aria-pressed={item.key === category}
              onClick={() => setCategory(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="muse-settings-content">
          {category === 'general' ? (
            <section
              data-testid="muse-settings-general"
              className="muse-settings-card"
              aria-label="General settings"
            >
              {general ?? empty}
            </section>
          ) : null}
          {category === 'usage' ? (
            <section
              data-testid="muse-settings-usage"
              className="muse-settings-card"
              aria-label="Usage settings"
            >
              {usage ?? empty}
            </section>
          ) : null}
          {category === 'connectors' ? (
            <section
              data-testid="muse-settings-connectors"
              className="muse-settings-card"
              aria-label="Connector settings"
            >
              {connectors ?? empty}
            </section>
          ) : null}
          {category === 'wallet' ? (
            <section className="muse-settings-card" aria-label="Wallet settings">
              <div data-testid="muse-empty-wallet-checkout" className="muse-settings-wallet-empty">
                <h3>Wallet</h3>
                <p>No payment methods yet.</p>
              </div>
            </section>
          ) : null}
          {!['general', 'usage', 'connectors', 'wallet'].includes(category) ? (
            <section
              className="muse-settings-card"
              aria-label={`${activeCategory.label} settings`}
            >
              {empty}
            </section>
          ) : null}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
