import { Skeleton } from "../common/Tags";

/** Placeholder while a view loads, or the error message if loading failed. */
export function ViewLoading({ error }) {
  if (error) return <div className="v-empty">Couldn&apos;t load this page. {error.message || ""}</div>;
  return <Skeleton />;
}

/** Section with an optional heading and muted description. */
export function ViewSection({ title, description, children }) {
  return (
    <section className="v-section">
      {title && <h4>{title}</h4>}
      {description !== undefined && <p className="v-muted">{description}</p>}
      {children}
    </section>
  );
}

/** Turns a submit handler that returns a promise into one that tracks a busy flag. */
export function submitWith(setBusy, run) {
  return (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    Promise.resolve(run(form)).finally(() => setBusy(false));
  };
}
