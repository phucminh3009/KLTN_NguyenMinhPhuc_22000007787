import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";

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

function inferTopic(item) {
  const text = `${item?.title || ""} ${item?.message || ""}`.toLowerCase();
  if (text.includes("payment") || text.includes("thanh toán") || text.includes("giao dịch")) return "payment";
  if (text.includes("booking") || text.includes("lịch") || text.includes("đặt lịch")) return "booking";
  if (text.includes("khuyến mãi") || text.includes("promotion") || text.includes("voucher")) return "promotion";
  return "system";
}

function topicLabel(topic) {
  switch (topic) {
    case "booking":
      return "Booking";
    case "payment":
      return "Thanh toán";
    case "promotion":
      return "Khuyến mãi";
    default:
      return "Hệ thống";
  }
}

export default function ProviderNotificationsPage() {
  const [items, setItems] = useState(null);
  const [settings, setSettings] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [search, setSearch] = useState("");
  const [topicFilter, setTopicFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      setMessage("");
      const [notificationsResponse, settingsResponse] = await Promise.all([
        http.get("/notifications"),
        http.get("/notification-preferences"),
      ]);
      const nextItems = notificationsResponse.data?.items || [];
      const nextSettings = settingsResponse.data?.settings || {};
      setItems(nextItems);
      setSettings(nextSettings);
      setSelectedId((prev) => prev || nextItems[0]?.id || null);
    } catch (error) {
      setItems([]);
      setSettings({
        email_enabled: 1,
        sms_enabled: 0,
        browser_enabled: 1,
        booking_enabled: 1,
        payment_enabled: 1,
        system_enabled: 1,
      });
      setMessage(error.response?.data?.message || "Không thể đồng bộ trung tâm thông báo. Dữ liệu đang hiển thị ở chế độ an toàn.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const enhancedItems = useMemo(
    () =>
      (items || []).map((item) => ({
        ...item,
        topic: inferTopic(item),
      })),
    [items]
  );

  const filteredItems = useMemo(() => {
    return enhancedItems.filter((item) => {
      const matchesSearch = !search
        || `${item.title || ""} ${item.message || ""}`.toLowerCase().includes(search.toLowerCase());
      const matchesTopic = topicFilter === "all" || item.topic === topicFilter;
      const matchesStatus = statusFilter === "all"
        || (statusFilter === "unread" && !Number(item.is_read))
        || (statusFilter === "read" && Number(item.is_read));
      return matchesSearch && matchesTopic && matchesStatus;
    });
  }, [enhancedItems, search, topicFilter, statusFilter]);

  const selectedItem = useMemo(
    () => filteredItems.find((item) => item.id === selectedId) || filteredItems[0] || enhancedItems[0] || null,
    [filteredItems, enhancedItems, selectedId]
  );

  useEffect(() => {
    if (!selectedItem) return;
    setSelectedId(selectedItem.id);
  }, [selectedItem?.id]);

  const unreadCount = enhancedItems.filter((item) => !Number(item.is_read)).length;
  const bookingCount = enhancedItems.filter((item) => item.topic === "booking").length;
  const paymentCount = enhancedItems.filter((item) => item.topic === "payment").length;
  const browserStatus = Number(settings?.browser_enabled) ? "Bật" : "Tắt";

  const toggleLabelMap = {
    email_enabled: "Email giao dịch",
    sms_enabled: "SMS",
    browser_enabled: "Thông báo trình duyệt",
    booking_enabled: "Biến động booking",
    payment_enabled: "Thanh toán",
    system_enabled: "Thông báo hệ thống",
  };

  const handleMarkAllRead = async () => {
    try {
      await http.post("/notifications/read-all");
      setItems((prev) => (prev || []).map((item) => ({ ...item, is_read: 1 })));
      setMessage("Đã đánh dấu tất cả thông báo là đã đọc.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể cập nhật trạng thái thông báo.");
    }
  };

  const handleMarkOneRead = async (item) => {
    if (!item || Number(item.is_read)) return;
    try {
      await http.post(`/notifications/${item.id}/read`);
      setItems((prev) => (prev || []).map((row) => (row.id === item.id ? { ...row, is_read: 1 } : row)));
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể đánh dấu thông báo này.");
    }
  };

  const handleToggleSetting = async (key) => {
    if (!settings) return;
    const next = { ...settings, [key]: Number(!Number(settings[key])) };
    setSettings(next);
    setSaving(true);
    try {
      const response = await http.put("/notification-preferences", next);
      setSettings(response.data?.settings || next);
      setMessage(response.data?.message || "Đã cập nhật cấu hình thông báo.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể lưu cấu hình thông báo.");
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  if (loading && !items && !settings) {
    return <LoadingState />;
  }

  return (
    <div className="provider-notifications-clean-page">
      <section className="provider-notifications-clean-hero card">
        <div className="provider-notifications-clean-hero__main">
          <span className="provider-notifications-clean-eyebrow">Trung tâm thông báo</span>
          <h1>Thông báo gọn hơn để đối tác nhìn nhanh việc mới, lọc đúng tín hiệu quan trọng và xử lý trong một màn hình</h1>
          <p>
            Theo dõi biến động booking, thanh toán, khuyến mãi và thông báo hệ thống theo bố cục gọn hơn,
            rõ thứ tự ưu tiên hơn và đủ sạch để dùng hằng ngày.
          </p>
          <div className="provider-notifications-clean-hero__actions">
            <button type="button" className="provider-notifications-clean-primary" onClick={handleMarkAllRead}>
              Đánh dấu tất cả đã đọc
            </button>
            <button type="button" className="provider-notifications-clean-secondary" onClick={loadData}>
              Làm mới thông báo
            </button>
          </div>
        </div>
        <aside className="provider-notifications-clean-hero__panel">
          <div className="provider-notifications-clean-panel-card">
            <span className="provider-notifications-clean-panel-card__label">Nhịp xử lý hôm nay</span>
            <strong>{unreadCount} thông báo cần xem</strong>
            <p>
              {unreadCount
                ? "Ưu tiên thông báo chưa đọc trước để tránh bỏ lỡ booking, thay đổi thanh toán hoặc nhắc việc hệ thống."
                : "Tất cả thông báo hiện đã được xem. Trung tâm đang ở trạng thái ổn định."}
            </p>
          </div>
          <div className="provider-notifications-clean-mini-grid">
            <div>
              <span>Booking</span>
              <strong>{bookingCount}</strong>
            </div>
            <div>
              <span>Thanh toán</span>
              <strong>{paymentCount}</strong>
            </div>
          </div>
        </aside>
      </section>

      {message ? <div className="provider-notifications-clean-alert">{message}</div> : null}

      <section className="provider-notifications-clean-stats">
        <article className="provider-notifications-clean-stat provider-notifications-clean-stat--brand">
          <span>Chưa đọc</span>
          <strong>{unreadCount}</strong>
          <p>Ưu tiên xử lý sớm</p>
        </article>
        <article className="provider-notifications-clean-stat provider-notifications-clean-stat--success">
          <span>Tổng thông báo</span>
          <strong>{enhancedItems.length}</strong>
          <p>Đã đồng bộ từ trung tâm hệ thống</p>
        </article>
        <article className="provider-notifications-clean-stat provider-notifications-clean-stat--warning">
          <span>Email</span>
          <strong>{Number(settings?.email_enabled) ? "Bật" : "Tắt"}</strong>
          <p>Kênh nhận giao dịch</p>
        </article>
        <article className="provider-notifications-clean-stat provider-notifications-clean-stat--ink">
          <span>Browser</span>
          <strong>{browserStatus}</strong>
          <p>Thông báo trình duyệt</p>
        </article>
      </section>

      <section className="provider-notifications-clean-toolbar card">
        <div className="provider-notifications-clean-toolbar__search">
          <label htmlFor="provider-notification-search">Tìm nhanh</label>
          <input
            id="provider-notification-search"
            type="text"
            placeholder="Nhập tiêu đề hoặc nội dung thông báo"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="provider-notifications-clean-toolbar__filters">
          <label>
            Chủ đề
            <select value={topicFilter} onChange={(event) => setTopicFilter(event.target.value)}>
              <option value="all">Tất cả</option>
              <option value="booking">Booking</option>
              <option value="payment">Thanh toán</option>
              <option value="promotion">Khuyến mãi</option>
              <option value="system">Hệ thống</option>
            </select>
          </label>
          <label>
            Trạng thái
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">Tất cả</option>
              <option value="unread">Chưa đọc</option>
              <option value="read">Đã đọc</option>
            </select>
          </label>
        </div>
      </section>

      <section className="provider-notifications-clean-grid">
        <article className="card provider-notifications-clean-card provider-notifications-clean-card--list">
          <div className="provider-notifications-clean-card__head">
            <div>
              <span className="provider-notifications-clean-chip">Dòng sự kiện</span>
              <h2>Danh sách thông báo</h2>
            </div>
            <p>{filteredItems.length} mục đang hiển thị</p>
          </div>

          <div className="provider-notifications-clean-feed">
            {filteredItems.length ? (
              filteredItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`provider-notifications-clean-item ${selectedItem?.id === item.id ? "active" : ""} ${Number(item.is_read) ? "read" : "unread"}`}
                  onClick={() => {
                    setSelectedId(item.id);
                    handleMarkOneRead(item);
                  }}
                >
                  <div className="provider-notifications-clean-item__content">
                    <div className="provider-notifications-clean-item__head">
                      <strong>{item.title || "Thông báo hệ thống"}</strong>
                      <span className={`provider-notifications-clean-topic provider-notifications-clean-topic--${item.topic}`}>
                        {topicLabel(item.topic)}
                      </span>
                    </div>
                    <p>{item.message || "Không có nội dung bổ sung."}</p>
                  </div>
                  <div className="provider-notifications-clean-item__meta">
                    <span className={`provider-notifications-clean-status ${Number(item.is_read) ? "read" : "unread"}`}>
                      {Number(item.is_read) ? "Đã đọc" : "Mới"}
                    </span>
                    <small>{formatDateTime(item.created_at)}</small>
                  </div>
                </button>
              ))
            ) : (
              <div className="provider-notifications-clean-empty">Không có thông báo phù hợp với bộ lọc hiện tại.</div>
            )}
          </div>
        </article>

        <aside className="provider-notifications-clean-side-stack">
          <article className="card provider-notifications-clean-card">
            <div className="provider-notifications-clean-card__head compact">
              <div>
                <span className="provider-notifications-clean-chip">Chi tiết đang xem</span>
                <h2>Ngữ cảnh xử lý</h2>
              </div>
            </div>

            {selectedItem ? (
              <div className="provider-notifications-clean-detail">
                <div className="provider-notifications-clean-detail__header">
                  <strong>{selectedItem.title || "Thông báo hệ thống"}</strong>
                  <span className={`provider-notifications-clean-topic provider-notifications-clean-topic--${selectedItem.topic}`}>
                    {topicLabel(selectedItem.topic)}
                  </span>
                </div>
                <p>{selectedItem.message || "Không có nội dung mô tả."}</p>
                <div className="provider-notifications-clean-detail__meta">
                  <div>
                    <span>Thời gian</span>
                    <strong>{formatDateTime(selectedItem.created_at)}</strong>
                  </div>
                  <div>
                    <span>Trạng thái</span>
                    <strong>{Number(selectedItem.is_read) ? "Đã đọc" : "Chưa đọc"}</strong>
                  </div>
                </div>
                <div className="provider-notifications-clean-detail__tips">
                  <span className="provider-notifications-clean-chip soft">Gợi ý thao tác</span>
                  <ul>
                    <li>Ưu tiên mở các thông báo booking hoặc thanh toán trước khi đến giờ phục vụ.</li>
                    <li>Đối với thông báo hệ thống, rà lại cấu hình và thông báo cho đội ngũ nếu có thay đổi.</li>
                    <li>Giữ trung tâm thông báo gọn bằng cách đánh dấu đã đọc ngay sau khi xử lý xong.</li>
                  </ul>
                </div>
              </div>
            ) : (
              <div className="provider-notifications-clean-empty">Chọn một thông báo để xem chi tiết.</div>
            )}
          </article>

          <article className="card provider-notifications-clean-card">
            <div className="provider-notifications-clean-card__head compact">
              <div>
                <span className="provider-notifications-clean-chip">Cài đặt nhận tin</span>
                <h2>Kênh đang bật</h2>
              </div>
              <p>{saving ? "Đang lưu..." : "Tự động lưu khi thay đổi"}</p>
            </div>
            <div className="provider-notifications-clean-toggle-list">
              {Object.entries(toggleLabelMap).map(([key, label]) => (
                <label key={key} className="provider-notifications-clean-toggle-row">
                  <div>
                    <strong>{label}</strong>
                    <small>{Number(settings?.[key]) ? "Đang bật" : "Đang tắt"}</small>
                  </div>
                  <button
                    type="button"
                    className={`provider-notifications-clean-switch ${Number(settings?.[key]) ? "on" : "off"}`}
                    onClick={() => handleToggleSetting(key)}
                    disabled={saving}
                  >
                    <span />
                  </button>
                </label>
              ))}
            </div>
          </article>
        </aside>
      </section>
    </div>
  );
}
