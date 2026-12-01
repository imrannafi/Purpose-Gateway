/** Card-shaped loading placeholder used while a module page loads. */
export default function Skeleton({ height = 280 }) {
  return <div className="card skeleton" style={{ height }} />;
}
