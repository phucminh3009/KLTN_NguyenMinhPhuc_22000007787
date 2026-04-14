import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import EmptyState from "../../components/EmptyState";

const FILTERS = [
  { key: "all", label: "Tất cả" },
  { key: "unread", label: "Chưa đọc" },
  { key: "booking", label: "Booking" },
  { key: "schedule", label: "Ca làm việc" },
  { key: "leave", label: "Nghỉ phép" },
  { key: "system", label: "Hệ thống" },
];

const TYPE_META = {
  booking: {
    label: "Booking",
    tone: "booking",
    helper: "Booking được giao, đổi trạng thái, nhắc xử lý hoặc thay đổi lịch phục vụ.",
  },
  schedule: {
    label: "Ca làm việc",
    tone: "schedule",
    helper: "Thông báo về lịch trực, đổi ca hoặc cập nhật thời gian làm việc nội bộ.",
  },
  leave: {
    label: "Nghỉ phép",
    tone: "leave",
    helper: "Phản hồi duyệt nghỉ, cập nhật yêu cầu nghỉ hoặc lưu ý điều phối nhân sự.",
  },
  payment: {
    label: "Thanh toán",
    tone: "payment",
    helper: "Thông tin liên quan đến giao dịch, đối soát hoặc xác nhận thanh toán.",
  },
  system: {
    label: "Hệ thống",
    tone: "system",
    helper: "Thông báo chung từ hệ thống, thay đổi chính sách hoặc hướng dẫn mới.",
  },
  general: {
    label: "Thông báo",
    tone: "general",
    helper: "Nội dung tổng hợp để staff không bỏ lỡ việc cần xử lý trong ngày.",
  },
};

