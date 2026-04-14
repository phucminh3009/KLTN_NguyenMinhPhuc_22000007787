export default function StatCard({ label, value, hint, tone = "default" }) {
  return (
    <article className={`stat-card stat-card-pro ${tone}`}>
      <div className="stat-card-topline" />
      <span>{label}</span>
      <strong>{value}</strong>
      {hint ? <small>{hint}</small> : null}
    </article>
  );
}
