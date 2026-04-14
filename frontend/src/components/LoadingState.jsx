export default function LoadingState({ label = "Đang tải dữ liệu...", compact = false }) {
  return (
    <div className={`loading-shell loading-shell-pro ${compact ? "compact" : ""}`}>
      <div className="loading-bar lg" />
      <div className="loading-bar md" />
      <div className="loading-grid">
        <div className="loading-card" />
        <div className="loading-card" />
        <div className="loading-card" />
      </div>
      <p>{label}</p>
    </div>
  );
}
