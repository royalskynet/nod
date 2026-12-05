import './muse-feed.css';

export type MuseFeedCard = {
  id: string;
  title: string;
  summary: string;
  time: string;
};

export function MuseFeed({
  cards,
  onAsk,
}: {
  cards: MuseFeedCard[];
  onAsk?: (id: string) => void;
}) {
  return (
    <section data-testid="muse-feed-stream" className="muse-feed-stream" aria-label="Feed">
      {cards.length === 0 ? (
        <p className="muse-feed-empty">No items yet.</p>
      ) : (
        cards.map((card) => (
          <article data-testid="muse-feed-card" className="muse-feed-card" key={card.id}>
            <div className="muse-feed-card-header">
              <h2 className="muse-feed-card-title">{card.title}</h2>
              <span className="muse-feed-card-time">{card.time}</span>
            </div>
            <p className="muse-feed-card-summary">{card.summary}</p>
            <div data-testid="muse-feed-actions" className="muse-feed-actions">
              <button
                type="button"
                className="muse-feed-action"
                disabled={!onAsk}
                onClick={() => onAsk?.(card.id)}
              >
                Discuss
              </button>
              <button type="button" className="muse-feed-action" disabled>
                Dismiss
              </button>
            </div>
          </article>
        ))
      )}
    </section>
  );
}
