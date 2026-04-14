import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import EmptyState from "../../components/EmptyState";
import "./NotificationsPage.css";

const FILTERS = [
  { key: "all", label: "Tất cả" },
  { key: "unread", label: "Chưa đọc" },
  { key: "booking", label: "Booking" },
  { key: "payment", label: "Thanh toán" },
  { key: "security", label: "Bảo mật" },
  { key: "system", label: "Hệ thống" },
];

const TYPE_META = {
  booking: {
    label: "Booking",
    tone: "booking",
    helper: "Xem lại lịch hẹn, thay đổi trạng thái và các cập nhật từ đối tác.",
    action: "Xem lịch hẹn",
  },
  payment: {
    label: "Thanh toán",
    tone: "payment",
    helper: "Kiểm tra giao dịch, cọc, xác nhận thanh toán và các mốc cần xử lý.",
    action: "Kiểm tra thanh toán",
  },
  security: {
    label: "Bảo mật",
    tone: "security",
    helper: "Rà soát tài khoản, đăng nhập và các thay đổi quan trọng trên hồ sơ.",
    action: "Rà soát tài khoản",
  },
  system: {
    label: "Hệ thống",
    tone: "system",
    helper: "Thông báo chung từ nền tảng, chính sách mới hoặc cập nhật tính năng.",
    action: "Mở chi tiết",
  },
  general: {
    label: "Thông báo",
    tone: "general",
    helper: "Nội dung tổng hợp để bạn không bỏ lỡ việc cần làm.",
    action: "Mở chi tiết",
  },
};

function getTypeMeta(type) {
  return TYPE_META[String(type || "").toLowerCase()] || TYPE_META.general;
}

function isUnread(item) {
  return Number(item?.is_read) !== 1;
}

function formatDateTime(value) {
  if (!value) return "Vừa xong";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRelative(value) {
  if (!value) return "Mới cập nhật";
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return "Mới cập nhật";
  const diffMinutes = Math.max(1, Math.floor((Date.now() - then) / (1000 * 60)));
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);
  if (diffMinutes < 60) return diffMinutes === 1 ? "1 phút trước" : `${diffMinutes} phút trước`;
  if (diffHours < 24) return `${diffHours} giờ trước`;
  if (diffDays < 7) return `${diffDays} ngày trước`;
  return formatDateTime(value);
}

function NotificationIcon({ tone = "general" }) {
  return (
    <span className={`customer-notify-v2__icon tone-${tone}`} aria-hidden="true">
      {tone === "booking" ? "📅" : tone === "payment" ? "💳" : tone === "security" ? "🔐" : tone === "system" ? "🔔" : "✦"}
    </span>
  );
}

