import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import { formatDate, formatStatusLabel, getInitials } from "../../utils/adminPresentation";

const STATUS_OPTIONS = [
  { value: "all", label: "Tất cả" },
  { value: "new", label: "Mới tiếp nhận" },
  { value: "consulting", label: "Đang tư vấn" },
  { value: "done", label: "Hoàn tất" },
];

function normaliseText(value, fallback = "Chưa cập nhật") {
  return String(value || "").trim() || fallback;
}

function getLeadTopic(item) {
  const source = `${item?.subject || ""} ${item?.message || ""}`.toLowerCase();
  if (/booking|đặt lịch|lịch hẹn|booking/.test(source)) return "Booking & vận hành";
  if (/triển khai|onboard|hợp tác|mô hình|onboarding/.test(source)) return "Triển khai & hợp tác";
  if (/giá|pricing|gói|báo giá|chi phí/.test(source)) return "Báo giá & tư vấn";
  if (/hỗ trợ|lỗi|kỹ thuật|admin|portal|crm|bug/.test(source)) return "Hỗ trợ hệ thống";
  return "Liên hệ chung";
}

function getLeadTone(status) {
  if (status === "consulting") return "success";
  if (status === "done") return "default";
  return "warning";
}

function getLeadAgeMeta(createdAt) {
  if (!createdAt) return { label: "Chưa rõ thời điểm", tone: "default", minutes: 0 };
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return { label: String(createdAt), tone: "default", minutes: 0 };
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.max(0, Math.round(diffMs / 60000));
  if (minutes < 60) return { label: `${minutes || 1} phút trước`, tone: "danger", minutes };
  const hours = Math.round(minutes / 60);
  if (hours < 24) return { label: `${hours} giờ trước`, tone: hours >= 8 ? "warning" : "success", minutes };
  const days = Math.round(hours / 24);
  return { label: `${days} ngày trước`, tone: days >= 3 ? "warning" : "default", minutes };
}

function getNextAction(status) {
  if (status === "new") return "Gọi xác nhận nhu cầu lần đầu";
  if (status === "consulting") return "Hẹn bước tư vấn hoặc gửi báo giá";
  return "Lưu lịch sử chăm sóc và chuẩn bị bàn giao";
}

function getPriorityLabel(status) {
  if (status === "new") return "Ưu tiên phản hồi";
  if (status === "consulting") return "Đang nuôi dưỡng";
  return "Đã hoàn tất";
}

function buildPriorityNotes(stats) {
  return [
    stats.fresh
      ? `${stats.fresh} lead mới cần gọi hoặc trả lời trong ngày.`
      : "Không có lead mới tồn đọng cần phản hồi gấp.",
    stats.consulting
      ? `${stats.consulting} lead đang tư vấn nên cần chốt mốc follow-up tiếp theo.`
      : "Chưa có lead nào đang ở trạng thái tư vấn.",
    stats.done
      ? `${stats.done} lead đã hoàn tất có thể lưu lại lịch sử chăm sóc.`
      : "Nên đánh dấu hoàn tất cho các lead đã xử lý xong để bảng sạch hơn.",
  ];
}

function LeadMetric({ label, value, hint, tone = "default" }) {
  return (
    <article className={`admin-leads-v2-metric admin-leads-v2-metric-${tone}`}>
      <span className="admin-leads-v2-metric-label">{label}</span>
      <strong className="admin-leads-v2-metric-value">{value}</strong>
      <span className="admin-leads-v2-metric-hint">{hint}</span>
    </article>
  );
}

