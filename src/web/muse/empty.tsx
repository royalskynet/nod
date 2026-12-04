export function MuseEmptyState({ title }: { title: string }) {
  return (
    <section className="muse-empty-state" aria-labelledby="muse-empty-title">
      <h1 id="muse-empty-title">{title}</h1>
    </section>
  );
}
