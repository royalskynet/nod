import { FormEvent, useState } from 'react';
import { navigate } from '../../lib/navigation';
import { useMuseData, type MuseLoad } from '../data';
import './spaces.css';

type MuseSpace = { id: string; name: string; files: number; updatedAt: string | null };
type SpacesResponse = { available: boolean; spaces: MuseSpace[] };

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function MuseSpacesPage({ create, load }: { create: boolean; load?: MuseLoad }) {
  const { data, error, loading } = useMuseData<SpacesResponse>(
    create ? null : '/api/muse/spaces',
    load,
  );
  const [name, setName] = useState('');
  const [createError, setCreateError] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!load) return;
    const value = name.trim();
    if (!value) return;
    try {
      await load('/api/muse/spaces', { method: 'POST', body: JSON.stringify({ name: value }) });
      navigate('/spaces');
    } catch (cause) {
      setCreateError(errorText(cause));
    }
  }

  if (create) {
    return (
      <section data-testid="muse-space-create" className="muse-spaces-page" aria-label="建立空間">
        <h1 data-testid="muse-page-title">建立空間</h1>
        {createError ? (
          <p data-testid="muse-space-error" role="alert">
            {createError}
          </p>
        ) : null}
        <form data-testid="muse-space-form" className="muse-space-form" onSubmit={submit}>
          <input
            data-testid="muse-space-input"
            aria-label="空間名稱"
            maxLength={64}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" data-testid="muse-space-submit">
            建立空間
          </button>
        </form>
      </section>
    );
  }

  return (
    <section data-testid="muse-spaces" className="muse-spaces-page" aria-label="空間">
      <h1 data-testid="muse-page-title">空間</h1>
      {loading && !data ? <p data-testid="muse-spaces-loading">載入空間中…</p> : null}
      {error ? (
        <p data-testid="muse-spaces-error" role="alert">
          {error}
        </p>
      ) : null}
      {data?.available === false ? (
        <p data-testid="muse-spaces-unavailable">空間無法使用。</p>
      ) : null}
      {data?.available !== false && !error
        ? (data?.spaces ?? []).map((space) => (
            <button
              type="button"
              key={space.id}
              data-testid="muse-space-row"
              data-space={space.id}
              className="muse-space-row"
              onClick={() => navigate('/library')}
            >
              <span>{space.name}</span>
              <span>{space.files} 檔案</span>
            </button>
          ))
        : null}
      {!error && data?.available !== false ? (
        <button
          type="button"
          data-testid="muse-space-new"
          className="muse-space-new"
          onClick={() => navigate('/spaces/new')}
        >
          建立空間
        </button>
      ) : null}
    </section>
  );
}
