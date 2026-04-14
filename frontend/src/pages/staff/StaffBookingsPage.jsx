import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";

const FALLBACK_PAYLOAD = {
  permissions: {
    receptionist: true,
  },
  staff: {
    name: "Trịnh Gia Hân",
    business_name: "An Nhiên Wellness Hub",
    portal_role: "RECEPTIONIST",
    email: "trinh-gia-han@staff.lichhenso.vn",
  },
  staffList: [
    { id: 1, name: "Trịnh Gia Hân" },
    { id: 2, name: "Lê Ngọc Mai" },
    { id: 3, name: "Nguyễn Gia Bảo" },
  ],
  resources: [
    { id: 11, name: "Quầy tiếp nhận 01" },
    { id: 12, name: "Phòng trị liệu 02" },
    { id: 13, name: "Bàn tư vấn 03" },
  ],
  items: [
    {
      id: 201,
      service_title: "Vật lý trị liệu",
      customer_name: "Nguyễn Quỳnh Trâm",
      contact_phone: "0908 111 222",
      booking_date: "2026-04-13",
      start_time: "15:00",
      end_time: "16:00",
      status: "confirmed",
      staff_id: 2,
      staff_name: "Lê Ngọc Mai",
      resource_id: 12,
      resource_name: "Phòng trị liệu 02",
      business_name: "An Nhiên Wellness Hub",
      note: "Khách cần hỗ trợ vào sớm 10 phút để kiểm tra hồ sơ trị liệu trước buổi chính.",
    },
    {
      id: 202,
      service_title: "Chăm sóc mẹ và bé",
      customer_name: "Phạm Thu Huyền",
      contact_phone: "0934 555 888",
      booking_date: "2026-04-13",
      start_time: "17:00",
      end_time: "18:00",
      status: "pending",
      staff_id: 1,
      staff_name: "Trịnh Gia Hân",
      resource_id: 11,
      resource_name: "Quầy tiếp nhận 01",
      business_name: "An Nhiên Wellness Hub",
      note: "Khách lần đầu sử dụng dịch vụ, ưu tiên giải thích rõ quy trình và chi phí phát sinh nếu có.",
    },
    {
      id: 203,
      service_title: "Tư vấn dinh dưỡng",
      customer_name: "Lê Minh Đức",
      contact_phone: "0912 345 678",
      booking_date: "2026-04-14",
      start_time: "09:00",
      end_time: "09:45",
      status: "in_progress",
      staff_id: 3,
      staff_name: "Nguyễn Gia Bảo",
      resource_id: 13,
      resource_name: "Bàn tư vấn 03",
      business_name: "An Nhiên Wellness Hub",
      note: "Ca này cần xác nhận lại gói dịch vụ đang dùng trước khi hoàn tất.",
    },
    {
      id: 204,
      service_title: "Gội đầu dưỡng sinh",
      customer_name: "Đặng Phương Anh",
      contact_phone: "0987 234 789",
      booking_date: "2026-04-12",
      start_time: "10:00",
      end_time: "11:00",
      status: "completed",
      staff_id: 2,
      staff_name: "Lê Ngọc Mai",
      resource_id: 12,
      resource_name: "Phòng trị liệu 02",
      business_name: "An Nhiên Wellness Hub",
      note: "Đã phục vụ xong, khách phản hồi tích cực về trải nghiệm tại quầy.",
    },
  ],
};

function normalise(value, fallback = "Chưa cập nhật") {
  return String(value ?? "").trim() || fallback;
}

function formatStatusLabel(status) {
  const key = String(status || "").toLowerCase();
  if (key === "pending") return "Chờ xác nhận";
  if (key === "confirmed") return "Đã xác nhận";
  if (key === "in_progress") return "Đang phục vụ";
  if (key === "completed") return "Hoàn tất";
  if (key === "cancelled") return "Đã hủy";
  return normalise(status, "Đang xử lý");
}

