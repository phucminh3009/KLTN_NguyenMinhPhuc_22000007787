import { useEffect, useMemo, useState } from "react";
import { http } from "../api/http";
import LoadingState from "./LoadingState";
import EmptyState from "./EmptyState";
import SectionIntro from "./SectionIntro";

function formatDateTime(value) {
  if (!value) return "—";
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

export default function PortalNotificationsCenter({
  eyebrow = "Notification center",
  title = "Thông báo vận hành",
  description = "Theo dõi cập nhật mới và tinh chỉnh các kênh nhận thông báo.",
}) {
  const [items, setItems] = useState(null);
  const [settings, setSettings] = useState(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    const [notificationsResponse, settingsResponse] = await Promise.all([
      http.get("/notifications"),
      http.get("/notification-preferences"),
    ]);
    setItems(notificationsResponse.data?.items || []);
    setSettings(settingsResponse.data?.settings || {});
  }

  useEffect(() => {
    load().catch(() => {
      setItems([]);
      setSettings({
        email_enabled: 1,
        sms_enabled: 0,
        browser_enabled: 1,
        booking_enabled: 1,
        payment_enabled: 1,
        system_enabled: 1,
      });
      setMessage("Không thể đồng bộ trung tâm thông báo. Dữ liệu hiển thị ở chế độ an toàn.");
    });
  }, []);

  const unreadCount = useMemo(() => (items || []).filter((item) => !Number(item.is_read)).length, [items]);

  async function markAllRead() {
    try {
      await http.post("/notifications/read-all");
      setItems((prev) => (prev || []).map((item) => ({ ...item, is_read: 1 })));
      setMessage("Đã đánh dấu tất cả là đã đọc.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể cập nhật trạng thái thông báo.");
    }
  }

  async function markOne(item) {
    try {
      await http.post(`/notifications/${item.id}/read`);
      setItems((prev) => (prev || []).map((row) => (row.id === item.id ? { ...row, is_read: 1 } : row)));
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể đánh dấu thông báo.");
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
      setMessage(response.data?.message || "Đã cập nhật cài đặt thông báo.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể lưu cài đặt thông báo.");
      await load().catch(() => null);
    } finally {
      setSaving(false);
    }
  }

  if (!items || !settings) return <LoadingState />;

  return (
    <div className="stack-list portal-notify-page">
      {message ? <div className={`inline-message ${message.includes("Không thể") ? "error" : "success"}`}>{message}</div> : null}

      <section className="card portal-notify-hero">
        <SectionIntro
          eyebrow={eyebrow}
          title={title}
          description={description}
          action={<button type="button" className="button secondary" onClick={markAllRead}>Đánh dấu tất cả đã đọc</button>}
        />
        <div className="stats-grid compact">
          <article className="stat-card stat-card-pro success">
            <span>Chưa đọc</span>
            <strong>{unreadCount}</strong>
            <small>Ưu tiên xử lý sớm</small>
          </article>
          <article className="stat-card stat-card-pro brand">
            <span>Tổng thông báo</span>
            <strong>{items.length}</strong>
            <small>Đã đồng bộ từ trung tâm hệ thống</small>
          </article>
          <article className="stat-card stat-card-pro default">
            <span>Email</span>
            <strong>{Number(settings.email_enabled) ? "Bật" : "Tắt"}</strong>
            <small>Kênh nhận email giao dịch</small>
          </article>
          <article className="stat-card stat-card-pro default">
            <span>Browser</span>
            <strong>{Number(settings.browser_enabled) ? "Bật" : "Tắt"}</strong>
            <small>Thông báo trình duyệt</small>
          </article>
        </div>
      </section>

      <section className="portal-notify-grid">
        <article className="card portal-notify-settings">
          <h3>Tùy chọn nhận thông báo</h3>
          <div className="portal-toggle-list">
            {[
              ["email_enabled", "Email giao dịch"],
              ["sms_enabled", "SMS"],
              ["browser_enabled", "Trình duyệt"],
              ["booking_enabled", "Booking"],
              ["payment_enabled", "Thanh toán"],
              ["system_enabled", "Hệ thống"],
            ].map(([key, label]) => (
              <label key={key} className="portal-toggle-row">
                <span>
                  <strong>{label}</strong>
                  <small>{Number(settings[key]) ? "Đang bật" : "Đang tắt"}</small>
                </span>
                <input type="checkbox" checked={Boolean(Number(settings[key]))} disabled={saving} onChange={() => handleToggle(key)} />
              </label>
            ))}
          </div>
        </article>

        <article className="card portal-notify-feed">
          <h3>Dòng sự kiện mới nhất</h3>
          {!items.length ? (
            <EmptyState title="Chưa có thông báo" description="Khi phát sinh booking, thanh toán hoặc thay đổi hệ thống, thông báo sẽ hiển thị ở đây." />
          ) : (
            <div className="portal-notify-list">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`portal-notify-item ${Number(item.is_read) ? "read" : "unread"}`}
                  onClick={() => !Number(item.is_read) && markOne(item)}
                >
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.message}</p>
                  </div>
                  <div className="portal-notify-item-meta">
                    <span className={`status-badge ${Number(item.is_read) ? "default" : "warning"}`}>{Number(item.is_read) ? "Đã đọc" : "Mới"}</span>
                    <small>{formatDateTime(item.created_at)}</small>
                  </div>
                </button>
              ))}
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
