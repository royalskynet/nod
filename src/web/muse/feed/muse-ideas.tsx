import { Children, type ReactNode } from 'react';
import './muse-ideas.css';

export function MuseIdeas({
  children,
  databaseHref,
  scheduleIdeas,
}: {
  children?: ReactNode;
  databaseHref?: string;
  scheduleIdeas?: ReactNode;
}) {
  const hasChildren = Children.toArray(children).length > 0;
  const hasScheduleIdeas = scheduleIdeas !== undefined && scheduleIdeas !== null;
  const hasDatabaseHref = databaseHref !== undefined;
  const empty = !hasChildren && !hasScheduleIdeas && !hasDatabaseHref;

  return (
    <section data-testid="muse-ideas-list" className="muse-ideas-list" aria-label="想法">
      {hasScheduleIdeas ? (
        <div data-testid="muse-schedule-ideas" className="muse-schedule-ideas">
          {scheduleIdeas}
        </div>
      ) : null}
      {hasChildren ? children : null}
      {hasDatabaseHref ? (
        <a
          data-testid="muse-ideas-database-link"
          className="muse-ideas-database-link"
          href={databaseHref}
        >
          開啟資料庫
        </a>
      ) : null}
      {empty ? <p className="muse-ideas-empty">還沒有項目。</p> : null}
    </section>
  );
}