function getStatusTone(status) {
  const key = String(status || "").toLowerCase();
  if (["confirmed", "completed"].includes(key)) return "success";
  if (["pending", "in_progress"].includes(key)) return "warning";
  if (["cancelled", "failed"].includes(key)) return "danger";
  return "default";
}

function createDraft(item) {
  return {
    status: item.status || "pending",
    staff_id: item.staff_id ? String(item.staff_id) : "",
    resource_id: item.resource_id ? String(item.resource_id) : "",
  };
}

function toDateTime(item) {
  if (!item?.booking_date) return new Date(0);
  return new Date(`${item.booking_date}T${item.start_time || "00:00"}:00`);
}

function formatDate(value) {
  if (!value) return "Chưa cập nhật";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatTime(value) {
  return value ? value.slice(0, 5) : "--:--";
}

export default function StaffBookingsPage() {
  const [payload, setPayload] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceMode, setSourceMode] = useState("api");

  async function load() {
    try {
      const response = await Promise.race([
        http.get("/staff/bookings"),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 2500)),
      ]);
      const incoming = response?.data || {};
      const merged = {
        permissions: incoming.permissions || FALLBACK_PAYLOAD.permissions,
        staff: incoming.staff || FALLBACK_PAYLOAD.staff,
        staffList: incoming.staffList || FALLBACK_PAYLOAD.staffList,
        resources: incoming.resources || FALLBACK_PAYLOAD.resources,
        items: incoming.items || FALLBACK_PAYLOAD.items,
      };
      setPayload(merged);
      const items = merged.items || [];
      setDrafts(Object.fromEntries(items.map((item) => [item.id, createDraft(item)])));
      setSelectedId((current) => current || items[0]?.id || null);
      setSourceMode("api");
    } catch (error) {
      const items = FALLBACK_PAYLOAD.items || [];
      setPayload(FALLBACK_PAYLOAD);
      setDrafts(Object.fromEntries(items.map((item) => [item.id, createDraft(item)])));
      setSelectedId((current) => current || items[0]?.id || null);
      setSourceMode("fallback");
    }
  }

  useEffect(() => {
    load();
  }, []);

  const rows = useMemo(() => {
    const source = payload?.items || [];
    const keyword = query.trim().toLowerCase();
    return source
      .filter((item) => {
        const haystack = [
          item.service_title,
          item.customer_name,
          item.booking_date,
          item.staff_name,
          item.resource_name,
          item.business_name,
        ]
          .join(" ")
          .toLowerCase();
        const matchKeyword = !keyword || haystack.includes(keyword);
        const matchStatus = statusFilter === "all" || String(item.status) === statusFilter;
        return matchKeyword && matchStatus;
      })
      .sort((a, b) => toDateTime(a) - toDateTime(b));
  }, [payload, query, statusFilter]);

  useEffect(() => {
    if (!rows.length) {
      setSelectedId(null);
      return;
    }
    if (!rows.some((row) => row.id === selectedId)) {
      setSelectedId(rows[0].id);
    }
  }, [rows, selectedId]);

  const selected = rows.find((item) => item.id === selectedId) || rows[0] || null;

  const stats = useMemo(() => {
    const items = payload?.items || [];
    return {
      total: items.length,
      pending: items.filter((item) => item.status === "pending").length,
      confirmed: items.filter((item) => item.status === "confirmed").length,
      completed: items.filter((item) => item.status === "completed").length,
    };
  }, [payload]);

  const spotlightFacts = useMemo(() => {
    if (!selected) return [];
    return [
      { label: "Khách hàng", value: selected.customer_name },
      { label: "Số điện thoại", value: selected.contact_phone || "Chưa có" },
      { label: "Thời gian", value: `${formatDate(selected.booking_date)} • ${formatTime(selected.start_time)} - ${formatTime(selected.end_time)}` },
      { label: "Tài nguyên", value: selected.resource_name || "Tự sắp xếp" },
    ];
  }, [selected]);

  const quickNotes = useMemo(() => {
    const items = [];
    if (stats.pending > 0) {
      items.push(`${stats.pending} booking đang chờ phản hồi để vào ca đúng nhịp.`);
    }
    if (selected?.status === "pending") {
      items.push("Booking đang chọn nên được xác nhận hoặc báo lại cửa hàng sớm.");
    }
    if (selected?.resource_name) {
      items.push(`Tài nguyên hiện tại: ${selected.resource_name}. Nên rà lại trước khi tiếp nhận khách.`);
    }
    if (!items.length) {
      items.push("Hiện chưa có mục gấp. Bạn có thể rà lại lịch tiếp theo và cập nhật hồ sơ làm việc.");
    }
    return items.slice(0, 3);
  }, [stats, selected]);

  async function saveCurrent() {
    if (!selected) return;
    try {
      const response = await http.put(`/staff/bookings/${selected.id}`, {
        ...drafts[selected.id],
        staff_id: drafts[selected.id]?.staff_id || null,
        resource_id: drafts[selected.id]?.resource_id || null,
      });
      setMessage(response?.data?.message || "Đã cập nhật booking được giao.");
      await load();
    } catch (error) {
      const nextItems = (payload?.items || []).map((item) =>
        item.id === selected.id
          ? {
              ...item,
              ...drafts[selected.id],
              staff_name:
                (payload?.staffList || []).find((staff) => String(staff.id) === String(drafts[selected.id]?.staff_id))
                  ?.name || item.staff_name,
              resource_name:
                (payload?.resources || []).find((resource) => String(resource.id) === String(drafts[selected.id]?.resource_id))
                  ?.name || item.resource_name,
            }
          : item,
      );
      setPayload((prev) => ({ ...(prev || FALLBACK_PAYLOAD), items: nextItems }));
      setMessage("Đã lưu mô phỏng trên giao diện vì API chưa phản hồi.");
      setSourceMode("fallback");
    }
  }

  function updateDraft(field, value) {
    if (!selected) return;
    setDrafts((prev) => ({
      ...prev,
      [selected.id]: {
        ...prev[selected.id],
        [field]: value,
      },
    }));
  }

  if (!payload) return <LoadingState label="Đang tải booking được giao..." />;

  return (
    <div className="staff-bookings-clean stack-list">
      {message ? (
        <div className={`staff-bookings-clean__alert ${message.toLowerCase().includes("không thể") ? "danger" : "success"}`}>
          {message}
        </div>
      ) : null}

      <section className="card staff-bookings-clean__hero">
        <div className="staff-bookings-clean__hero-copy">
          <span className="eyebrow">Booking được giao</span>
          <h2>Nhìn việc rõ hơn, cập nhật nhanh hơn và bớt rối hơn trong cùng một màn điều phối.</h2>
          <p>
            Màn này gom hàng đợi booking, trọng tâm ca đang chọn và các thao tác cập nhật vào một bố cục dễ quét hơn,
            để nhân sự tập trung vào khách sắp đến thay vì lục lại nhiều khối thông tin rời rạc.
          </p>

          <div className="staff-bookings-clean__hero-actions">
            <button className="button primary" type="button" onClick={() => selected && saveCurrent()} disabled={!selected}>
              Lưu booking đang chọn
            </button>
            <button className="button secondary" type="button" onClick={() => setSelectedId(rows[0]?.id || null)}>
              Về booking đầu tiên
            </button>
          </div>

          <div className="staff-bookings-clean__hero-tags">
            <span>Danh sách cần xử lý</span>
            <span>Chi tiết booking</span>
            <span>Cập nhật nhanh</span>
            {sourceMode === "fallback" ? <span>Dữ liệu dự phòng</span> : null}
          </div>
        </div>

        <aside className="staff-bookings-clean__hero-panel">
          <div className="staff-bookings-clean__hero-panel-head">
            <div>
              <small>Nhịp xử lý hiện tại</small>
              <h3>{payload.staff?.name || "Nhân sự nội bộ"}</h3>
              <p>{payload.staff?.business_name || "Đơn vị đang làm việc"}</p>
            </div>
            <span className="status-badge warning">{stats.pending} chờ xử lý</span>
          </div>

          <div className="staff-bookings-clean__hero-panel-grid">
            <div>
              <small>Vai trò</small>
              <strong>{payload.permissions?.receptionist ? "Lễ tân / điều phối" : normalise(payload.staff?.portal_role, "Nhân viên")}</strong>
            </div>
            <div>
              <small>Booking truy cập được</small>
              <strong>{stats.total}</strong>
            </div>
            <div>
              <small>Sẵn sàng tiếp nhận</small>
              <strong>{stats.confirmed}</strong>
            </div>
            <div>
              <small>Đã hoàn tất</small>
              <strong>{stats.completed}</strong>
            </div>
          </div>

          <ul className="staff-bookings-clean__hero-panel-list">
            {quickNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </aside>
      </section>

      <section className="staff-bookings-clean__stats-grid">
        <article className="card staff-bookings-clean__stat-card info">
          <span>Tổng booking</span>
          <strong>{stats.total}</strong>
          <small>Tất cả lịch trong phạm vi tài khoản</small>
        </article>
        <article className="card staff-bookings-clean__stat-card warning">
          <span>Chờ xử lý</span>
          <strong>{stats.pending}</strong>
          <small>Ưu tiên phản hồi sớm trước giờ hẹn</small>
        </article>
        <article className="card staff-bookings-clean__stat-card success">
          <span>Đã xác nhận</span>
          <strong>{stats.confirmed}</strong>
          <small>Sẵn sàng tiếp nhận hoặc phục vụ</small>
        </article>
        <article className="card staff-bookings-clean__stat-card default">
          <span>Hoàn tất</span>
          <strong>{stats.completed}</strong>
          <small>Lịch đã đóng và hoàn thành quy trình</small>
        </article>
      </section>

      <section className="card staff-bookings-clean__filters">
        <div className="staff-bookings-clean__filters-head">
          <div>
            <span className="eyebrow">Bộ lọc nhanh</span>
            <h3>Tìm booking theo khách, dịch vụ hoặc trạng thái</h3>
          </div>
          <span className="staff-bookings-clean__record-badge">{rows.length} mục hiển thị</span>
        </div>

        <div className="staff-bookings-clean__filters-grid">
          <label>
            Tìm nhanh
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tên khách, dịch vụ, ngày hoặc tài nguyên..."
            />
          </label>

          <label>
            Trạng thái
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">Tất cả trạng thái</option>
              <option value="pending">Chờ xác nhận</option>
              <option value="confirmed">Đã xác nhận</option>
              <option value="in_progress">Đang phục vụ</option>
              <option value="completed">Hoàn tất</option>
              <option value="cancelled">Đã hủy</option>
            </select>
          </label>
        </div>
      </section>

      <section className="staff-bookings-clean__workspace">
        <section className="card staff-bookings-clean__list-card">
          <div className="staff-bookings-clean__section-head">
            <div>
              <span className="eyebrow">Hàng đợi booking</span>
              <h3>Danh sách việc đang theo dõi</h3>
            </div>
            <span className="status-badge default">{rows.length} booking</span>
          </div>

          <div className="staff-bookings-clean__list">
            {rows.length ? (
              rows.map((item) => (
                <article
                  key={item.id}
                  className={`staff-bookings-clean__list-item ${item.id === selected?.id ? "is-active" : ""}`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <div className="staff-bookings-clean__list-top">
                    <strong>{item.service_title}</strong>
                    <span className={`status-badge ${getStatusTone(item.status)}`}>{formatStatusLabel(item.status)}</span>
                  </div>
                  <div className="staff-bookings-clean__list-meta">
                    <span>{item.customer_name}</span>
                    <span>{formatDate(item.booking_date)}</span>
                    <span>{formatTime(item.start_time)} - {formatTime(item.end_time)}</span>
                  </div>
                  <div className="staff-bookings-clean__list-meta muted">
                    <span>{item.staff_name || payload.staff?.name || "Chưa gán nhân sự"}</span>
                    <span>{item.resource_name || "Tự sắp xếp tài nguyên"}</span>
                  </div>
                </article>
              ))
            ) : (
              <div className="staff-bookings-clean__empty">Không có booking nào phù hợp với bộ lọc hiện tại.</div>
            )}
          </div>
        </section>

        <section className="staff-bookings-clean__detail-stack">
          {selected ? (
            <>
              <article className="card staff-bookings-clean__detail-card">
                <div className="staff-bookings-clean__section-head">
                  <div>
                    <span className="eyebrow">Booking đang chọn</span>
                    <h3>{selected.service_title}</h3>
                  </div>
                  <span className={`status-badge ${getStatusTone(selected.status)}`}>{formatStatusLabel(selected.status)}</span>
                </div>

                <div className="staff-bookings-clean__detail-grid">
                  {spotlightFacts.map((fact) => (
                    <div key={fact.label}>
                      <small>{fact.label}</small>
                      <strong>{fact.value}</strong>
                    </div>
                  ))}
                </div>

                <div className="staff-bookings-clean__note-box">
                  <small>Ghi chú booking</small>
                  <p>{selected.note || "Không có ghi chú thêm."}</p>
                </div>
              </article>

              <article className="card staff-bookings-clean__editor-card">
                <div className="staff-bookings-clean__section-head compact">
                  <div>
                    <span className="eyebrow">Cập nhật nhanh</span>
                    <h3>Điều phối ngay trên booking đang chọn</h3>
                  </div>
                </div>

                <div className="staff-bookings-clean__editor-grid">
                  <label>
                    Trạng thái
                    <select
                      value={drafts[selected.id]?.status || selected.status}
                      onChange={(event) => updateDraft("status", event.target.value)}
                    >
                      {payload.permissions?.receptionist ? <option value="pending">pending</option> : null}
                      <option value="confirmed">confirmed</option>
                      <option value="in_progress">in_progress</option>
                      <option value="completed">completed</option>
                      {payload.permissions?.receptionist ? <option value="cancelled">cancelled</option> : null}
                    </select>
                  </label>

                  {payload.permissions?.receptionist ? (
                    <>
                      <label>
                        Nhân sự phụ trách
                        <select
                          value={drafts[selected.id]?.staff_id || ""}
                          onChange={(event) => updateDraft("staff_id", event.target.value)}
                        >
                          <option value="">Chưa gán</option>
                          {(payload.staffList || []).map((staff) => (
                            <option key={staff.id} value={staff.id}>
                              {staff.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label>
                        Tài nguyên
                        <select
                          value={drafts[selected.id]?.resource_id || ""}
                          onChange={(event) => updateDraft("resource_id", event.target.value)}
                        >
                          <option value="">Tự sắp xếp</option>
                          {(payload.resources || []).map((resource) => (
                            <option key={resource.id} value={resource.id}>
                              {resource.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  ) : null}
                </div>

                <div className="staff-bookings-clean__editor-actions">
                  <button className="button primary" type="button" onClick={saveCurrent}>
                    Lưu cập nhật
                  </button>
                  <button className="button secondary" type="button" onClick={load}>
                    Làm mới dữ liệu
                  </button>
                </div>
              </article>
            </>
          ) : (
            <article className="card staff-bookings-clean__detail-card">
              <div className="staff-bookings-clean__empty">Chọn một booking để xem chi tiết và cập nhật nhanh.</div>
            </article>
          )}
        </section>
      </section>
    </div>
  );
}
