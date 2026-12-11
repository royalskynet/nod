import { useId, useRef } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Bug, X } from './icons';
import { BrandMark } from './brand';
import { Button, PopoverPositioner } from './ui';
import { useUnmountOnClose } from './unmount-on-close';

export function FeedbackLauncher({
  onFeedback,
  onDismissDiscovery,
}: {
  onFeedback(): void;
  onDismissDiscovery?(): void;
}) {
  const launcher = useRef<HTMLButtonElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const title = useId();
  const description = useId();
  const shown = !!onDismissDiscovery;
  const actions = useUnmountOnClose(shown);

  return (
    <>
      <Button
        ref={launcher}
        id="feedback-launcher"
        type="button"
        variant="ghost"
        size="icon"
        className="chat-report-button"
        aria-label="Report bug"
        title="Report bug"
        aria-describedby={shown ? description : undefined}
        data-discovery={shown || undefined}
        onClick={onFeedback}
      >
        <Bug size={16} aria-hidden="true" />
      </Button>
      <Popover.Root
        open={shown}
        actionsRef={actions}
        onOpenChange={(open, details) => {
          details.cancel();
          details.allowPropagation();
          if (open || details.reason !== 'escape-key' || details.event.defaultPrevented) return;
          const active = document.activeElement;
          if (!hint.current?.contains(active) && active !== launcher.current) return;
          if (document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]')) return;
          if (hint.current?.contains(active)) launcher.current?.focus({ preventScroll: true });
          onDismissDiscovery?.();
        }}
      >
        <Popover.Portal>
          <PopoverPositioner
            className="feedback-discovery-positioner"
            anchor={launcher}
            align="end"
            sideOffset={6}
            collisionPadding={12}
            arrowPadding={11}
          >
            <Popover.Popup
              ref={hint}
              render={<aside />}
              role="complementary"
              aria-labelledby={title}
              className="feedback-discovery-hint"
              initialFocus={false}
              finalFocus={false}
            >
              <Popover.Arrow className="feedback-discovery-arrow" />
              <div className="feedback-discovery-heading">
                <BrandMark small />
                <h2 id={title}>協助塑造 Nod</h2>
              </div>
              <p id={description}>
                告訴我們哪些部分用起來順利、哪裡出錯，或你希望看到什麼。我們會讀每則訊息。
              </p>
              <button
                type="button"
                className="feedback-discovery-dismiss"
                aria-label="略過意見回饋提示"
                onClick={() => {
                  onDismissDiscovery?.();
                  launcher.current?.focus({ preventScroll: true });
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </Popover.Popup>
          </PopoverPositioner>
        </Popover.Portal>
      </Popover.Root>
    </>
  );
}
