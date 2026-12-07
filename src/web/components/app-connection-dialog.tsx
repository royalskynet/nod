import { useEffect, useRef, type ComponentProps } from 'react';
import { ExternalLink } from './icons';
import { NodGlyph } from './motion';
import { ServiceLogo } from './service-logo';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from './ui';

export type AppSignIn = {
  service: string;
  name: string;
  logoUrl?: string;
  accountLabel?: string;
  url?: string;
  opened: boolean;
  reopened?: boolean;
  pairingConfirmed?: boolean;
  broker?: boolean;
  outcome?: 'connected' | 'cancelled' | 'failed' | 'unavailable';
};

export function AppConnectionDialog({
  signIn,
  opening,
  error,
  onClose,
  onOpened,
  onRetry,
  onCloseAutoFocus,
  fallbackOnly = false,
}: {
  signIn?: AppSignIn;
  opening: boolean;
  error?: string;
  onClose(): void;
  onOpened(): void;
  onRetry?(): void;
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>['onCloseAutoFocus'];
  fallbackOnly?: boolean;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const outcome = signIn?.outcome ?? (error ? 'failed' : undefined);
  const connected = outcome === 'connected';
  const recovery = Boolean(outcome && !connected);
  const canOpen = !outcome && signIn?.url && !signIn.opened && !signIn.pairingConfirmed && !opening;
  useEffect(() => {
    if (connected) onClose();
  }, [connected, onClose]);
  const heading =
    outcome === 'unavailable'
      ? '使用新的登入連結'
      : outcome === 'cancelled'
        ? '登入已取消'
        : outcome === 'failed'
          ? '登入未完成'
          : `連線 ${signIn?.name}`;
  const description =
    error ||
    (outcome === 'unavailable'
      ? onRetry
        ? '這個登入工作階段已失效。再試一次以開啟新視窗。'
        : '這個連結已無法使用。請向 Nod 索取新的登入連結。'
      : outcome === 'cancelled'
        ? '準備好連線這個帳號時，你可以再試一次。'
        : outcome === 'failed'
          ? onRetry
            ? '無法確認登入。請用新視窗再試一次。'
            : '向 Nod 索取新的登入連結再試一次。'
          : signIn?.reopened && !onRetry
            ? '瀏覽器中已開啟登入頁面。如果你已關閉，請向 Nod 索取新的登入連結。'
            : signIn?.broker
              ? '請在登入視窗中完成連線。'
              : opening || !signIn?.url
                ? '登入準備就緒時，你的瀏覽器會開啟。'
                : '檢閱 Nod 可在你的瀏覽器存取的內容。');
  return (
    <Dialog
      open={Boolean(
        signIn && !connected && (!fallbackOnly || (signIn.url && !signIn.opened && !opening)),
      )}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent
        className="app-connect-dialog"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          title.current?.focus();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        {signIn && (
          <>
            <div className="app-connect-heading" role={recovery ? 'alert' : undefined}>
              <div className="app-connect-flow" aria-hidden="true">
                <span className="app-connect-logo">
                  <NodGlyph size={40} mode={!outcome && opening ? 'bounce' : 'still'} />
                </span>
                <span className="app-connect-route" data-pending={!outcome || undefined}>
                  <span />
                  <span />
                  <span />
                </span>
                <span className="app-connect-logo">
                  <ServiceLogo slug={signIn.service} logoUrl={signIn.logoUrl} size={36} />
                </span>
              </div>
              <DialogTitle ref={title} tabIndex={-1}>
                {heading}
              </DialogTitle>
              {(signIn.accountLabel || recovery) && (
                <p className="app-connect-account" data-analytics-private>
                  {recovery ? `${signIn.name}${signIn.accountLabel ? ' · ' : ''}` : ''}
                  {signIn.accountLabel}
                </p>
              )}
              <DialogDescription>{description}</DialogDescription>
            </div>
            {!outcome && (
              <p className="app-connect-waiting" role="status">
                {opening || !signIn.url
                  ? '正在準備登入…'
                  : signIn.opened || signIn.pairingConfirmed
                    ? '正在等待登入'
                    : '準備開啟登入'}
              </p>
            )}
            <div className="app-connect-actions">
              <Button variant="ghost" onClick={onClose}>
                {recovery ? '現在不要' : '關閉'}
              </Button>
              {recovery && onRetry ? (
                <Button onClick={onRetry}>再試一次</Button>
              ) : canOpen ? (
                <Button asChild>
                  <a href={signIn.url} target="_blank" rel="noreferrer" onClick={onOpened}>
                    開啟登入視窗 <ExternalLink size={16} aria-hidden="true" />
                  </a>
                </Button>
              ) : !outcome && onRetry && !opening ? (
                <Button variant="outline" onClick={onRetry}>
                  重新開始
                </Button>
              ) : null}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
