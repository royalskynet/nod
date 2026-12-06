import { useState } from 'react';
import { navigate } from '../../lib/navigation';
import { useMuseData, type MuseLoad } from '../data';
import { museVariant, type MuseVariant } from '../layout';
import { MuseLibraryLayout } from './library';
import './library.css';

type MuseSpace = { id: string; name: string; files: number; updatedAt: string | null };
type MuseFile = {
  space: string;
  path: string;
  name: string;
  ext: string;
  size: number;
  kind: 'file' | 'media';
  updatedAt: string;
};
type SpacesResponse = { available: boolean; spaces: MuseSpace[] };
type FilesResponse = { available: boolean; files: MuseFile[]; truncated: boolean };
type Category = 'spaces' | 'documents' | 'images' | 'videos' | 'podcasts' | 'system';

const labels: Record<Category, string> = {
  spaces: 'Spaces',
  documents: 'Documents',
  images: 'Images',
  videos: 'Videos',
  podcasts: 'Podcasts',
  system: 'System files',
};
const order: Category[] = ['spaces', 'documents', 'images', 'videos', 'podcasts', 'system'];
const media: Partial<Record<Category, Set<string>>> = {
  images: new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg']),
  videos: new Set(['mp4', 'mov', 'webm', 'mkv']),
  podcasts: new Set(['mp3', 'wav', 'm4a', 'ogg']),
};

