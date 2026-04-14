import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";

const STATUS_META = {
  pending: { label: "Chờ duyệt", tone: "warning" },
  approved: { label: "Đã duyệt", tone: "success" },
  rejected: { label: "Từ chối", tone: "danger" },
};

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("vi-VN");
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function countDays(start, end) {
  if (!start || !end) return 0;
  const startDate = new Date(start);
  const endDate = new Date(end);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return 0;
  const diff = endDate.setHours(0, 0, 0, 0) - startDate.setHours(0, 0, 0, 0);
  return Math.floor(diff / 86400000) + 1;
}

export default function ProviderLeaveRequestsPage() {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  const [reviewNote, setReviewNote] = useState("");
  const [savingStatus, setSavingStatus] = useState("");

  async function load() {
    const response = await http.get("/provider/leave-requests");
    const items = Array.isArray(response.data?.items) ? response.data.items : [];
    setData({ items });
    if (items.length && !items.some((item) => item.id === selectedId)) {
      setSelectedId(items[0].id);
      setReviewNote(items[0].review_note || "");
    }
    if (!items.length) {
      setSelectedId(null);
      setReviewNote("");
    }
  }

  useEffect(() => {
    load().catch((error) => {
      setMessage(error.response?.data?.message || "Không thể tải yêu cầu nghỉ phép.");
      setData({ items: [] });
    });
  }, []);

  const items = data?.items || [];

  const filteredItems = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchStatus = statusFilter === "all" ? true : item.status === statusFilter;
      const matchKeyword = !keyword
        ? true
        : [item.staff_name, item.specialty, item.reason, item.reviewed_by_name]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(keyword);
      return matchStatus && matchKeyword;
    });
  }, [items, query, statusFilter]);

  const selectedItem = useMemo(() => {
    if (!filteredItems.length) return null;
    return filteredItems.find((item) => item.id === selectedId) || filteredItems[0];
  }, [filteredItems, selectedId]);

  useEffect(() => {
    if (selectedItem) {
      setSelectedId(selectedItem.id);
      setReviewNote(selectedItem.review_note || "");
    }
  }, [selectedItem?.id]);

  const stats = useMemo(() => {
    const pending = items.filter((item) => item.status === "pending").length;
    const approved = items.filter((item) => item.status === "approved").length;
    const rejected = items.filter((item) => item.status === "rejected").length;
    const totalDays = items.reduce((sum, item) => sum + countDays(item.start_date, item.end_date), 0);
    return {
      total: items.length,
      pending,
      approved,
      rejected,
      totalDays,
    };
  }, [items]);

  async function handleUpdateStatus(status) {
    if (!selectedItem) return;
    try {
      setSavingStatus(status);
      const response = await http.put(`/provider/leave-requests/${selectedItem.id}`, {
        status,
        review_note: reviewNote,
      });
      setMessage(response.data?.message || "Đã cập nhật yêu cầu nghỉ phép.");
      await load();
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể cập nhật yêu cầu nghỉ phép.");
    } finally {
      setSavingStatus("");
    }
  }

  if (!data && !message) return <LoadingState />;

  return (
    <div className="provider-leave-page">
      {message ? (
        <div className={`provider-page-message ${message.includes("Không thể") ? "is-error" : "is-success"}`}>
          {message}
        </div>
      ) : null}

      <section className="provider-leave-hero card">
        <div className="provider-leave-hero__content">
          <span className="provider-page-eyebrow">Leave management</span>
          <h1>Quản lý nghỉ phép gọn hơn, rõ hơn và đủ nhanh để không vỡ lịch vận hành.</h1>
          <p>
            Theo dõi yêu cầu nghỉ của đội ngũ, duyệt nhanh theo trạng thái và để lại ghi chú rõ ràng để staff nhìn thấy phản hồi ngay trong portal.
          </p>
          <div className="provider-leave-hero__actions">
            <button type="button" className="button primary" onClick={() => load().catch(() => {})}>Làm mới yêu cầu</button>
            <span className="provider-inline-chip">Ưu tiên xử lý yêu cầu chờ duyệt trước ca làm gần nhất</span>
          </div>
        </div>

        <div className="provider-leave-hero__summary">
          <div className="provider-summary-card provider-summary-card--soft">
            <span className="provider-summary-card__label">Tổng yêu cầu</span>
            <strong>{stats.total}</strong>
            <small>Tất cả đơn nghỉ của nhân sự</small>
          </div>
          <div className="provider-summary-card provider-summary-card--warning">
            <span className="provider-summary-card__label">Chờ duyệt</span>
            <strong>{stats.pending}</strong>
            <small>Cần phản hồi sớm</small>
          </div>
          <div className="provider-summary-card provider-summary-card--success">
            <span className="provider-summary-card__label">Đã duyệt</span>
            <strong>{stats.approved}</strong>
            <small>Đã cập nhật cho staff</small>
          </div>
          <div className="provider-summary-card provider-summary-card--neutral">
            <span className="provider-summary-card__label">Tổng ngày nghỉ</span>
            <strong>{stats.totalDays}</strong>
            <small>Tính trên toàn bộ yêu cầu</small>
          </div>
        </div>
      </section>

      <section className="provider-leave-toolbar card">
        <div className="provider-toolbar-field provider-toolbar-field--wide">
          <label htmlFor="leave-search">Tìm nhân sự hoặc lý do nghỉ</label>
          <input
            id="leave-search"
            type="text"
            placeholder="Tên nhân sự, chuyên môn, lý do nghỉ..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="provider-toolbar-field">
          <label htmlFor="leave-status">Trạng thái</label>
          <select id="leave-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="all">Tất cả trạng thái</option>
            <option value="pending">Chờ duyệt</option>
            <option value="approved">Đã duyệt</option>
            <option value="rejected">Từ chối</option>
          </select>
        </div>
        <div className="provider-toolbar-meta">
          <span>{filteredItems.length} yêu cầu hiển thị</span>
          <button
            type="button"
            className="button ghost"
            onClick={() => {
              setQuery("");
              setStatusFilter("all");
            }}
          >
            Xóa lọc
          </button>
        </div>
      </section>

      <section className="provider-leave-grid">
        <div className="provider-leave-list card">
          <div className="provider-card-head">
            <div>
              <h2>Danh sách yêu cầu</h2>
              <p>Chọn từng yêu cầu để xem khung ngày nghỉ, lý do và xử lý ngay ở panel bên phải.</p>
            </div>
          </div>

          {filteredItems.length ? (
            <div className="provider-request-list">
              {filteredItems.map((item) => {
                const statusMeta = STATUS_META[item.status] || STATUS_META.pending;
                const dayCount = countDays(item.start_date, item.end_date);
                const isActive = selectedItem?.id === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={`provider-request-item ${isActive ? "is-active" : ""}`}
                    onClick={() => {
                      setSelectedId(item.id);
                      setReviewNote(item.review_note || "");
                    }}
                  >
                    <div className="provider-request-item__top">
                      <div>
                        <strong>{item.staff_name || "Nhân sự chưa rõ"}</strong>
                        <span>{item.specialty || "Chưa cập nhật chuyên môn"}</span>
                      </div>
                      <span className={`provider-status-badge is-${statusMeta.tone}`}>{statusMeta.label}</span>
                    </div>
                    <div className="provider-request-item__dates">
                      <span>{formatDate(item.start_date)} → {formatDate(item.end_date)}</span>
                      <small>{dayCount} ngày</small>
                    </div>
                    <p>{item.reason || "Chưa có lý do nghỉ."}</p>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="provider-empty-state">
              <strong>Chưa có yêu cầu phù hợp</strong>
              <p>Thử đổi từ khóa hoặc trạng thái để xem thêm đơn nghỉ phép khác.</p>
            </div>
          )}
        </div>

        <aside className="provider-leave-detail card">
          {selectedItem ? (
            <>
              <div className="provider-card-head provider-card-head--detail">
                <div>
                  <h2>{selectedItem.staff_name || "Chi tiết yêu cầu"}</h2>
                  <p>{selectedItem.specialty || "Chưa cập nhật chuyên môn"}</p>
                </div>
                <span className={`provider-status-badge is-${(STATUS_META[selectedItem.status] || STATUS_META.pending).tone}`}>
                  {(STATUS_META[selectedItem.status] || STATUS_META.pending).label}
                </span>
              </div>

              <div className="provider-detail-section provider-detail-grid">
                <div>
                  <span className="provider-detail-label">Bắt đầu</span>
                  <strong>{formatDate(selectedItem.start_date)}</strong>
                </div>
                <div>
                  <span className="provider-detail-label">Kết thúc</span>
                  <strong>{formatDate(selectedItem.end_date)}</strong>
                </div>
                <div>
                  <span className="provider-detail-label">Số ngày</span>
                  <strong>{countDays(selectedItem.start_date, selectedItem.end_date)} ngày</strong>
                </div>
                <div>
                  <span className="provider-detail-label">Gửi lúc</span>
                  <strong>{formatDateTime(selectedItem.created_at)}</strong>
                </div>
              </div>

              <div className="provider-detail-section">
                <span className="provider-detail-label">Lý do nghỉ</span>
                <p className="provider-detail-note">{selectedItem.reason || "Nhân sự chưa ghi lý do nghỉ."}</p>
              </div>

              <div className="provider-detail-section">
                <label className="provider-detail-label" htmlFor="leave-review-note">Ghi chú phản hồi</label>
                <textarea
                  id="leave-review-note"
                  value={reviewNote}
                  onChange={(event) => setReviewNote(event.target.value)}
                  rows={5}
                  placeholder="Ghi chú để staff hiểu rõ lý do duyệt hoặc từ chối..."
                />
              </div>

              <div className="provider-detail-section provider-review-meta">
                <div>
                  <span className="provider-detail-label">Người duyệt gần nhất</span>
                  <strong>{selectedItem.reviewed_by_name || "Chưa có"}</strong>
                </div>
                <div>
                  <span className="provider-detail-label">Cập nhật cuối</span>
                  <strong>{formatDateTime(selectedItem.updated_at)}</strong>
                </div>
              </div>

              <div className="provider-leave-actions">
                <button
                  type="button"
                  className="button primary"
                  disabled={savingStatus === "approved"}
                  onClick={() => handleUpdateStatus("approved")}
                >
                  {savingStatus === "approved" ? "Đang duyệt..." : "Duyệt yêu cầu"}
                </button>
                <button
                  type="button"
                  className="button secondary"
                  disabled={savingStatus === "rejected"}
                  onClick={() => handleUpdateStatus("rejected")}
                >
                  {savingStatus === "rejected" ? "Đang từ chối..." : "Từ chối"}
                </button>
                <button
                  type="button"
                  className="button ghost"
                  disabled={savingStatus === "pending"}
                  onClick={() => handleUpdateStatus("pending")}
                >
                  {savingStatus === "pending" ? "Đang đặt lại..." : "Đặt lại chờ duyệt"}
                </button>
              </div>
            </>
          ) : (
            <div className="provider-empty-state provider-empty-state--detail">
              <strong>Chưa có yêu cầu nào</strong>
              <p>Khi staff gửi nghỉ phép, bạn sẽ xem và phản hồi ngay tại đây.</p>
            </div>
          )}
        </aside>
      </section>
    </div>
  );
}
