import type { ReactNode } from 'react';
import './chat-frame.css';

const defaultHeader = (
  <div className="muse-chat-header-controls" aria-label="Chat controls">
    <button type="button" aria-label="Open chat drawer" disabled>
      Drawer
    </button>
    <button type="button" aria-label="Start a call" disabled>
      Call
    </button>
    <button type="button" aria-label="Invite to chat" disabled>
      Invite
    </button>
  </div>
);

const defaultComposer = (
  <div className="muse-composer-controls">
    <button type="button" aria-label="Add an attachment" disabled>
      +
    </button>
    <input type="text" aria-label="Message text" placeholder="Message" disabled />
    <button type="button" aria-label="Use voice input" disabled>
      Voice
    </button>
  </div>
);

export function MuseChatFrame({
  header,
  stream,
  composer,
  actionCard,
  browserHandoff,
  artifactDrawer,
}: {
  header?: ReactNode;
  stream?: ReactNode;
  composer?: ReactNode;
  actionCard?: ReactNode;
  browserHandoff?: ReactNode;
  artifactDrawer?: ReactNode;
}) {
  return (
    <section className="muse-chat-frame" aria-label="Chat">
      <header data-testid="muse-chat-header" className="muse-chat-header">
        {header === undefined ? defaultHeader : header}
      </header>
      <div data-testid="muse-chat-stream" className="muse-chat-stream">
        {stream}
        {actionCard !== undefined ? (
          <div data-testid="muse-action-card" className="muse-action-card">
            {actionCard}
          </div>
        ) : null}
        {browserHandoff !== undefined ? (
          <div data-testid="muse-browser-handoff" className="muse-browser-handoff">
            {browserHandoff}
          </div>
        ) : null}
      </div>
      {artifactDrawer !== undefined ? (
        <aside data-testid="muse-artifact-drawer" className="muse-artifact-drawer">
          {artifactDrawer}
        </aside>
      ) : null}
      <footer data-testid="muse-composer" className="muse-composer">
        {composer === undefined ? defaultComposer : composer}
      </footer>
    </section>
  );
}
