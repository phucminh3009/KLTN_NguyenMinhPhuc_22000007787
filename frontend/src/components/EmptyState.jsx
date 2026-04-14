export default function EmptyState({ title, description, action = null }) {
  return (
    <div className="empty-state empty-state-pro">
      <div className="empty-state-icon">✦</div>
      <h3>{title}</h3>
      {description ? <p>{description}</p> : null}
      {action ? <div className="empty-state-action">{action}</div> : null}
    </div>
  );
}
