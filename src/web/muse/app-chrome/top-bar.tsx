import { Ellipsis, Filter, List } from '../../components/icons';

export type MuseTopAction = 'more' | 'filter';

export function museTopAction(path: string): MuseTopAction | null {
  if (path === '/library' || path.startsWith('/library/')) return 'more';
  if (path === '/goals' || path.startsWith('/goals/')) return 'more';
  if (path === '/feed' || path.startsWith('/feed/')) return 'filter';
  return null;
}

export function MuseTopBar({
  path,
  name,
  avatar,
  menuOpen,
  onMenu,
  onAction,
  onIdentity,
}: {
  path: string;
  name: string;
  avatar?: string;
  menuOpen: boolean;
  onMenu: () => void;
  onAction?: (kind: MuseTopAction) => void;
  onIdentity?: () => void;
}) {
  const kind = museTopAction(path);
  const ActionIcon = kind === 'filter' ? Filter : Ellipsis;
  return (
    <header data-testid="muse-topbar" className="muse-topbar">
      <button
        type="button"
        data-testid="muse-topbar-menu"
        className="muse-topbar-button"
        aria-label="選單"
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        onClick={onMenu}
      >
        <List size={20} />
      </button>
      <div
        data-testid="muse-topbar-identity"
        className="muse-topbar-identity"
        role="button"
        tabIndex={0}
        onClick={onIdentity}
        style={{ cursor: onIdentity ? 'pointer' : undefined }}
      >
        {avatar ? (
          <img
            data-testid="muse-topbar-avatar"
            className="muse-topbar-avatar"
            src={avatar}
            alt=""
          />
        ) : (
          <span data-testid="muse-topbar-avatar" className="muse-topbar-avatar" aria-hidden="true">
            {name.charAt(0)}
          </span>
        )}
        <span data-testid="muse-topbar-name" className="muse-topbar-name">
          {name}
        </span>
      </div>
      {kind ? (
        <button
          type="button"
          data-testid="muse-topbar-action"
          className="muse-topbar-button"
          data-kind={kind}
          aria-label={kind === 'more' ? '更多選項' : '篩選動態'}
          disabled={!onAction}
          onClick={() => onAction?.(kind)}
        >
          <ActionIcon size={20} />
        </button>
      ) : (
        <span className="muse-topbar-spacer" aria-hidden="true" />
      )}
    </header>
  );
}
