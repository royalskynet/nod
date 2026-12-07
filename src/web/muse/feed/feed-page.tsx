import { useState } from 'react';
import { museLoad, useMuseData, type MuseLoad } from '../data';
import { navigate } from '../../lib/navigation';
import { MuseFeed, type MuseFeedCard } from './muse-feed';
import './muse-feed.css';

type FeedResponse = {
  cards: Array<
    MuseFeedCard & { kind?: 'followup' | 'goal' | 'idea' | 'schedule'; createdAt?: string }
  >;
  count?: number;
};

export function MuseFeedPage({ load }: { load?: MuseLoad }) {
  const { data, error, loading, refresh } = useMuseData<FeedResponse>('/api/muse/feed', load);
  const cards = (data?.cards ?? []).map((card) => ({
    ...card,
    time: new Date(card.time || card.createdAt || '').toLocaleString('zh-TW'),
  }));
  const [kind, setKind] = useState('');
  const patch = async (id: string, change: Record<string, unknown>) => {
    await (load ?? museLoad)(`/api/muse/feed/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(change),
    }).catch(() => undefined);
    refresh();
  };
  const discuss = async (id: string) => {
    await (load ?? museLoad)(`/api/muse/feed/${id}/discuss`, { method: 'POST' }).catch(
      () => undefined,
    );
    navigate('/');
  };
  const generate = async () => {
    await (load ?? museLoad)('/api/muse/brief/run', { method: 'POST' }).catch(() => undefined);
    refresh();
  };
  return (
    <div className="muse-feed-page">
      <h1 data-testid="muse-page-title" className="muse-page-title">
        動態
      </h1>
      {loading && !data ? <p data-testid="muse-feed-loading">載入動態中…</p> : null}
      {error ? (
        <p data-testid="muse-feed-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="muse-feed-page-header">
        <p className="muse-feed-count">今天 {data?.count ?? cards.length} 張，今天就這些</p>
        <button type="button" className="muse-feed-action" onClick={() => void generate()}>
          現在生成
        </button>
      </div>
      <div className="muse-feed-kind-filter" role="group" aria-label="動態類型">
        {[
          ['', '全部'],
          ['followup', '後續'],
          ['goal', '目標'],
          ['idea', '想法'],
          ['schedule', '排程'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            className="muse-feed-action"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <MuseFeed
        cards={cards.filter((card) => !kind || card.kind === kind)}
        onAsk={(id) => void discuss(id)}
        onPatch={(id, change) => void patch(id, change)}
      />
    </div>
  );
}
