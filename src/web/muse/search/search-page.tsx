import { FormEvent, useState } from 'react';
import { useMuseData, type MuseLoad } from '../data';
import './search.css';

type SearchResponse = {
  files: Array<{ space: string; path: string; name: string }>;
  goals: Array<{ id: string; title: string; detail: string }>;
  ideas: Array<{ id: string; title: string; detail: string }>;
  memory: Array<{ title: string; text: string }>;
  sources?: { memory?: string };
};

export function MuseSearchPage({ load }: { load?: MuseLoad }) {
  const [query, setQuery] = useState('');
  const [path, setPath] = useState<string | null>(null);
  const { data, error, loading } = useMuseData<SearchResponse>(path, load);

  function submit(event: FormEvent) {
    event.preventDefault();
    const q = query.trim();
    if (!q) return;
    setPath(`/api/muse/search?q=${encodeURIComponent(q)}`);
  }

  const empty =
    data && !data.files.length && !data.goals.length && !data.ideas.length && !data.memory.length;
  return (
    <section data-testid="muse-search" className="muse-search" aria-label="Search">
      <h1 data-testid="muse-page-title">Search</h1>
      <form data-testid="muse-search-form" className="muse-search-form" onSubmit={submit}>
        <input
          type="search"
          data-testid="muse-search-input"
          aria-label="Search"
          maxLength={200}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit">Search</button>
      </form>
      {path && loading ? <p data-testid="muse-search-loading">Searching…</p> : null}
      {error ? (
        <p data-testid="muse-search-error" role="alert">
          {error}
        </p>
      ) : null}
      {data?.sources?.memory === 'unavailable' ? (
        <p data-testid="muse-search-memory-unavailable">Memory unavailable</p>
      ) : null}
      {data ? (
        <>
          {data.files.map((file) => (
            <div
              data-testid="muse-search-file"
              className="muse-search-result"
              key={`${file.space}/${file.path}`}
            >
              <strong>{file.name}</strong>
              <span>
                {file.space}/{file.path}
              </span>
            </div>
          ))}
          {data.goals.map((goal) => (
            <div data-testid="muse-search-goal" className="muse-search-result" key={goal.id}>
              <strong>{goal.title}</strong>
              <span>{goal.detail}</span>
            </div>
          ))}
          {data.ideas.map((idea) => (
            <div data-testid="muse-search-idea" className="muse-search-result" key={idea.id}>
              <strong>{idea.title}</strong>
              <span>{idea.detail}</span>
            </div>
          ))}
          {data.memory.map((memory, index) => (
            <div
              data-testid="muse-search-memory"
              className="muse-search-result"
              key={`${memory.title}-${index}`}
            >
              <strong>{memory.title}</strong>
              <span>{memory.text}</span>
            </div>
          ))}
          {empty ? <p data-testid="muse-search-none">No results.</p> : null}
        </>
      ) : null}
    </section>
  );
}
