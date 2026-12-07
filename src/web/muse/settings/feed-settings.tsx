import { useState } from 'react';
import type { AccountPreferences } from '../../../shared/account';
import { usePageData } from '../../hooks/use-page-data';
import { savePreferences } from '../../lib/preferences';
import { museLoad } from '../data';

const defaultMuse: AccountPreferences['muse'] = {
  enabled: true,
  dailyCap: 5,
  hour: '07:00',
  kinds: { followup: true, goal: true, idea: true, schedule: true },
  web: false,
  topics: {},
};

export function MuseFeedSettings() {
  const { data } = usePageData<AccountPreferences>('/api/preferences');
  const [error, setError] = useState('');
  const muse = data?.muse ?? defaultMuse;
  async function save(change: Partial<AccountPreferences['muse']>) {
    try {
      await savePreferences({ muse: { ...muse, ...change } });
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }
  return (
    <div className="muse-feed-settings">
      <label>
        <input
          type="checkbox"
          checked={muse.enabled}
          onChange={(event) => void save({ enabled: event.target.checked })}
        />{' '}
        開啟動態
      </label>
      <label>
        每日上限
        <select
          value={muse.dailyCap}
          onChange={(event) => void save({ dailyCap: Number(event.target.value) as 3 | 5 | 10 })}
        >
          <option value={3}>3</option>
          <option value={5}>5</option>
          <option value={10}>10</option>
        </select>
      </label>
      <label>
        生成時間
        <input
          type="time"
          value={muse.hour}
          onChange={(event) => void save({ hour: event.target.value })}
        />
      </label>
      <fieldset>
        <legend>來源</legend>
        {(['followup', 'goal', 'idea', 'schedule'] as const).map((kind) => (
          <label key={kind}>
            <input
              type="checkbox"
              checked={muse.kinds[kind]}
              onChange={(event) =>
                void save({ kinds: { ...muse.kinds, [kind]: event.target.checked } })
              }
            />{' '}
            {kind}
          </label>
        ))}
      </fieldset>
      <label>
        <input
          type="checkbox"
          checked={muse.web}
          onChange={(event) => void save({ web: event.target.checked })}
        />{' '}
        允許上網研究
      </label>
      <button
        type="button"
        onClick={() => void museLoad('/api/muse/feedback', { method: 'DELETE' })}
      >
        刪除回饋紀錄
      </button>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}
