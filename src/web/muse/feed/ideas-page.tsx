import { FormEvent, useState } from 'react';
import { useMuseData, type MuseLoad } from '../data';
import { MuseIdeas } from './muse-ideas';
import './muse-ideas.css';

type MuseIdea = {
  id: string;
  title: string;
  detail: string;
  group?: string;
  createdAt: string;
  updatedAt: string;
};

type IdeasResponse = {
  available: boolean;
  invalid: boolean;
  ideas: MuseIdea[];
};

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function MuseIdeasPage({ load }: { load?: MuseLoad }) {
  const { data, error, loading, refresh } = useMuseData<IdeasResponse>('/api/muse/ideas', load);
  const [title, setTitle] = useState('');
  const [writeError, setWriteError] = useState<string>();

  async function mutate(path: string, options: RequestInit) {
    if (!load) return false;
    try {
      await load(path, options);
      setWriteError(undefined);
      refresh();
      return true;
    } catch (cause) {
      setWriteError(errorText(cause));
      return false;
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = title.trim();
    if (!value) return;
    if (await mutate('/api/muse/ideas', { method: 'POST', body: JSON.stringify({ title: value }) }))
      setTitle('');
  }

  function remove(idea: MuseIdea) {
    void mutate(`/api/muse/ideas/${encodeURIComponent(idea.id)}`, { method: 'DELETE' });
  }

  function row(idea: MuseIdea) {
    return (
      <div data-testid="muse-idea-row" className="muse-idea-row" key={idea.id}>
        <span className="muse-idea-icon" aria-hidden="true">
          ✦
        </span>
        <div className="muse-idea-copy">
          <div className="muse-idea-title">{idea.title}</div>
          {idea.detail ? <div className="muse-idea-detail">{idea.detail}</div> : null}
        </div>
        <button
          type="button"
          data-testid="muse-idea-delete"
          aria-label="Delete idea"
          onClick={() => remove(idea)}
        >
          ×
        </button>
      </div>
    );
  }

  const ideas = data?.ideas ?? [];
  const loose = ideas.filter((idea) => !(idea.group ?? ''));
  const groups: Array<[string, MuseIdea[]]> = [];
  for (const idea of ideas) {
    const name = idea.group ?? '';
    if (!name) continue;
    const existing = groups.find(([group]) => group === name);
    if (existing) existing[1].push(idea);
    else groups.push([name, [idea]]);
  }
  const readFailed = !!error;
  const valid = data && data.available !== false && !data.invalid && !readFailed;

  return (
    <MuseIdeas>
      <h1 data-testid="muse-page-title" className="muse-page-title">
        Ideas
      </h1>
      {writeError ? (
        <div data-testid="muse-ideas-error" className="muse-ideas-error" role="alert">
          {writeError}
        </div>
      ) : null}
      {loading && !data ? (
        <div data-testid="muse-ideas-loading" className="muse-ideas-state">
          Loading ideas…
        </div>
      ) : readFailed ? (
        <div data-testid="muse-ideas-error" className="muse-ideas-error" role="alert">
          {error}
        </div>
      ) : data?.available === false ? (
        <div data-testid="muse-ideas-unavailable" className="muse-ideas-state">
          Ideas are unavailable in this workspace.
        </div>
      ) : data?.invalid ? (
        <div data-testid="muse-ideas-invalid" className="muse-ideas-error" role="alert">
          muse/ideas.json could not be read.
        </div>
      ) : valid ? (
        <>
          {ideas.length === 0 ? (
            <div data-testid="muse-ideas-none" className="muse-ideas-state">
              No ideas yet.
            </div>
          ) : (
            <>
              {loose.map(row)}
              {groups.map(([group, rows]) => (
                <section key={group} className="muse-idea-group-section">
                  <h2 data-testid="muse-idea-group">{group}</h2>
                  {rows.map(row)}
                </section>
              ))}
            </>
          )}
          <form data-testid="muse-idea-form" className="muse-idea-form" onSubmit={submit}>
            <input
              data-testid="muse-idea-input"
              aria-label="New idea"
              maxLength={200}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
            <button type="submit" data-testid="muse-idea-add">
              Add idea
            </button>
          </form>
        </>
      ) : null}
    </MuseIdeas>
  );
}
