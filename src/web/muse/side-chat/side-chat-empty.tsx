import './side-chat-empty.css';

export function MuseSideChatEmpty() {
  return (
    <aside data-testid="muse-empty-side-chat" className="muse-side-chat-empty" aria-label="Side chats">
      <div className="muse-side-chat-empty-content">
        <h2 className="muse-side-chat-empty-title">Side chats</h2>
        <p className="muse-side-chat-empty-copy">No side chats yet.</p>
        <button type="button" className="muse-side-chat-empty-button" disabled aria-disabled="true">
          New side chat
        </button>
      </div>
    </aside>
  );
}
