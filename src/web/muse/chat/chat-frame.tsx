import type { ReactNode } from 'react';
import './chat-frame.css';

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
        {header}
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
        {composer}
      </footer>
    </section>
  );
}
