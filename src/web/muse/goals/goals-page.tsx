import { FormEvent, useState } from 'react';
import { useMuseData, type MuseLoad } from '../data';
import './goals-empty.css';

type MuseGoal = {
  id: string;
  title: string;
  detail: string;
  done: boolean;
  createdAt: string;
  updatedAt: string;
};

type GoalsResponse = {
  available: boolean;
  invalid: boolean;
  goals: MuseGoal[];
};

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function MuseGoalsPage({ load }: { load?: MuseLoad }) {
  const { data, error, loading, refresh } = useMuseData<GoalsResponse>('/api/muse/goals', load);
  const [title, setTitle] = useState('');
  const [writeError, setWriteError] = useState<string>();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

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
    if (await mutate('/api/muse/goals', { method: 'POST', body: JSON.stringify({ title: value }) }))
      setTitle('');
  }

  function toggle(goal: MuseGoal) {
    void mutate(`/api/muse/goals/${encodeURIComponent(goal.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ done: !goal.done }),
    });
  }

  function remove(goal: MuseGoal) {
    void mutate(`/api/muse/goals/${encodeURIComponent(goal.id)}`, { method: 'DELETE' });
  }

  function section(name: 'tracking' | 'done', heading: string, rows: MuseGoal[]) {
    if (!rows.length) return null;
    const open = expanded[name] === true;
    const visible = open ? rows : rows.slice(0, 4);
    return (
      <section data-testid="muse-goals-section" data-section={name} className="muse-goals-section">
        <h2>
          <span
            data-testid="muse-goals-dot"
            aria-hidden="true"
            className={`muse-goals-dot is-${name}`}
          />
          {heading}
        </h2>
        {visible.map((goal) => (
          <div data-testid="muse-goal-row" className="muse-goal-row" key={goal.id}>
            <input
              type="checkbox"
              data-testid="muse-goal-done"
              checked={goal.done}
              aria-label={`${goal.title} complete`}
              onChange={() => toggle(goal)}
            />
            <div className="muse-goal-copy">
              <div className="muse-goal-title">{goal.title}</div>
              {goal.detail ? <div className="muse-goal-detail">{goal.detail}</div> : null}
            </div>
            <button
              type="button"
              data-testid="muse-goal-delete"
              aria-label="Delete goal"
              onClick={() => remove(goal)}
            >
              ×
            </button>
          </div>
        ))}
        {!open && rows.length > 4 ? (
          <button
            type="button"
            data-testid="muse-goals-more"
            className="muse-goals-more"
            onClick={() => setExpanded((current) => ({ ...current, [name]: true }))}
          >
            Show {rows.length - 4} more
          </button>
        ) : null}
      </section>
    );
  }

  const goals = data?.goals ?? [];
  const tracking = goals.filter((goal) => !goal.done);
  const done = goals.filter((goal) => goal.done);
  const readFailed = !!error;
  const form = (
    <form data-testid="muse-goal-form" className="muse-goal-form" onSubmit={submit}>
      <input
        data-testid="muse-goal-input"
        aria-label="New goal"
        maxLength={200}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <button type="submit" data-testid="muse-goal-add">
        Add goal
      </button>
    </form>
  );

  return (
    <section
      data-testid="muse-empty-goals"
      className="muse-goals-page"
      aria-labelledby="muse-goals-title"
    >
      <h1 id="muse-goals-title" data-testid="muse-page-title">
        Goals
      </h1>
      {writeError ? (
        <div data-testid="muse-goals-error" className="muse-goals-error" role="alert">
          {writeError}
        </div>
      ) : null}
      {loading && !data ? (
        <div data-testid="muse-goals-loading" className="muse-goals-state">
          Loading goals…
        </div>
      ) : readFailed ? (
        <div data-testid="muse-goals-error" className="muse-goals-error" role="alert">
          {error}
        </div>
      ) : data?.available === false ? (
        <div data-testid="muse-goals-unavailable" className="muse-goals-state">
          Goals are unavailable in this workspace.
        </div>
      ) : data?.invalid ? (
        <div data-testid="muse-goals-invalid" className="muse-goals-error" role="alert">
          muse/goals.json could not be read.
        </div>
      ) : (
        <>
          {goals.length === 0 ? (
            <div data-testid="muse-goals-none" className="muse-goals-state">
              No goals yet.
            </div>
          ) : (
            <>
              {section('tracking', 'Tracking', tracking)}
              {section('done', 'Done', done)}
            </>
          )}
          {form}
        </>
      )}
    </section>
  );
}