const DEFAULT_SETTINGS = {
  email_enabled: 1,
  sms_enabled: 0,
  browser_enabled: 1,
  booking_enabled: 1,
  payment_enabled: 1,
  system_enabled: 1,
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
  const date = new Date(value).getTime();
  if (Number.isNaN(date)) return "Mới cập nhật";
  const diffMinutes = Math.floor((Date.now() - date) / (1000 * 60));
  if (diffMinutes < 1) return "Vừa xong";
  if (diffMinutes < 60) return `${diffMinutes} phút trước`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} ngày trước`;
  return formatDateTime(value);
}

function guessFilterKey(item) {
  const type = String(item?.type || "").toLowerCase();
  const title = `${item?.title || ""} ${item?.message || ""}`.toLowerCase();
  if (["booking", "appointment"].includes(type) || title.includes("booking") || title.includes("lịch hẹn")) return "booking";
  if (["schedule", "shift"].includes(type) || title.includes("ca làm") || title.includes("lịch làm việc") || title.includes("đổi ca")) return "schedule";
  if (["leave", "leave_request"].includes(type) || title.includes("nghỉ phép") || title.includes("nghỉ")) return "leave";
  if (["system", "admin"].includes(type) || title.includes("hệ thống")) return "system";
  return type || "general";
}

export default function StaffNotificationsPage() {
  const [items, setItems] = useState(null);
  const [settings, setSettings] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [filterKey, setFilterKey] = useState("all");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    const [notificationsResponse, settingsResponse] = await Promise.all([
      http.get("/notifications", { params: { limit: 80 } }),
      http.get("/notification-preferences"),
    ]);
    const nextItems = notificationsResponse.data?.items || [];
    setItems(nextItems);
    setSettings(settingsResponse.data?.settings || DEFAULT_SETTINGS);
    setSelectedId((current) => {
      if (current && nextItems.some((item) => item.id === current)) return current;
      return nextItems[0]?.id || null;
    });
  }

  useEffect(() => {
    load().catch(() => {
      setItems([]);
      setSettings(DEFAULT_SETTINGS);
      setMessage("Không thể đồng bộ trung tâm thông báo. Đang hiển thị chế độ an toàn.");
    });
  }, []);

  async function markOne(item) {
    if (!item?.id || Number(item.is_read) === 1) return;
    setSaving(true);
    try {
      await http.post(`/notifications/${item.id}/read`);
      setItems((prev) => (prev || []).map((row) => (row.id === item.id ? { ...row, is_read: 1 } : row)));
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể đánh dấu đã đọc.");
    } finally {
      setSaving(false);
    }
  }

  async function markAllRead() {
    setSaving(true);
    try {
      await http.post("/notifications/read-all");
      setItems((prev) => (prev || []).map((item) => ({ ...item, is_read: 1 })));
      setMessage("Đã đánh dấu tất cả thông báo là đã đọc.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể cập nhật trạng thái thông báo.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(key) {
    if (!settings) return;
    const next = { ...settings, [key]: Number(!Number(settings[key])) };
    setSettings(next);
    setSaving(true);
    try {
      const response = await http.put("/notification-preferences", next);
      setSettings(response.data?.settings || next);
      setMessage(response.data?.message || "Đã cập nhật tùy chọn nhận thông báo.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể lưu tùy chọn thông báo.");
      await load().catch(() => null);
    } finally {
      setSaving(false);
    }
  }

  const stats = useMemo(() => {
    const source = items || [];
    return {
      total: source.length,
      unread: source.filter(isUnread).length,
      booking: source.filter((item) => guessFilterKey(item) === "booking").length,
      schedule: source.filter((item) => guessFilterKey(item) === "schedule").length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return (items || []).filter((item) => {
      const inferred = guessFilterKey(item);
      if (filterKey === "unread" && !isUnread(item)) return false;
      if (filterKey !== "all" && filterKey !== "unread" && inferred !== filterKey) return false;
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

  const priorityItems = useMemo(() => filteredItems.filter(isUnread).slice(0, 3), [filteredItems]);

  useEffect(() => {
    if (selectedItem?.id && selectedItem.id !== selectedId) {
      setSelectedId(selectedItem.id);
    }
  }, [selectedId, selectedItem]);

  if (!items || !settings) return <LoadingState label="Đang tải thông báo nội bộ..." />;

  return (
    <div className="staff-notifications-clean-page stack-list">
      {message ? <div className={`inline-message ${message.includes("Không thể") ? "error" : "success"}`}>{message}</div> : null}

      <section className="card staff-notifications-clean-hero">
        <div className="staff-notifications-clean-copy">
          <span className="eyebrow">Thông báo</span>
          <h2>Thông báo nội bộ được gom gọn để staff theo dõi booking, ca làm và phản hồi nghỉ phép rõ hơn.</h2>
          <p>
            Mọi cập nhật quan trọng trong ngày được gom lại tại đây: booking được giao, thay đổi lịch làm việc, duyệt nghỉ phép
            và thông báo hệ thống để bạn không phải dò từng mục rời rạc.
          </p>

          <div className="staff-notifications-clean-chip-row">
            <span className="staff-notifications-clean-chip">{stats.total} thông báo</span>
            <span className="staff-notifications-clean-chip">{stats.unread} mục chưa đọc</span>
            <span className="staff-notifications-clean-chip">{stats.booking} liên quan booking</span>
            <span className="staff-notifications-clean-chip">{stats.schedule} liên quan ca làm</span>
          </div>

          <div className="staff-notifications-clean-actions">
            <button type="button" className="button" onClick={markAllRead} disabled={!stats.unread || saving}>
              Đánh dấu tất cả đã đọc
            </button>
            <span>{stats.unread ? `${stats.unread} mục nên xem trước` : "Không còn mục cần ưu tiên"}</span>
          </div>
        </div>

        <aside className="staff-notifications-clean-highlight">
          <div className="staff-notifications-clean-highlight-top">
            <strong>Nhịp xử lý hiện tại</strong>
            <span>{priorityItems.length} chờ xử lý</span>
          </div>
          <h3>{stats.total ? "Theo dõi việc được giao trong cùng một màn hình gọn hơn." : "Hiện chưa có thông báo mới."}</h3>
          <ul>
            <li>
              <span>Booking</span>
              <strong>{stats.booking} mục cần theo dõi</strong>
            </li>
            <li>
              <span>Ca làm việc</span>
              <strong>{stats.schedule} cập nhật gần đây</strong>
            </li>
            <li>
              <span>Kênh nhận</span>
              <strong>{Number(settings.browser_enabled) ? "Browser bật" : "Browser tắt"}</strong>
            </li>
          </ul>
        </aside>
      </section>

      <section className="staff-notifications-clean-stats-grid">
        <article className="staff-notifications-clean-stat card">
          <span>Chưa đọc</span>
          <strong>{stats.unread}</strong>
          <small>Ưu tiên xử lý sớm để không lỡ việc được giao.</small>
        </article>
        <article className="staff-notifications-clean-stat card">
          <span>Tổng thông báo</span>
          <strong>{stats.total}</strong>
          <small>Đã đồng bộ từ trung tâm hệ thống.</small>
        </article>
        <article className="staff-notifications-clean-stat card">
          <span>Email</span>
          <strong>{Number(settings.email_enabled) ? "Bật" : "Tắt"}</strong>
          <small>Kênh nhận email giao dịch và nhắc việc.</small>
        </article>
        <article className="staff-notifications-clean-stat card">
          <span>Browser</span>
          <strong>{Number(settings.browser_enabled) ? "Bật" : "Tắt"}</strong>
          <small>Thông báo trình duyệt khi có cập nhật mới.</small>
        </article>
      </section>

      <section className="card staff-notifications-clean-toolbar">
        <div className="staff-notifications-clean-filter-row">
          {FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              className={`staff-notifications-clean-pill ${filterKey === filter.key ? "is-active" : ""}`}
              onClick={() => setFilterKey(filter.key)}
            >
              {filter.label}
            </button>
          ))}
        </div>
        <div className="staff-notifications-clean-search-row">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tiêu đề, nội dung hoặc loại thông báo..."
          />
        </div>
      </section>

      <section className="staff-notifications-clean-layout">
        <article className="card staff-notifications-clean-list-panel">
          <div className="staff-notifications-clean-panel-head">
            <div>
              <span className="eyebrow">Danh sách thông báo</span>
              <h3>Ưu tiên mục mới trước, xem chi tiết ngay bên cạnh và đánh dấu đã đọc nhanh hơn.</h3>
            </div>
            <span className="staff-notifications-clean-counter">{filteredItems.length} mục</span>
          </div>

          {filteredItems.length ? (
            <div className="staff-notifications-clean-list">
              {filteredItems.map((item) => {
                const inferredType = guessFilterKey(item);
                const meta = getTypeMeta(inferredType);
                const unread = isUnread(item);
                const active = selectedItem?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`staff-notifications-clean-item ${active ? "is-active" : ""} ${unread ? "is-unread" : ""}`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="staff-notifications-clean-item-head">
                      <span className={`staff-notifications-clean-tag tone-${meta.tone}`}>{meta.label}</span>
                      <span className={`status-badge ${unread ? "warning" : "default"}`}>{unread ? "Mới" : "Đã đọc"}</span>
                    </div>
                    <strong>{item.title || "Thông báo nội bộ"}</strong>
                    <p>{item.message || "Nội dung thông báo đang được cập nhật."}</p>
                    <div className="staff-notifications-clean-item-foot">
                      <span>{formatRelative(item.created_at)}</span>
                      <span>{formatDateTime(item.created_at)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <EmptyState title="Không có thông báo phù hợp" description="Thử đổi bộ lọc hoặc từ khóa để xem lại danh sách." />
          )}
        </article>

        <aside className="staff-notifications-clean-side-stack">
          <article className="card staff-notifications-clean-detail-panel">
            {selectedItem ? (
              (() => {
                const inferredType = guessFilterKey(selectedItem);
                const meta = getTypeMeta(inferredType);
                const unread = isUnread(selectedItem);
                return (
                  <>
                    <div className="staff-notifications-clean-panel-head">
                      <div>
                        <span className="eyebrow">Chi tiết</span>
                        <h3>{selectedItem.title || "Thông báo nội bộ"}</h3>
                      </div>
                      <span className={`staff-notifications-clean-tag tone-${meta.tone}`}>{meta.label}</span>
                    </div>

                    <p>{selectedItem.message || "Nội dung chi tiết chưa được cung cấp."}</p>

                    <div className="staff-notifications-clean-detail-grid">
                      <div>
                        <span>Trạng thái</span>
                        <strong>{unread ? "Chưa đọc" : "Đã đọc"}</strong>
                      </div>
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
                    </div>

                    <div className="staff-notifications-clean-actions vertical">
                      {unread ? (
                        <button type="button" className="button" disabled={saving} onClick={() => markOne(selectedItem)}>
                          Đánh dấu đã đọc
                        </button>
                      ) : null}
                      {(selectedItem.link || selectedItem.action_url) ? (
                        <button
                          type="button"
                          className="button secondary"
                          onClick={() => {
                            window.location.href = selectedItem.link || selectedItem.action_url;
                          }}
                        >
                          Mở liên kết liên quan
                        </button>
                      ) : null}
                    </div>
                  </>
                );
              })()
            ) : (
              <EmptyState title="Chưa chọn thông báo" description="Chọn một mục ở cột trái để xem chi tiết." />
            )}
          </article>

          <article className="card staff-notifications-clean-settings-panel">
            <div className="staff-notifications-clean-panel-head compact">
              <div>
                <span className="eyebrow">Tùy chọn nhận</span>
                <h3>Bật kênh phù hợp để không bỏ lỡ việc quan trọng.</h3>
              </div>
            </div>

            <div className="staff-notifications-clean-toggle-list">
              {[
                ["email_enabled", "Email giao dịch", "Nhận cập nhật booking và phản hồi xử lý qua email."],
                ["sms_enabled", "SMS", "Dùng cho tình huống cần nhắc nhanh ngoài trình duyệt."],
                ["browser_enabled", "Trình duyệt", "Hiển thị khi đang mở portal và có việc mới."],
                ["booking_enabled", "Booking", "Thông báo liên quan lịch được giao và thay đổi trạng thái."],
                ["payment_enabled", "Thanh toán", "Nhận cập nhật nếu lịch gắn với giao dịch cần lưu ý."],
                ["system_enabled", "Hệ thống", "Cập nhật chung, đổi ca, chính sách và thông báo nội bộ."],
              ].map(([key, label, helper]) => (
                <label key={key} className="staff-notifications-clean-toggle-row">
                  <span>
                    <strong>{label}</strong>
                    <small>{helper}</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(Number(settings[key]))}
                    disabled={saving}
                    onChange={() => handleToggle(key)}
                  />
                </label>
              ))}
            </div>
          </article>
        </aside>
      </section>
    </div>
  );
}
