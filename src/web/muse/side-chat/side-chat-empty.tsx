import './side-chat-empty.css';

export function MuseSideChatEmpty() {
  return (
    <aside data-testid="muse-empty-side-chats" className="muse-side-chat-empty" aria-label="Side chats">
      <div className="muse-side-chat-empty-content">
        <h2 className="muse-side-chat-empty-title">Side chats</h2>
        <input
          type="search"
          data-testid="muse-empty-side-chat-search"
          className="muse-side-chat-empty-search"
          aria-label="Search side chats"
          placeholder="Search side chats"
          disabled
        />
        <div data-testid="muse-empty-side-chat-list" className="muse-side-chat-empty-list">
          <p className="muse-side-chat-empty-copy">No side chats yet.</p>
        </div>
        <button
          type="button"
          data-testid="muse-empty-side-chat-create"
          className="muse-side-chat-empty-button"
          disabled
          aria-disabled="true"
        >
          New side chat
        </button>
      </div>
    </aside>
  );
}
