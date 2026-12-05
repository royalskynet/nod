import type { ReactNode } from 'react';
import './library.css';

type MuseLibraryLayoutProps = {
  categories?: ReactNode;
  content: ReactNode;
  controls?: ReactNode;
  sharing?: ReactNode;
  artifactDrawer?: ReactNode;
};

export function MuseLibraryLayout({
  categories,
  content,
  controls,
  sharing,
  artifactDrawer,
}: MuseLibraryLayoutProps) {
  return (
    <div className="muse-library-layout">
      <aside
        data-testid="muse-library-nav"
        className="muse-library-nav"
        aria-label="Library categories"
      >
        {categories ?? (
          <div data-testid="muse-empty-library-categories" className="muse-library-empty">
            No categories yet.
          </div>
        )}
      </aside>
      <div className="muse-library-main">
        {controls != null ? (
          <div data-testid="muse-library-controls" className="muse-library-controls">
            {controls}
          </div>
        ) : null}
        <section data-testid="muse-library-content" className="muse-library-content">
          {content}
        </section>
        {sharing != null ? (
          <div className="muse-library-sharing">{sharing}</div>
        ) : (
          <div data-testid="muse-empty-sharing" className="muse-library-empty">
            No shared spaces yet.
          </div>
        )}
      </div>
      {artifactDrawer != null ? (
        <aside
          data-testid="muse-artifact-drawer"
          className="muse-artifact-drawer"
          aria-label="Artifact preview"
        >
          {artifactDrawer}
        </aside>
      ) : null}
    </div>
  );
}
