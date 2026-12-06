import { useMuseData, type MuseLoad } from '../data';
import { MuseFeed, type MuseFeedCard } from './muse-feed';
import './muse-feed.css';

type FeedResponse = {
  cards: Array<MuseFeedCard & { source?: string }>;
  sources: Record<'tasks' | 'files' | 'memory', 'ok' | 'off' | 'unavailable'>;
};

export function MuseFeedPage({ load }: { load?: MuseLoad }) {
  const { data, error, loading } = useMuseData<FeedResponse>('/api/muse/feed', load);
  const cards = (data?.cards ?? []).map((card) => ({
    ...card,
    time: new Date(card.time).toLocaleString(),
  }));
  const unavailable = (['tasks', 'files', 'memory'] as const).filter(
    (source) => data?.sources?.[source] === 'unavailable',
  );
  return (
    <div className="muse-feed-page">
      <h1 data-testid="muse-page-title" className="muse-page-title">
        Feed
      </h1>
      {loading && !data ? <p data-testid="muse-feed-loading">Loading feed…</p> : null}
      {error ? (
        <p data-testid="muse-feed-error" role="alert">
          {error}
        </p>
      ) : null}
      {unavailable.map((source) => (
        <p data-testid="muse-feed-source-unavailable" data-source={source} key={source}>
          {source} unavailable
        </p>
      ))}
      <MuseFeed cards={cards} />
    </div>
  );
}
