import './side-chat-empty.css';

export function MuseSideChatEmpty() {
  return (
    <aside data-testid="muse-empty-side-chats" className="muse-side-chat-empty" aria-label="側聊">
      <div className="muse-side-chat-empty-content">
        <h2 className="muse-side-chat-empty-title">側聊</h2>
        <input
          type="search"
          data-testid="muse-empty-side-chat-search"
          className="muse-side-chat-empty-search"
          aria-label="搜尋側聊"
          placeholder="搜尋側聊"
          disabled
        />
        <div data-testid="muse-empty-side-chat-list" className="muse-side-chat-empty-list">
          <p className="muse-side-chat-empty-copy">還沒有側聊。</p>
        </div>
        <button
          type="button"
          data-testid="muse-empty-side-chat-create"
          className="muse-side-chat-empty-button"
          disabled
          aria-disabled="true"
        >
          新側聊
        </button>
      </div>
    </aside>
  );
}