export default function NotificationsPage() {
  const [items, setItems] = useState(null);
  const [filterKey, setFilterKey] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function load() {
    const response = await http.get("/notifications", { params: { limit: 80 } });
    const nextItems = response.data?.items || [];
    setItems(nextItems);
    setSelectedId((current) => {
      if (current && nextItems.some((item) => item.id === current)) return current;
      return nextItems[0]?.id || null;
    });
  }

  useEffect(() => {
    load().catch(() => setItems([]));
  }, []);

  async function markRead(id) {
    if (!id) return;
    setIsSubmitting(true);
    try {
      await http.post(`/notifications/${id}/read`);
      await load();
    } finally {
      setIsSubmitting(false);
    }
  }

  async function markAllRead() {
    if (!items?.some(isUnread)) return;
    setIsSubmitting(true);
    try {
      await http.post("/notifications/read-all");
      await load();
    } finally {
      setIsSubmitting(false);
    }
  }

  const stats = useMemo(() => {
    const source = items || [];
    return {
      total: source.length,
      unread: source.filter(isUnread).length,
      booking: source.filter((item) => String(item.type || "").toLowerCase() === "booking").length,
      payment: source.filter((item) => String(item.type || "").toLowerCase() === "payment").length,
      latest: source[0]?.created_at || null,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return (items || []).filter((item) => {
      const itemType = String(item.type || "").toLowerCase();
      if (filterKey === "unread" && !isUnread(item)) return false;
      if (filterKey !== "all" && filterKey !== "unread" && itemType !== filterKey) return false;
      if (!normalizedQuery) return true;
      return [item.title, item.message, item.type]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedQuery));
    });
  }, [filterKey, items, query]);

  const selectedItem = useMemo(() => {
    if (!filteredItems.length) return null;
    return filteredItems.find((item) => item.id === selectedId) || filteredItems[0];
  }, [filteredItems, selectedId]);

  const priorityItems = useMemo(() => (items || []).filter(isUnread).slice(0, 3), [items]);

  useEffect(() => {
    if (selectedItem?.id && selectedItem.id !== selectedId) {
      setSelectedId(selectedItem.id);
    }
  }, [selectedId, selectedItem]);

  if (!items) return <LoadingState />;

  return (
    <div className="customer-notify-v2">
      <section className="customer-notify-v2__hero">
        <div className="customer-notify-v2__hero-main">
          <span className="customer-notify-v2__eyebrow">Thông báo khách hàng</span>
          <h1>Đọc thông báo nhanh hơn, ít rối hơn và dễ xử lý hơn</h1>
          <p>
            Booking, thanh toán và cập nhật tài khoản được gom vào một giao diện sáng, rõ trạng thái, có ô tìm kiếm và
            khung chi tiết ngay bên phải để bạn thao tác nhanh hơn.
          </p>

          <div className="customer-notify-v2__hero-actions">
            <button
              type="button"
              className="customer-notify-v2__primary-button"
              onClick={markAllRead}
              disabled={!stats.unread || isSubmitting}
            >
              Đánh dấu tất cả đã đọc
            </button>
            <span>{stats.unread ? `${stats.unread} mục chưa đọc cần ưu tiên` : "Bạn đã đọc hết toàn bộ thông báo"}</span>
          </div>

          <div className="customer-notify-v2__stats-row">
            <article>
              <span>Tổng thông báo</span>
              <strong>{stats.total}</strong>
            </article>
            <article>
              <span>Chưa đọc</span>
              <strong>{stats.unread}</strong>
            </article>
            <article>
              <span>Booking & thanh toán</span>
              <strong>{stats.booking + stats.payment}</strong>
            </article>
            <article>
              <span>Cập nhật gần nhất</span>
              <strong>{stats.latest ? formatRelative(stats.latest) : "Chưa có"}</strong>
            </article>
          </div>
        </div>

        <aside className="customer-notify-v2__hero-side">
          <div className="customer-notify-v2__side-head">
            <div>
              <span className="customer-notify-v2__eyebrow small">Ưu tiên đọc trước</span>
              <h3>Các mục chưa đọc</h3>
            </div>
            <strong>{stats.unread}</strong>
          </div>

          {priorityItems.length ? (
            <div className="customer-notify-v2__priority-list">
              {priorityItems.map((item) => {
                const meta = getTypeMeta(item.type);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="customer-notify-v2__priority-item"
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="customer-notify-v2__priority-top">
                      <NotificationIcon tone={meta.tone} />
                      <span className={`customer-notify-v2__tag tone-${meta.tone}`}>{meta.label}</span>
                    </div>
                    <strong>{item.title}</strong>
                    <p>{item.message}</p>
                    <small>{formatRelative(item.created_at)}</small>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="customer-notify-v2__empty-priority">
              <strong>Không còn mục gấp</strong>
              <p>Hiện tại toàn bộ thông báo của bạn đã được xem.</p>
            </div>
          )}
        </aside>
      </section>

      <section className="customer-notify-v2__toolbar">
        <div className="customer-notify-v2__filters">
          {FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              className={`customer-notify-v2__filter ${filterKey === filter.key ? "is-active" : ""}`}
              onClick={() => setFilterKey(filter.key)}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <div className="customer-notify-v2__search-wrap">
          <input
            className="customer-notify-v2__search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tiêu đề, nội dung hoặc nhóm thông báo..."
          />
          <span>{filteredItems.length} mục hiển thị</span>
        </div>
      </section>

      {!filteredItems.length ? (
        <section className="customer-notify-v2__empty card-like">
          <EmptyState title="Không có thông báo phù hợp" description="Hãy đổi bộ lọc hoặc từ khóa để xem lại danh sách." />
        </section>
      ) : (
        <section className="customer-notify-v2__workspace">
          <div className="customer-notify-v2__list-panel">
            <div className="customer-notify-v2__panel-head">
              <div>
                <span className="customer-notify-v2__eyebrow small">Danh sách thông báo</span>
                <h3>Nhìn rõ trạng thái và chọn nhanh từng mục</h3>
              </div>
              <strong>{filteredItems.length}</strong>
            </div>

            <div className="customer-notify-v2__list">
              {filteredItems.map((item) => {
                const meta = getTypeMeta(item.type);
                const unread = isUnread(item);
                const active = selectedItem?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`customer-notify-v2__item ${active ? "is-active" : ""} ${unread ? "is-unread" : "is-read"}`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="customer-notify-v2__item-top">
                      <div className="customer-notify-v2__item-meta">
                        <NotificationIcon tone={meta.tone} />
                        <span className={`customer-notify-v2__tag tone-${meta.tone}`}>{meta.label}</span>
                      </div>
                      <span className="customer-notify-v2__time">{formatRelative(item.created_at)}</span>
                    </div>

                    <h4>{item.title}</h4>
                    <p>{item.message}</p>

                    <div className="customer-notify-v2__item-foot">
                      <span className={`customer-notify-v2__status ${unread ? "pending" : "done"}`}>
                        {unread ? "Chưa đọc" : "Đã đọc"}
                      </span>
                      <span>{meta.action}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <aside className="customer-notify-v2__detail-panel">
            {selectedItem ? (
              (() => {
                const meta = getTypeMeta(selectedItem.type);
                const unread = isUnread(selectedItem);
                return (
                  <div className="customer-notify-v2__detail-card">
                    <div className="customer-notify-v2__detail-top">
                      <div className="customer-notify-v2__detail-meta">
                        <NotificationIcon tone={meta.tone} />
                        <span className={`customer-notify-v2__tag tone-${meta.tone}`}>{meta.label}</span>
                      </div>
                      <span className={`customer-notify-v2__status ${unread ? "pending" : "done"}`}>
                        {unread ? "Chưa đọc" : "Đã đọc"}
                      </span>
                    </div>

                    <h3>{selectedItem.title}</h3>
                    <p className="customer-notify-v2__detail-message">{selectedItem.message}</p>

                    <div className="customer-notify-v2__detail-grid">
                      <div>
                        <span>Thời gian</span>
                        <strong>{formatDateTime(selectedItem.created_at)}</strong>
                      </div>
                      <div>
                        <span>Nhóm thông báo</span>
                        <strong>{meta.label}</strong>
                      </div>
                      <div>
                        <span>Gợi ý xử lý</span>
                        <strong>{meta.helper}</strong>
                      </div>
                      <div>
                        <span>Liên kết liên quan</span>
                        <strong>{selectedItem.action_url ? "Có liên kết đi tiếp" : "Thông tin đã đủ trong thông báo"}</strong>
                      </div>
                    </div>

                    <div className="customer-notify-v2__detail-actions">
                      {selectedItem.action_url ? (
                        <a href={selectedItem.action_url} className="customer-notify-v2__ghost-button">
                          Mở nội dung liên quan
                        </a>
                      ) : null}
                      {unread ? (
                        <button
                          type="button"
                          className="customer-notify-v2__primary-button"
                          onClick={() => markRead(selectedItem.id)}
                          disabled={isSubmitting}
                        >
                          Đánh dấu đã đọc
                        </button>
                      ) : (
                        <span className="customer-notify-v2__done-note">Thông báo này đã được chuyển sang trạng thái đã đọc.</span>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="customer-notify-v2__empty-detail card-like">
                <EmptyState title="Chưa chọn thông báo" description="Chọn một mục ở cột bên trái để xem chi tiết." />
              </div>
            )}
          </aside>
        </section>
      )}
    </div>
  );
}
