import './goals-empty.css';

export function MuseGoalsEmpty() {
  return (
    <section data-testid="muse-empty-goals" className="muse-goals-empty" aria-labelledby="muse-goals-title">
      <div className="muse-goals-empty-card">
        <h1 id="muse-goals-title">Goals</h1>
        <p>Goals you set will show up here.</p>
        <button type="button" disabled>
          Add goal
        </button>
      </div>
    </section>
  );
}