function date(value: string | null | undefined) {
  if (!value) return '';
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? '' : time.toLocaleDateString();
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function LibraryWeb({ load }: { load?: MuseLoad }) {
  const [category, setCategory] = useState<Category>('spaces');
  const [menuOpen, setMenuOpen] = useState(false);
  const [spaceFilter, setSpaceFilter] = useState<string>();
  const [openFile, setOpenFile] = useState<string>();
  const spacesState = useMuseData<SpacesResponse>('/api/muse/spaces', load);
  const spaces = spacesState.data?.spaces ?? [];
  const hasMuse = spaces.some((space) => space.id === 'muse');
  const path =
    category === 'spaces'
      ? null
      : category === 'system'
        ? hasMuse
          ? '/api/muse/library?space=muse&kind=files'
          : null
        : category === 'documents' && spaceFilter
          ? `/api/muse/library?space=${encodeURIComponent(spaceFilter)}&kind=files`
          : `/api/muse/library?kind=${media[category] ? 'media' : 'files'}`;
  const filesState = useMuseData<FilesResponse>(path, load);
  const isSpaces = category === 'spaces';
  const active = isSpaces ? spacesState : filesState;
  const error = active.error;
  const unavailable = active.data?.available === false;
  const loading = active.loading && !active.data;
  const allFiles = filesState.data?.files ?? [];
  const files =
    category === 'documents'
      ? allFiles.filter((file) => file.space !== 'muse')
      : media[category]
        ? allFiles.filter((file) => media[category]!.has(file.ext.toLowerCase()))
        : allFiles;
  const spaceName = (id: string) => spaces.find((space) => space.id === id)?.name ?? id;

  function choose(next: Category) {
    setCategory(next);
    setMenuOpen(false);
    setOpenFile(undefined);
    if (next !== 'documents') setSpaceFilter(undefined);
  }

  function copy(file: MuseFile) {
    try {
      void navigator.clipboard?.writeText(`${file.space}/${file.path}`).catch(() => {});
    } catch {}
  }

  const controls = (
    <>
      <button
        type="button"
        data-testid="muse-library-category"
        aria-haspopup="listbox"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        {labels[category]}
      </button>
      {menuOpen ? (
        <div
          data-testid="muse-library-category-menu"
          role="listbox"
          className="muse-library-category-menu"
        >
          <div className="muse-library-category-group">Files</div>
          {order.slice(0, 2).map((key) => (
            <button
              type="button"
              role="option"
              key={key}
              data-testid="muse-library-category-option"
              data-category={key}
              aria-selected={category === key}
              onClick={() => choose(key)}
            >
              {labels[key]}
            </button>
          ))}
          <div className="muse-library-category-group">Media</div>
          {order.slice(2).map((key) => (
            <button
              type="button"
              role="option"
              key={key}
              data-testid="muse-library-category-option"
              data-category={key}
              aria-selected={category === key}
              onClick={() => choose(key)}
            >
              {labels[key]}
            </button>
          ))}
        </div>
      ) : null}
      <button
        type="button"
        data-testid="muse-library-create"
        aria-label="Create"
        onClick={() => navigate('/spaces/new')}
      >
        ＋
      </button>
    </>
  );
  const categories = (
    <>
      {order.map((key) => (
        <button
          type="button"
          key={key}
          data-testid="muse-library-nav-option"
          data-category={key}
          aria-current={category === key ? 'true' : undefined}
          onClick={() => choose(key)}
        >
          {labels[key]}
        </button>
      ))}
    </>
  );

  let body = null;
  if (loading) body = <div data-testid="muse-library-loading">Loading library…</div>;
  else if (error)
    body = (
      <div data-testid="muse-library-error" role="alert">
        {errorText(error)}
      </div>
    );
  else if (unavailable)
    body = <div data-testid="muse-library-unavailable">Library is unavailable.</div>;
  else if (isSpaces) {
    body = spaces.length ? (
      <>
        {spaces.map((space) => (
          <button
            type="button"
            key={space.id}
            data-testid="muse-library-space-card"
            data-space={space.id}
            className="muse-library-space-card"
            onClick={() => {
              setCategory('documents');
              setSpaceFilter(space.id);
            }}
          >
            <span className="muse-library-card-title">{space.name}</span>
            <span>{space.files} files</span>
            <span>{date(space.updatedAt)}</span>
          </button>
        ))}
      </>
    ) : (
      <div data-testid="muse-library-empty">No items in this category.</div>
    );
  } else {
    body = files.length ? (
      <>
        {spaceFilter && category === 'documents' ? (
          <button
            type="button"
            data-testid="muse-library-space-filter"
            onClick={() => setSpaceFilter(undefined)}
          >
            {spaceName(spaceFilter)}
          </button>
        ) : null}
        {files.map((file) => {
          const key = `${file.space}/${file.path}`;
          return (
            <article data-testid="muse-library-file" className="muse-library-file" key={key}>
              <div className="muse-library-preview" aria-hidden="true">
                {file.ext.toUpperCase()}
              </div>
              <div className="muse-library-file-copy">
                <div className="muse-library-card-title">{file.name}</div>
                <div>
                  {spaceName(file.space)}/{file.path}
                </div>
                <div>
                  {file.ext.toUpperCase()} · {date(file.updatedAt)}
                </div>
              </div>
              <button
                type="button"
                data-testid="muse-library-file-more"
                aria-label="More options"
                onClick={() => setOpenFile((current) => (current === key ? undefined : key))}
              >
                ⋯
              </button>
              {openFile === key ? (
                <div data-testid="muse-library-file-menu" className="muse-library-file-menu">
                  <a
                    data-testid="muse-library-file-download"
                    download
                    href={`/api/muse/library/file?space=${encodeURIComponent(file.space)}&path=${encodeURIComponent(file.path)}`}
                  >
                    Download
                  </a>
                  <button
                    type="button"
                    data-testid="muse-library-file-copy"
                    onClick={() => copy(file)}
                  >
                    Copy path
                  </button>
                </div>
              ) : null}
            </article>
          );
        })}
      </>
    ) : (
      <div data-testid="muse-library-empty">No items in this category.</div>
    );
  }

  return (
    <MuseLibraryLayout
      categories={categories}
      controls={controls}
      content={
        <>
          {body}
          {!isSpaces && filesState.data?.truncated ? (
            <div data-testid="muse-library-truncated">Only the first files are shown.</div>
          ) : null}
        </>
      }
    />
  );
}

function LibraryApp({ load }: { load?: MuseLoad }) {
  const [segment, setSegment] = useState<'files' | 'media'>('files');
  const [spaceFilter, setSpaceFilter] = useState<string>();
  const [openRow, setOpenRow] = useState<string>();
  const spacesState = useMuseData<SpacesResponse>(
    segment === 'files' ? '/api/muse/spaces' : null,
    load,
  );
  const path =
    segment === 'media'
      ? '/api/muse/library?kind=media'
      : spaceFilter
        ? `/api/muse/library?space=${encodeURIComponent(spaceFilter)}&kind=files`
        : '/api/muse/library?kind=files';
  const filesState = useMuseData<FilesResponse>(path, load);
  const spaces = spacesState.data?.spaces ?? [];
  const files = (filesState.data?.files ?? []).filter((file) => file.space !== 'muse');
  const shownSpaces = spaceFilter
    ? []
    : spaces.filter((space) => space.id !== '_root' && space.id !== 'muse');
  const loading = filesState.loading || (segment === 'files' && spacesState.loading);
  const error = filesState.error || (segment === 'files' ? spacesState.error : undefined);
  const unavailable = filesState.data?.available === false || spacesState.data?.available === false;
  const spaceName = (id: string) => spaces.find((space) => space.id === id)?.name ?? id;
  function choose(next: 'files' | 'media') {
    setSegment(next);
    setSpaceFilter(undefined);
    setOpenRow(undefined);
  }
  function openSpace(id: string) {
    setSpaceFilter(id);
    setOpenRow(undefined);
  }
  function copy(file: MuseFile) {
    try {
      void navigator.clipboard?.writeText(`${file.space}/${file.path}`).catch(() => {});
    } catch {}
  }
  function rowMenu(key: string, file?: MuseFile, space?: MuseSpace) {
    if (openRow !== key) return null;
    return (
      <div data-testid="muse-library-row-menu" className="muse-library-row-menu">
        {file ? (
          <>
            <a
              data-testid="muse-library-file-download"
              download
              href={`/api/muse/library/file?space=${encodeURIComponent(file.space)}&path=${encodeURIComponent(file.path)}`}
            >
              Download
            </a>
            <button type="button" data-testid="muse-library-file-copy" onClick={() => copy(file)}>
              Copy path
            </button>
          </>
        ) : space ? (
          <button
            type="button"
            data-testid="muse-library-space-open"
            onClick={() => openSpace(space.id)}
          >
            Open
          </button>
        ) : null}
      </div>
    );
  }
  const rows: Array<{
    key: string;
    kind: 'space' | 'file';
    title: string;
    sub: string;
    space?: MuseSpace;
    file?: MuseFile;
  }> = [];
  for (const space of shownSpaces)
    rows.push({ key: `space:${space.id}`, kind: 'space', title: space.name, sub: 'Space', space });
  for (const file of files)
    rows.push({
      key: `file:${file.space}/${file.path}`,
      kind: 'file',
      title: file.name,
      sub: file.ext ? file.ext.toUpperCase() : 'File',
      file,
    });
  return (
    <div className="muse-library-app">
      <div role="tablist" data-testid="muse-library-segments" className="muse-library-segments">
        {(['files', 'media'] as const).map((key) => (
          <button
            type="button"
            role="tab"
            key={key}
            data-testid="muse-library-segment"
            data-segment={key}
            aria-selected={segment === key}
            onClick={() => choose(key)}
          >
            {key === 'files' ? 'Files' : 'Media'}
          </button>
        ))}
      </div>
      {spaceFilter ? (
        <button
          type="button"
          data-testid="muse-library-space-filter"
          onClick={() => setSpaceFilter(undefined)}
        >
          {spaceName(spaceFilter)}
        </button>
      ) : null}
      {loading ? <div data-testid="muse-library-loading">Loading library…</div> : null}
      {!loading && error ? (
        <div data-testid="muse-library-error" role="alert">
          {errorText(error)}
        </div>
      ) : null}
      {!loading && !error && unavailable ? (
        <div data-testid="muse-library-unavailable">Library is unavailable.</div>
      ) : null}
      {!loading && !error && !unavailable ? (
        rows.length ? (
          <ul data-testid="muse-library-list" className="muse-library-app-list">
            {rows.map((row) => (
              <li
                data-testid="muse-library-row"
                data-kind={row.kind}
                data-space={row.space?.id}
                className="muse-library-app-row"
                key={row.key}
              >
                <span className="muse-library-row-icon" aria-hidden="true">
                  {row.kind === 'space' ? '▦' : '□'}
                </span>
                {row.space ? (
                  <button
                    type="button"
                    data-testid="muse-library-row-open"
                    className="muse-library-row-main"
                    onClick={() => openSpace(row.space!.id)}
                  >
                    <strong>{row.title}</strong>
                    <span>{row.sub}</span>
                  </button>
                ) : (
                  <div className="muse-library-row-main">
                    <strong>{row.title}</strong>
                    <span>{row.sub}</span>
                  </div>
                )}
                <button
                  type="button"
                  data-testid="muse-library-row-more"
                  aria-label="More options"
                  onClick={() =>
                    setOpenRow((current) => (current === row.key ? undefined : row.key))
                  }
                >
                  ⋯
                </button>
                {rowMenu(row.key, row.file, row.space)}
              </li>
            ))}
          </ul>
        ) : (
          <div data-testid="muse-library-empty">No items in this category.</div>
        )
      ) : null}
      {filesState.data?.truncated ? (
        <div data-testid="muse-library-truncated">Only the first files are shown.</div>
      ) : null}
    </div>
  );
}

export function MuseLibraryPage({ load, variant }: { load?: MuseLoad; variant?: MuseVariant }) {
  const actual = variant ?? museVariant();
  return (
    <div data-testid="muse-library-page" data-variant={actual}>
      <section data-testid="muse-library-content">
        {actual === 'app' ? <LibraryApp load={load} /> : <LibraryWeb load={load} />}
      </section>
    </div>
  );
}
