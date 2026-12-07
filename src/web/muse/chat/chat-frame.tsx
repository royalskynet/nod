import type { ReactNode } from 'react';
import './chat-frame.css';

const defaultHeader = (
  <div className="muse-chat-header-controls" aria-label="聊天控制項">
    <button type="button" aria-label="開啟聊天側欄" disabled>
      側欄
    </button>
    <button type="button" aria-label="開始通話" disabled>
      通話
    </button>
    <button type="button" aria-label="邀請加入聊天" disabled>
      邀請
    </button>
  </div>
);

const defaultComposer = (
  <div className="muse-composer-controls">
    <button type="button" aria-label="新增附件" disabled>
      +
    </button>
    <input type="text" aria-label="訊息內容" placeholder="訊息" disabled />
    <button type="button" aria-label="使用語音輸入" disabled>
      語音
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
    <section className="muse-chat-frame" aria-label="聊天">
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
