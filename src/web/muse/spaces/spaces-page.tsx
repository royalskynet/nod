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
      <section
        data-testid="muse-space-create"
        className="muse-spaces-page"
        aria-label="Create space"
      >
        <h1 data-testid="muse-page-title">Create space</h1>
        {createError ? (
          <p data-testid="muse-space-error" role="alert">
            {createError}
          </p>
        ) : null}
        <form data-testid="muse-space-form" className="muse-space-form" onSubmit={submit}>
          <input
            data-testid="muse-space-input"
            aria-label="Space name"
            maxLength={64}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" data-testid="muse-space-submit">
            Create space
          </button>
        </form>
      </section>
    );
  }

  return (
    <section data-testid="muse-spaces" className="muse-spaces-page" aria-label="Spaces">
      <h1 data-testid="muse-page-title">Spaces</h1>
      {loading && !data ? <p data-testid="muse-spaces-loading">Loading spaces…</p> : null}
      {error ? (
        <p data-testid="muse-spaces-error" role="alert">
          {error}
        </p>
      ) : null}
      {data?.available === false ? (
        <p data-testid="muse-spaces-unavailable">Spaces are unavailable.</p>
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
              <span>{space.files} files</span>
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
          Create space
        </button>
      ) : null}
    </section>
  );
}