export default function AdminLeadsPage() {
  const [items, setItems] = useState(null);
  const [message, setMessage] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  async function load() {
    const response = await http.get("/admin/leads");
    setItems(response.data.items || []);
  }

  useEffect(() => {
    load();
  }, []);

  async function updateStatus(id, status) {
    if (!id) return;
    setIsSaving(true);
    try {
      const response = await http.put(`/admin/leads/${id}`, { status });
      setMessage(response.data.message || "Đã cập nhật trạng thái lead.");
      await load();
    } finally {
      setIsSaving(false);
    }
  }

  const stats = useMemo(() => {
    const source = items || [];
    const today = new Date().toISOString().slice(0, 10);
    return {
      total: source.length,
      fresh: source.filter((item) => item.status === "new").length,
      consulting: source.filter((item) => item.status === "consulting").length,
      done: source.filter((item) => item.status === "done").length,
      today: source.filter((item) => String(item.created_at || "").slice(0, 10) === today).length,
    };
  }, [items]);

  const rows = useMemo(() => {
    const source = items || [];
    const statusPriority = { new: 0, consulting: 1, done: 2 };
    return source
      .filter((item) => {
        const matchesStatus = filterStatus === "all" || item.status === filterStatus;
        const haystack = `${item.full_name} ${item.subject} ${item.email} ${item.phone} ${item.message}`.toLowerCase();
        const matchesKeyword = !keyword || haystack.includes(keyword.toLowerCase());
        return matchesStatus && matchesKeyword;
      })
      .sort((a, b) => {
        const statusDiff = (statusPriority[a.status] ?? 9) - (statusPriority[b.status] ?? 9);
        if (statusDiff !== 0) return statusDiff;
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      });
  }, [items, filterStatus, keyword]);

  useEffect(() => {
    if (!rows.length) {
      setSelectedId(null);
      return;
    }
    const exists = rows.some((row) => row.id === selectedId);
    if (!exists) setSelectedId(rows[0].id);
  }, [rows, selectedId]);

  const selected = useMemo(() => rows.find((item) => item.id === selectedId) || null, [rows, selectedId]);
  const freshRatio = stats.total ? Math.round((stats.fresh / stats.total) * 100) : 0;
  const priorityNotes = buildPriorityNotes(stats);

  if (!items) return <LoadingState label="Đang tải trung tâm lead..." />;

  return (
    <div className="stack-list admin-page-stack admin-leads-v2-page">
      {message ? <div className="inline-message success">{message}</div> : null}

      <section className="card admin-leads-v2-hero">
        <div className="admin-leads-v2-hero-copy">
          <span className="eyebrow">Lead workspace</span>
          <h2>Bảng điều phối lead được làm lại gọn hơn, rõ ưu tiên hơn và dễ chốt trạng thái hơn</h2>
          <p>
            Tập trung toàn bộ lead từ form liên hệ, tư vấn triển khai và hỗ trợ website vào một khu làm việc duy nhất.
            Quản trị viên có thể lọc nhanh, đọc nhu cầu, gọi phản hồi và cập nhật trạng thái ngay trên cùng một màn hình.
          </p>
          <div className="admin-leads-v2-chip-row">
            <span className="admin-leads-v2-chip">Gọn hơn</span>
            <span className="admin-leads-v2-chip">Dễ nhìn lead mới</span>
            <span className="admin-leads-v2-chip">Phân nhóm rõ</span>
            <span className="admin-leads-v2-chip">Chốt trạng thái nhanh</span>
          </div>
        </div>

        <aside className="admin-leads-v2-priority-card">
          <div className="admin-leads-v2-priority-head">
            <div>
              <span className="eyebrow">Ưu tiên trong ngày</span>
              <h3>Nhịp xử lý cần theo dõi</h3>
            </div>
            <span className="admin-leads-v2-pill">{freshRatio}% lead mới</span>
          </div>
          <ul className="admin-leads-v2-priority-list">
            {priorityNotes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <div className="admin-leads-v2-priority-footer">
            <div>
              <strong>{rows.length}</strong>
              <span>lead đang hiển thị</span>
            </div>
            <div>
              <strong>{stats.today}</strong>
              <span>lead phát sinh hôm nay</span>
            </div>
          </div>
        </aside>
      </section>

      <section className="admin-leads-v2-metrics-grid">
        <LeadMetric label="Tổng lead" value={stats.total} hint="Tất cả yêu cầu đã tiếp nhận" />
        <LeadMetric label="Mới tiếp nhận" value={stats.fresh} hint="Nên phản hồi trong ngày" tone="warning" />
        <LeadMetric label="Đang tư vấn" value={stats.consulting} hint="Đã có người theo dõi" tone="success" />
        <LeadMetric label="Hoàn tất" value={stats.done} hint="Đã chốt tư vấn hoặc hỗ trợ" />
        <LeadMetric label="Hôm nay" value={stats.today} hint="Lead mới phát sinh trong ngày" tone="primary" />
      </section>

      <section className="card admin-leads-v2-toolbar">
        <div className="admin-leads-v2-toolbar-grid">
          <label>
            Tìm theo tên, email, số điện thoại hoặc chủ đề
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Ví dụ: triển khai salon, booking, báo giá, số điện thoại..."
            />
          </label>
          <label>
            Trạng thái chăm sóc
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="admin-leads-v2-filter-row">
          {STATUS_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`admin-leads-v2-filter-pill ${filterStatus === option.value ? "active" : ""}`}
              onClick={() => setFilterStatus(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      <section className="admin-leads-v2-workspace">
        <aside className="card admin-leads-v2-queue-panel">
          <div className="admin-leads-v2-section-head">
            <div>
              <span className="eyebrow">Danh sách lead</span>
              <h3>Hàng đợi đang xử lý</h3>
            </div>
            <span className="admin-leads-v2-pill muted">{rows.length} mục</span>
          </div>

          <div className="admin-leads-v2-queue-list">
            {rows.length ? (
              rows.map((row) => {
                const ageMeta = getLeadAgeMeta(row.created_at);
                const active = selected?.id === row.id;
                return (
                  <button
                    key={row.id}
                    type="button"
                    className={`admin-leads-v2-queue-item ${active ? "active" : ""}`}
                    onClick={() => setSelectedId(row.id)}
                  >
                    <div className="admin-leads-v2-queue-top">
                      <div className="admin-leads-v2-avatar">{getInitials(row.full_name)}</div>
                      <div className="admin-leads-v2-queue-main">
                        <strong>{normaliseText(row.full_name, "Khách chưa rõ tên")}</strong>
                        <span>{getLeadTopic(row)}</span>
                      </div>
                    </div>

                    <div className="admin-leads-v2-queue-body">
                      <h4>{normaliseText(row.subject, "Yêu cầu từ website")}</h4>
                      <p>{normaliseText(row.message, "Chưa có nội dung mô tả.")}</p>
                    </div>

                    <div className="admin-leads-v2-queue-meta">
                      <span className={`status-badge ${getLeadTone(row.status)}`}>{formatStatusLabel(row.status)}</span>
                      <span className={`status-badge ${ageMeta.tone}`}>{ageMeta.label}</span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="empty-inline-note">Không có lead nào khớp bộ lọc hiện tại.</div>
            )}
          </div>
        </aside>

        <section className="card admin-leads-v2-detail-panel">
          {selected ? (
            <>
              <div className="admin-leads-v2-detail-head">
                <div>
                  <span className="eyebrow">Chi tiết lead đang xem</span>
                  <h3>{normaliseText(selected.full_name, "Khách chưa rõ tên")}</h3>
                  <p>
                    {getLeadTopic(selected)} · Gửi ngày {formatDate(selected.created_at)}
                  </p>
                </div>
                <div className="admin-leads-v2-detail-badges">
                  <span className={`status-badge ${getLeadTone(selected.status)}`}>{formatStatusLabel(selected.status)}</span>
                  <span className={`status-badge ${getLeadAgeMeta(selected.created_at).tone}`}>{getLeadAgeMeta(selected.created_at).label}</span>
                </div>
              </div>

              <div className="admin-leads-v2-contact-grid">
                <article className="admin-leads-v2-contact-card">
                  <span>Email</span>
                  <strong>{normaliseText(selected.email, "Chưa có email")}</strong>
                  {selected.email ? (
                    <a
                      className="admin-leads-v2-link-button"
                      href={`mailto:${selected.email}?subject=${encodeURIComponent(`Phản hồi: ${selected.subject || "Yêu cầu từ website"}`)}`}
                    >
                      Gửi email
                    </a>
                  ) : null}
                </article>

                <article className="admin-leads-v2-contact-card">
                  <span>Số điện thoại</span>
                  <strong>{normaliseText(selected.phone, "Chưa có số điện thoại")}</strong>
                  {selected.phone ? (
                    <a className="admin-leads-v2-link-button" href={`tel:${selected.phone}`}>
                      Gọi nhanh
                    </a>
                  ) : null}
                </article>

                <article className="admin-leads-v2-contact-card emphasis">
                  <span>Bước tiếp theo</span>
                  <strong>{getNextAction(selected.status)}</strong>
                  <small>{getPriorityLabel(selected.status)}</small>
                </article>
              </div>

              <div className="admin-leads-v2-content-grid">
                <article className="admin-leads-v2-message-card">
                  <div className="admin-leads-v2-section-head small">
                    <div>
                      <span className="eyebrow">Nội dung khách gửi</span>
                      <h4>{normaliseText(selected.subject, "Yêu cầu từ website")}</h4>
                    </div>
                    <span className="admin-leads-v2-pill muted">{selected.message?.length || 0} ký tự</span>
                  </div>
                  <p>{normaliseText(selected.message, "Chưa có nội dung mô tả.")}</p>
                </article>

                <article className="admin-leads-v2-guide-card">
                  <div className="admin-leads-v2-section-head small">
                    <div>
                      <span className="eyebrow">Gợi ý xử lý</span>
                      <h4>Checklist phản hồi</h4>
                    </div>
                  </div>
                  <ul>
                    <li>Xác nhận đúng nhu cầu, mô hình kinh doanh hoặc phạm vi hỗ trợ.</li>
                    <li>Hẹn mốc phản hồi tiếp theo nếu chưa thể chốt ngay trong lần đầu.</li>
                    <li>Cập nhật trạng thái lead sau mỗi lần liên hệ để tránh bỏ sót.</li>
                  </ul>
                </article>
              </div>

              <div className="admin-leads-v2-action-panel">
                <div>
                  <span className="eyebrow">Hành động nhanh</span>
                  <h4>Chuyển trạng thái</h4>
                </div>
                <div className="admin-leads-v2-action-row">
                  <button
                    type="button"
                    className="admin-leads-v2-action-button"
                    disabled={isSaving || selected.status === "new"}
                    onClick={() => updateStatus(selected.id, "new")}
                  >
                    Chuyển về mới tiếp nhận
                  </button>
                  <button
                    type="button"
                    className="admin-leads-v2-action-button"
                    disabled={isSaving || selected.status === "consulting"}
                    onClick={() => updateStatus(selected.id, "consulting")}
                  >
                    Đang tư vấn
                  </button>
                  <button
                    type="button"
                    className="admin-leads-v2-action-button primary"
                    disabled={isSaving || selected.status === "done"}
                    onClick={() => updateStatus(selected.id, "done")}
                  >
                    {isSaving ? "Đang cập nhật..." : "Đánh dấu hoàn tất"}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="empty-inline-note">Chưa có lead nào để hiển thị chi tiết.</div>
          )}
        </section>
      </section>
    </div>
  );
}
