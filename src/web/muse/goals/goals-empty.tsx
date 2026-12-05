import './goals-empty.css';

export type MuseGoalRow = {
  id: string;
  title: string;
  detail: string;
};

export function MuseGoalsEmpty({ rows = [] }: { rows?: MuseGoalRow[] }) {
  return (
    <section data-testid="muse-empty-goals" className="muse-goals-empty" aria-labelledby="muse-goals-title">
      <div className="muse-goals-empty-card">
        <h1 id="muse-goals-title">Goals</h1>
        <p>Goals you set will show up here.</p>
        <div data-testid="muse-empty-goals-model" className="muse-goals-empty-slot">
          {rows.length === 0 ? (
            'No goals or subgoals yet.'
          ) : (
            <div className="muse-goal-rows">
              {rows.map((row) => (
                <div className="muse-goal-row" key={row.id}>
                  <input type="checkbox" aria-label={`${row.title} complete`} disabled />
                  <div className="muse-goal-copy">
                    <div className="muse-goal-title">{row.title}</div>
                    <div className="muse-goal-detail">{row.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div data-testid="muse-empty-goal-suggestions" className="muse-goals-empty-slot">
          No suggestions yet.
        </div>
        <button type="button" disabled>
          Add goal
        </button>
      </div>
    </section>
  );
}
