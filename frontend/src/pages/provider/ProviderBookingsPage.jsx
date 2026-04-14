import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";

function createDraftMap(items) {
  return Object.fromEntries(
    (items || []).map((item) => [
      item.id,
      {
        status: item.status || "pending",
        staff_id: item.staff_id ? String(item.staff_id) : "",
        resource_id: item.resource_id ? String(item.resource_id) : "",
      },
    ]),
  );
}

function getStatusMeta(status) {
  switch (status) {
    case "confirmed":
      return { label: "Đã xác nhận", tone: "success" };
    case "in_progress":
      return { label: "Đang phục vụ", tone: "info" };
    case "completed":
      return { label: "Hoàn tất", tone: "success" };
    case "cancelled":
      return { label: "Đã hủy", tone: "danger" };
    default:
      return { label: "Chờ xử lý", tone: "warning" };
  }
}

function formatDate(dateValue) {
  if (!dateValue) return "Chưa có ngày";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return dateValue;
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatTime(value) {
  return value ? String(value).slice(0, 5) : "--:--";
}

function buildSearchBag(item) {
  return [
    item?.service_title,
    item?.customer_name,
    item?.staff_name,
    item?.resource_name,
    item?.booking_date,
    item?.start_time,
    item?.status,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function sortByUpcoming(items) {
  return [...(items || [])].sort((a, b) => {
    const left = `${a.booking_date || ""} ${a.start_time || ""}`;
    const right = `${b.booking_date || ""} ${b.start_time || ""}`;
    return left.localeCompare(right);
  });
}

function getQueueLabel(item) {
  if (!item?.staff_id && !item?.resource_id) return "Cần gán nhân sự & tài nguyên";
  if (!item?.staff_id) return "Cần gán nhân sự";
  if (!item?.resource_id) return "Cần gán tài nguyên";
  if (item?.status === "pending") return "Chờ xác nhận";
  if (item?.status === "confirmed") return "Đã sẵn sàng phục vụ";
  if (item?.status === "in_progress") return "Đang diễn ra";
  if (item?.status === "completed") return "Đã hoàn tất";
  if (item?.status === "cancelled") return "Booking đã hủy";
  return "Đang xử lý";
}

const FALLBACK_PAYLOAD = {
  items: [
    {
      id: 1,
      service_title: "Massage body thư giãn 90 phút",
      customer_name: "Nguyễn Gia Hân",
      booking_date: "2026-04-07",
      start_time: "14:00",
      end_time: "15:30",
      status: "confirmed",
      staff_id: 1,
      staff_name: "Trần Hà Linh",
      resource_id: 11,
      resource_name: "Phòng massage số 2",
    },
    {
      id: 2,
      service_title: "Chăm sóc da cơ bản 60 phút",
      customer_name: "Nguyễn Minh Phúc",
      booking_date: "2026-04-07",
      start_time: "09:00",
      end_time: "10:00",
      status: "pending",
      staff_id: "",
      staff_name: "",
      resource_id: 12,
      resource_name: "Phòng skin bar",
    },
    {
      id: 3,
      service_title: "Liệu trình cổ vai gáy 75 phút",
      customer_name: "Lê Quốc Duy",
      booking_date: "2026-04-08",
      start_time: "16:00",
      end_time: "17:15",
      status: "in_progress",
      staff_id: 2,
      staff_name: "Nguyễn Gia Bảo",
      resource_id: 10,
      resource_name: "Phòng massage số 1",
    },
    {
      id: 4,
      service_title: "Gói detox body mini",
      customer_name: "Phan Yến Nhi",
      booking_date: "2026-04-09",
      start_time: "11:00",
      end_time: "12:00",
      status: "completed",
      staff_id: 1,
      staff_name: "Trần Hà Linh",
      resource_id: 12,
      resource_name: "Phòng skin bar",
    },
  ],
  staff: [
    { id: 1, name: "Trần Hà Linh" },
    { id: 2, name: "Nguyễn Gia Bảo" },
    { id: 3, name: "Lê Quốc Duy" },
    { id: 4, name: "Phạm Khánh Vy" },
  ],
  resources: [
    { id: 10, name: "Phòng massage số 1" },
    { id: 11, name: "Phòng massage số 2" },
    { id: 12, name: "Phòng skin bar" },
    { id: 13, name: "Ghế trị liệu 03" },
  ],
};

function MetricCard({ label, value, hint, tone = "default", onClick }) {
  return (
    <button type="button" className={`provider-bookings-clean-metric ${tone}`} onClick={onClick}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </button>
  );
}

export default function ProviderBookingsPage() {
  const [payload, setPayload] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [activeId, setActiveId] = useState(null);
  const [filterStatus, setFilterStatus] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [message, setMessage] = useState("");
  const [sourceMode, setSourceMode] = useState("api");

  async function load(preferredId = activeId) {
    try {
      const response = await Promise.race([
        http.get("/provider/bookings"),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 2500)),
      ]);
      const nextPayload = response?.data || FALLBACK_PAYLOAD;
      const items = nextPayload.items || [];
      setPayload(nextPayload);
      setDrafts(createDraftMap(items));
      const nextId = preferredId && items.some((item) => item.id === preferredId) ? preferredId : items[0]?.id || null;
      setActiveId(nextId);
      setSourceMode("api");
    } catch (error) {
      const items = FALLBACK_PAYLOAD.items || [];
      setPayload(FALLBACK_PAYLOAD);
      setDrafts(createDraftMap(items));
      const nextId = preferredId && items.some((item) => item.id === preferredId) ? preferredId : items[0]?.id || null;
      setActiveId(nextId);
      setSourceMode("fallback");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function saveBooking(id) {
    try {
      const draft = drafts[id] || {};
      const response = await http.put(`/provider/bookings/${id}`, {
        status: draft.status,
        staff_id: draft.staff_id || null,
        resource_id: draft.resource_id || null,
      });
      setMessage(response?.data?.message || "Đã cập nhật booking thành công.");
      await load(id);
    } catch (error) {
      setMessage(error?.response?.data?.message || "Không thể lưu thay đổi booking.");
    }
  }

  const items = payload?.items || [];
  const staff = payload?.staff || [];
  const resources = payload?.resources || [];

  const stats = useMemo(() => {
    const total = items.length;
    const pending = items.filter((item) => item.status === "pending").length;
    const confirmed = items.filter((item) => item.status === "confirmed").length;
    const inProgress = items.filter((item) => item.status === "in_progress").length;
    const completed = items.filter((item) => item.status === "completed").length;
    const needAssignment = items.filter((item) => !item.staff_id || !item.resource_id).length;
    return { total, pending, confirmed, inProgress, completed, needAssignment };
  }, [items]);

  const visibleItems = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();
    return sortByUpcoming(items).filter((item) => {
      const statusOk = filterStatus === "all" || item.status === filterStatus;
      const keywordOk = !normalizedKeyword || buildSearchBag(item).includes(normalizedKeyword);
      return statusOk && keywordOk;
    });
  }, [items, filterStatus, keyword]);

  useEffect(() => {
    if (!visibleItems.length) return;
    if (!activeId || !visibleItems.some((item) => item.id === activeId)) {
      setActiveId(visibleItems[0].id);
    }
  }, [visibleItems, activeId]);

  const activeBooking = useMemo(() => {
    return visibleItems.find((item) => item.id === activeId) || items.find((item) => item.id === activeId) || visibleItems[0] || items[0] || null;
  }, [visibleItems, items, activeId]);

  const activeDraft = activeBooking ? drafts[activeBooking.id] || createDraftMap([activeBooking])[activeBooking.id] : null;

  const quickActions = useMemo(
    () => [
      {
        label: "Chờ xác nhận",
        value: stats.pending,
        hint: "Nên xử lý trước để tránh khách chờ lâu.",
        tone: "warning",
        onClick: () => setFilterStatus("pending"),
      },
      {
        label: "Cần phân công",
        value: stats.needAssignment,
        hint: "Kiểm tra nhân sự và tài nguyên còn thiếu.",
        tone: "danger",
        onClick: () => setKeyword(""),
      },
      {
        label: "Đang phục vụ",
        value: stats.inProgress,
        hint: "Theo dõi để cập nhật trạng thái đúng lúc.",
        tone: "info",
        onClick: () => setFilterStatus("in_progress"),
      },
      {
        label: "Hoàn tất",
        value: stats.completed,
        hint: "Dữ liệu đã sẵn sàng cho đối soát và đánh giá.",
        tone: "success",
        onClick: () => setFilterStatus("completed"),
      },
    ],
    [stats],
  );

  const checklist = useMemo(() => {
    if (!activeBooking || !activeDraft) return [];
    return [
      {
        label: "Đã chọn trạng thái xử lý",
        ok: Boolean(activeDraft.status),
      },
      {
        label: "Đã gán nhân sự thực hiện",
        ok: Boolean(activeDraft.staff_id),
      },
      {
        label: "Đã gán phòng / tài nguyên",
        ok: Boolean(activeDraft.resource_id),
      },
      {
        label: "Khung giờ đặt lịch đầy đủ",
        ok: Boolean(activeBooking.booking_date) && Boolean(activeBooking.start_time),
      },
    ];
  }, [activeBooking, activeDraft]);

  if (!payload) return <LoadingState label="Đang tải booking..." />;

  return (
    <div className="provider-bookings-clean-page">
      {message ? (
        <div className={`provider-bookings-clean-toast ${message.includes("Không thể") ? "error" : "success"}`}>
          {message}
        </div>
      ) : null}

      <section className="provider-bookings-clean-hero">
        <div className="provider-bookings-clean-hero-copy">
          <span className="provider-bookings-clean-eyebrow">Booking điều phối</span>
          <h1>Màn booking gọn hơn, rõ việc hơn và đủ ngữ cảnh để đối tác xử lý nhanh.</h1>
          <p>
            Tập trung vào 3 việc chính: nhìn nhanh booking cần làm, lọc đúng bản ghi đang cần xử lý và cập nhật điều phối
            ở panel bên phải mà không bị rối mắt.
          </p>

          <div className="provider-bookings-clean-actions">
            <button type="button" className="provider-bookings-clean-btn primary" onClick={() => setFilterStatus("pending")}>
              Xem booking chờ xử lý
            </button>
            <button type="button" className="provider-bookings-clean-btn" onClick={() => setFilterStatus("all")}>
              Hiện toàn bộ lịch hẹn
            </button>
          </div>

          <div className="provider-bookings-clean-inline-filters">
            <label>
              Tìm nhanh
              <input
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tên khách, dịch vụ, nhân sự..."
              />
            </label>
            <label>
              Trạng thái
              <select value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)}>
                <option value="all">Tất cả</option>
                <option value="pending">Chờ xử lý</option>
                <option value="confirmed">Đã xác nhận</option>
                <option value="in_progress">Đang phục vụ</option>
                <option value="completed">Hoàn tất</option>
                <option value="cancelled">Đã hủy</option>
              </select>
            </label>
          </div>
        </div>

        <aside className="provider-bookings-clean-hero-side">
          <div className="provider-bookings-clean-side-head">
            <strong>Nhịp booking hôm nay</strong>
            <span>{visibleItems.length} bản ghi đang hiển thị</span>
          </div>

          <div className="provider-bookings-clean-side-grid">
            <div>
              <span>Tổng booking</span>
              <strong>{stats.total}</strong>
            </div>
            <div>
              <span>Nhân sự</span>
              <strong>{staff.length}</strong>
            </div>
            <div>
              <span>Tài nguyên</span>
              <strong>{resources.length}</strong>
            </div>
            <div>
              <span>Nguồn dữ liệu</span>
              <strong>{sourceMode === "fallback" ? "Tạm thời" : "API"}</strong>
            </div>
          </div>

          <ul className="provider-bookings-clean-side-list">
            <li>Xác nhận sớm booking mới để giảm khả năng hủy sát giờ.</li>
            <li>Booking chưa gán nhân sự hoặc tài nguyên nên ưu tiên xử lý trước.</li>
            <li>Giữ trạng thái đồng bộ để báo cáo và lịch làm việc chính xác hơn.</li>
          </ul>
        </aside>
      </section>

      <section className="provider-bookings-clean-metrics">
        {quickActions.map((item) => (
          <MetricCard key={item.label} {...item} />
        ))}
      </section>

      <section className="provider-bookings-clean-layout">
        <div className="provider-bookings-clean-queue">
          <div className="provider-bookings-clean-section-head">
            <div>
              <span className="provider-bookings-clean-eyebrow subtle">Danh sách booking</span>
              <h2>{filterStatus === "all" ? "Tất cả lịch hẹn" : `Đang xem: ${getStatusMeta(filterStatus).label}`}</h2>
            </div>
            <span className="provider-bookings-clean-count">{visibleItems.length} booking</span>
          </div>

          <div className="provider-bookings-clean-list">
            {visibleItems.length ? (
              visibleItems.map((item) => {
                const statusMeta = getStatusMeta(item.status);
                const selected = item.id === activeBooking?.id;
                const hasStaff = Boolean(item.staff_id);
                const hasResource = Boolean(item.resource_id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`provider-bookings-clean-item ${selected ? "active" : ""}`}
                    onClick={() => setActiveId(item.id)}
                  >
                    <div className="provider-bookings-clean-item-top">
                      <span className={`provider-bookings-clean-badge ${statusMeta.tone}`}>{statusMeta.label}</span>
                      <span className="provider-bookings-clean-muted">#{item.id}</span>
                    </div>
                    <strong>{item.service_title || "Dịch vụ chưa đặt tên"}</strong>
                    <p>{item.customer_name || "Khách hàng đang cập nhật"}</p>
                    <div className="provider-bookings-clean-item-meta">
                      <span>{formatDate(item.booking_date)}</span>
                      <span>
                        {formatTime(item.start_time)} - {formatTime(item.end_time)}
                      </span>
                    </div>
                    <div className="provider-bookings-clean-item-foot">
                      <span className={hasStaff ? "ok" : "pending"}>{hasStaff ? item.staff_name : "Chưa gán nhân sự"}</span>
                      <span className={hasResource ? "ok" : "pending"}>{hasResource ? item.resource_name : "Chưa gán tài nguyên"}</span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="provider-bookings-clean-empty">Không có booking phù hợp với bộ lọc hiện tại.</div>
            )}
          </div>
        </div>

        <aside className="provider-bookings-clean-panel">
          <div className="provider-bookings-clean-detail-card">
            <div className="provider-bookings-clean-section-head compact">
              <div>
                <span className="provider-bookings-clean-eyebrow subtle">Điều phối chi tiết</span>
                <h2>{activeBooking?.service_title || "Chọn booking"}</h2>
                {activeBooking ? <p>{getQueueLabel(activeBooking)}</p> : null}
              </div>
              {activeBooking ? (
                <span className={`provider-bookings-clean-badge ${getStatusMeta(activeBooking.status).tone}`}>
                  {getStatusMeta(activeBooking.status).label}
                </span>
              ) : null}
            </div>

            {activeBooking && activeDraft ? (
              <>
                <div className="provider-bookings-clean-summary-grid">
                  <div>
                    <span>Khách hàng</span>
                    <strong>{activeBooking.customer_name || "Đang cập nhật"}</strong>
                  </div>
                  <div>
                    <span>Ngày hẹn</span>
                    <strong>{formatDate(activeBooking.booking_date)}</strong>
                  </div>
                  <div>
                    <span>Giờ hẹn</span>
                    <strong>{formatTime(activeBooking.start_time)} - {formatTime(activeBooking.end_time)}</strong>
                  </div>
                  <div>
                    <span>Mã booking</span>
                    <strong>#{activeBooking.id}</strong>
                  </div>
                </div>

                <div className="provider-bookings-clean-form">
                  <label>
                    Trạng thái booking
                    <select
                      value={activeDraft.status}
                      onChange={(event) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [activeBooking.id]: { ...prev[activeBooking.id], status: event.target.value },
                        }))
                      }
                    >
                      <option value="pending">Chờ xử lý</option>
                      <option value="confirmed">Đã xác nhận</option>
                      <option value="in_progress">Đang phục vụ</option>
                      <option value="completed">Hoàn tất</option>
                      <option value="cancelled">Đã hủy</option>
                    </select>
                  </label>

                  <label>
                    Gán nhân sự
                    <select
                      value={activeDraft.staff_id}
                      onChange={(event) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [activeBooking.id]: { ...prev[activeBooking.id], staff_id: event.target.value },
                        }))
                      }
                    >
                      <option value="">Chưa chọn nhân sự</option>
                      {staff.map((item) => (
                        <option key={item.id} value={String(item.id)}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Gán tài nguyên
                    <select
                      value={activeDraft.resource_id}
                      onChange={(event) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [activeBooking.id]: { ...prev[activeBooking.id], resource_id: event.target.value },
                        }))
                      }
                    >
                      <option value="">Chưa chọn tài nguyên</option>
                      {resources.map((item) => (
                        <option key={item.id} value={String(item.id)}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="provider-bookings-clean-checklist">
                  <h3>Checklist điều phối</h3>
                  <ul>
                    {checklist.map((item) => (
                      <li key={item.label} className={item.ok ? "ok" : "pending"}>
                        <span>{item.ok ? "✓" : "•"}</span>
                        {item.label}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="provider-bookings-clean-panel-actions">
                  <button type="button" className="provider-bookings-clean-btn primary" onClick={() => saveBooking(activeBooking.id)}>
                    Lưu điều phối
                  </button>
                  <button type="button" className="provider-bookings-clean-btn" onClick={() => load(activeBooking.id)}>
                    Tải lại dữ liệu
                  </button>
                </div>
              </>
            ) : (
              <div className="provider-bookings-clean-empty">Chọn một booking ở cột trái để xem và chỉnh điều phối.</div>
            )}
          </div>
        </aside>
      </section>
    </div>
  );
}
