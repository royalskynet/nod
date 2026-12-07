import './goals-empty.css';

export type MuseGoalRow = {
  id: string;
  title: string;
  detail: string;
};

export function MuseGoalsEmpty({ rows = [] }: { rows?: MuseGoalRow[] }) {
  return (
    <section
      data-testid="muse-empty-goals"
      className="muse-goals-empty"
      aria-labelledby="muse-goals-title"
    >
      <div className="muse-goals-empty-card">
        <h1 id="muse-goals-title">目標</h1>
        <p>你設定的目標會顯示在這裡。</p>
        <div data-testid="muse-empty-goals-model" className="muse-goals-empty-slot">
          {rows.length === 0 ? (
            '還沒有目標或子目標。'
          ) : (
            <div className="muse-goal-rows">
              {rows.map((row) => (
                <div className="muse-goal-row" key={row.id}>
                  <input type="checkbox" aria-label={`${row.title} 已完成`} disabled />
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
          還沒有建議。
        </div>
        <button type="button" disabled>
          新增目標
        </button>
      </div>
    </section>
  );
}
