import './muse-feed.css';

export type MuseFeedCard = {
  id: string;
  kind?: 'followup' | 'goal' | 'idea' | 'schedule';
  title: string;
  summary: string;
  time: string;
  createdAt?: string;
  sources?: Array<{ label: string; url?: string }>;
  provenance?: Record<string, unknown>;
  feedback?: 'up' | 'down' | null;
};

const kindLabels = {
  followup: '後續',
  goal: '目標',
  idea: '想法',
  schedule: '排程',
} as const;

function provenanceText(card: MuseFeedCard) {
  const source = card.provenance?.source;
  const reason = card.provenance?.reason;
  const parts = [
    typeof source === 'string' ? source : '',
    typeof reason === 'string' ? reason : '',
  ].filter(Boolean);
  return parts.length ? parts.join('：') : '來自你最近的對話、任務或排程。';
}

export function MuseFeed({
  cards,
  onAsk,
  onPatch,
}: {
  cards: MuseFeedCard[];
  onAsk?: (id: string) => void;
  onPatch?: (id: string, patch: Record<string, unknown>) => void;
}) {
  return (
    <section data-testid="muse-feed-stream" className="muse-feed-stream" aria-label="動態">
      {cards.length === 0 ? (
        <div className="muse-feed-empty">
          <p>今天沒有新動態。</p>
          <p>Pi 沒有找到值得打擾你的事；有進展時會放在這裡。</p>
        </div>
      ) : (
        cards.map((card) => (
          <article data-testid="muse-feed-card" className="muse-feed-card" key={card.id}>
            <div className="muse-feed-card-header">
              <div>
                {card.kind ? <span className="muse-feed-kind">{kindLabels[card.kind]}</span> : null}
                <h2 className="muse-feed-card-title">{card.title}</h2>
              </div>
              <span className="muse-feed-card-time">{card.time}</span>
            </div>
            <p className="muse-feed-card-summary">{card.summary}</p>
            <details className="muse-feed-provenance">
              <summary>為什麼看到這張</summary>
              <p>{provenanceText(card)}</p>
            </details>
            {card.sources?.length ? (
              <ul className="muse-feed-sources" aria-label="來源">
                {card.sources.map((source, index) => (
                  <li key={`${source.label}-${index}`}>
                    {source.url ? <a href={source.url}>{source.label}</a> : source.label}
                  </li>
                ))}
              </ul>
            ) : null}
            <div data-testid="muse-feed-actions" className="muse-feed-actions">
              <button
                type="button"
                className="muse-feed-action"
                aria-pressed={card.feedback === 'up'}
                onClick={() => onPatch?.(card.id, { feedback: 'up' })}
              >
                有用
              </button>
              <button
                type="button"
                className="muse-feed-action"
                aria-pressed={card.feedback === 'down'}
                onClick={() =>
                  onPatch?.(card.id, { feedback: 'down', feedbackReason: 'not_useful' })
                }
              >
                沒用
              </button>
              <button
                type="button"
                className="muse-feed-action"
                onClick={() => onPatch?.(card.id, { state: 'dismissed' })}
              >
                略過
              </button>
              <button
                type="button"
                className="muse-feed-action"
                onClick={() => onPatch?.(card.id, { state: 'saved' })}
              >
                保存
              </button>
              <button
                type="button"
                className="muse-feed-action"
                disabled={!onAsk}
                onClick={() => onAsk?.(card.id)}
              >
                討論
              </button>
              <button
                type="button"
                className="muse-feed-action"
                onClick={() =>
                  onPatch?.(card.id, { feedback: 'up', feedbackReason: 'more_like_this' })
                }
              >
                更多這類
              </button>
              <button
                type="button"
                className="muse-feed-action"
                onClick={() =>
                  onPatch?.(card.id, { feedback: 'down', feedbackReason: 'less_like_this' })
                }
              >
                少一點這類
              </button>
            </div>
          </article>
        ))
      )}
    </section>
  );
}
