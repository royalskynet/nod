import './goals-empty.css';

export function MuseGoalsEmpty() {
  return (
    <section data-testid="muse-empty-goals" className="muse-goals-empty" aria-labelledby="muse-goals-title">
      <div className="muse-goals-empty-card">
        <h1 id="muse-goals-title">Goals</h1>
        <p>Goals you set will show up here.</p>
        <div data-testid="muse-empty-goals-model" className="muse-goals-empty-slot">
          No goals or subgoals yet.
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
