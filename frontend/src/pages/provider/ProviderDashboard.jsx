import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import { formatDateTime, formatStatusLabel, getProgressWidth } from "../../utils/adminPresentation";
import { getBusinessLogoMedia, getBusinessMedia } from "../../utils/publicMedia";

function formatCount(value) {
  return new Intl.NumberFormat("vi-VN").format(Number(value || 0));
}

function formatCurrency(value) {
  return `${new Intl.NumberFormat("vi-VN").format(Number(value || 0))} đ`;
}

function toTimestamp(dateValue, timeValue = "00:00") {
  const iso = `${dateValue || "1970-01-01"}T${timeValue || "00:00"}:00`;
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function getStatusTone(status) {
  const key = String(status || "").toLowerCase();
  if (["confirmed", "completed", "active"].includes(key)) return "success";
  if (["pending"].includes(key)) return "warning";
  if (["cancelled", "rejected", "inactive"].includes(key)) return "danger";
  return "default";
}

const FALLBACK_PAYLOAD = {
  business: {
    name: "An Nhiên Wellness Hub",
    category: "Sức khỏe & wellness",
    city: "TP. Hồ Chí Minh",
    district: "Quận 3",
    store_code: "LHS-WELL-003",
    phone: "0901 222 333",
    email: "partner@lichhenso.vn",
    address: "102 Võ Văn Tần, Quận 3, TP. Hồ Chí Minh",
    website: "https://lichhenso.vn",
    opening_hours: "08:00 - 21:00 mỗi ngày",
    short_description:
      "Trung tâm wellness triển khai đặt lịch online cho các dịch vụ chăm sóc sức khỏe, trị liệu và lớp nhỏ theo giờ.",
    logo_url: "",
    cover_image_url: "",
  },
  stats: {
    serviceCount: 12,
    bookingCount: 86,
    pendingCount: 6,
    staffCount: 9,
    resourceCount: 7,
    revenueMonth: 68400000,
  },
  latestBookings: [
    {
      id: 1,
      service_title: "Massage body 90 phút",
      customer_name: "Nguyễn Gia Hân",
      booking_date: "2026-04-07",
      start_time: "14:00",
      status: "confirmed",
      resource_name: "Phòng trị liệu 2",
    },
    {
      id: 2,
      service_title: "Yoga trị liệu nhóm nhỏ",
      customer_name: "Lê Thành Long",
      booking_date: "2026-04-07",
      start_time: "16:30",
      status: "pending",
      resource_name: "Studio A",
    },
    {
      id: 3,
      service_title: "Tư vấn dinh dưỡng 1:1",
      customer_name: "Trần Khánh Linh",
      booking_date: "2026-04-08",
      start_time: "09:30",
      status: "confirmed",
      resource_name: "Phòng tư vấn 1",
    },
    {
      id: 4,
      service_title: "Chăm sóc mẹ và bé tại trung tâm",
      customer_name: "Phạm Ngọc Ánh",
      booking_date: "2026-04-08",
      start_time: "11:00",
      status: "completed",
      resource_name: "Phòng chăm sóc 3",
    },
  ],
  resources: [
    { id: 1, name: "Phòng trị liệu 1", resource_type: "Phòng", zone: "Tầng 2", status: "active", capacity: 1 },
    { id: 2, name: "Phòng trị liệu 2", resource_type: "Phòng", zone: "Tầng 2", status: "active", capacity: 1 },
    { id: 3, name: "Studio A", resource_type: "Studio", zone: "Tầng 3", status: "active", capacity: 8 },
    { id: 4, name: "Ghế thư giãn 01", resource_type: "Thiết bị", zone: "Sảnh", status: "active", capacity: 1 },
  ],
  staffCoverage: [
    { id: 1, name: "Trần Hà Linh", specialty: "Điều phối vận hành", booking_total: 22 },
    { id: 2, name: "Nguyễn Quốc Bảo", specialty: "Massage trị liệu", booking_total: 18 },
    { id: 3, name: "Lê Ngọc Minh", specialty: "Yoga & wellness", booking_total: 15 },
    { id: 4, name: "Phan Thu Hằng", specialty: "Tư vấn dinh dưỡng", booking_total: 11 },
  ],
};

function SummaryCard({ label, value, hint, tone = "default" }) {
  return (
    <article className={`provider-clean-card provider-clean-summary-card ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </article>
  );
}

function MiniProgress({ label, value, max, tone = "default", sublabel }) {
  const width = getProgressWidth(value, max || 1);
  return (
    <div className="provider-clean-progress-row">
      <div className="provider-clean-progress-copy">
        <strong>{label}</strong>
        {sublabel ? <small>{sublabel}</small> : null}
      </div>
      <div className="provider-clean-progress-track">
        <span className={`provider-clean-progress-fill ${tone}`} style={{ width: `${width}%` }} />
      </div>
      <span className="provider-clean-progress-value">{formatCount(value)}</span>
    </div>
  );
}

export default function ProviderDashboard() {
  const [data, setData] = useState(null);
  const [sourceMode, setSourceMode] = useState("api");

  useEffect(() => {
    async function load() {
      try {
        const response = await Promise.race([
          http.get("/provider/dashboard"),
          new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 2500)),
        ]);
        setData(response.data || FALLBACK_PAYLOAD);
        setSourceMode("api");
      } catch (error) {
        setData(FALLBACK_PAYLOAD);
        setSourceMode("fallback");
      }
    }

    load();
  }, []);

  const business = data?.business || {};
  const stats = data?.stats || {};
  const latestBookings = data?.latestBookings || [];
  const resources = data?.resources || [];
  const staffCoverage = data?.staffCoverage || [];

  const sortedBookings = useMemo(
    () => [...latestBookings].sort((a, b) => toTimestamp(a.booking_date, a.start_time) - toTimestamp(b.booking_date, b.start_time)),
    [latestBookings]
  );

  const nextBookings = useMemo(() => {
    const now = Date.now();
    const future = sortedBookings.filter((item) => toTimestamp(item.booking_date, item.start_time) >= now && item.status !== "cancelled");
    return (future.length ? future : sortedBookings).slice(0, 5);
  }, [sortedBookings]);

  const summaryCards = useMemo(() => {
    const confirmationRate = stats.bookingCount
      ? `${Math.round(((stats.bookingCount - (stats.pendingCount || 0)) / stats.bookingCount) * 100)}% booking đã qua bước chờ`
      : "Chưa có booking phát sinh";

    return [
      {
        label: "Dịch vụ đang bán",
        value: formatCount(stats.serviceCount),
        hint: "Danh mục đang hiển thị trên website",
      },
      {
        label: "Booking tháng này",
        value: formatCount(stats.bookingCount),
        hint: confirmationRate,
      },
      {
        label: "Cần xác nhận",
        value: formatCount(stats.pendingCount),
        hint: stats.pendingCount ? "Nên xử lý sớm trong hôm nay" : "Luồng xác nhận đang ổn",
        tone: stats.pendingCount ? "warning" : "success",
      },
      {
        label: "Doanh thu tháng",
        value: formatCurrency(stats.revenueMonth ?? stats.revenue ?? 0),
        hint: "Chỉ số tổng hợp hiện tại",
        tone: "brand",
      },
    ];
  }, [stats]);

  const bookingSummary = useMemo(() => {
    const map = { pending: 0, confirmed: 0, completed: 0, cancelled: 0 };
    latestBookings.forEach((item) => {
      const key = String(item.status || "").toLowerCase();
      map[key] = (map[key] || 0) + 1;
    });
    return [
      { label: "Chờ xử lý", value: map.pending || 0, tone: "warning" },
      { label: "Đã xác nhận", value: map.confirmed || 0, tone: "success" },
      { label: "Hoàn tất", value: map.completed || 0, tone: "brand" },
      { label: "Đã hủy", value: map.cancelled || 0, tone: "danger" },
    ];
  }, [latestBookings]);

  const profileChecks = useMemo(() => {
    const checks = [
      { label: "Logo / ảnh bìa", done: Boolean(business.logo_url || business.cover_image_url) },
      { label: "Điện thoại & email", done: Boolean(business.phone && business.email) },
      { label: "Địa chỉ & khu vực", done: Boolean(business.address && business.city) },
      { label: "Website / landing page", done: Boolean(business.website) },
      { label: "Giờ mở cửa", done: Boolean(business.opening_hours) },
      { label: "Mô tả cửa hàng", done: Boolean(business.short_description) },
    ];
    const completed = checks.filter((item) => item.done).length;
    return {
      completed,
      total: checks.length,
      percent: Math.round((completed / checks.length) * 100),
      items: checks,
    };
  }, [business]);

  const maxBookingSummary = useMemo(
    () => Math.max(...bookingSummary.map((item) => Number(item.value || 0)), 1),
    [bookingSummary]
  );

  const topStaffMax = useMemo(
    () => Math.max(...staffCoverage.map((item) => Number(item.booking_total || 0)), 1),
    [staffCoverage]
  );

  const quickActions = useMemo(() => {
    return [
      {
        title: "Xử lý booking",
        desc: `${formatCount(stats.pendingCount)} lịch đang cần xem lại và xác nhận nhanh`,
        to: "/provider/bookings",
        tone: stats.pendingCount ? "warning" : "default",
      },
      {
        title: "Quản lý dịch vụ",
        desc: `${formatCount(stats.serviceCount)} dịch vụ đang mở bán cho khách`,
        to: "/provider/services",
        tone: "brand",
      },
      {
        title: "Nhân sự & tài nguyên",
        desc: `${formatCount(stats.staffCount)} nhân sự · ${formatCount(stats.resourceCount)} tài nguyên`,
        to: "/provider/staff",
        tone: "success",
      },
    ];
  }, [stats]);

  if (!data) return <LoadingState label="Đang tải tổng quan đối tác..." />;

  return (
    <div className="provider-clean-dashboard stack-list">
      <section className="provider-clean-hero card">
        <div className="provider-clean-hero-copy">
          <span className="provider-clean-eyebrow">Tổng quan đối tác</span>
          <h2>Bảng điều hành gọn hơn, vừa màn hình hơn và vẫn đủ để đối tác nhìn nhanh toàn bộ cửa hàng.</h2>
          <p>
            Tập trung vào những gì cần xử lý đầu tiên: booking đang chờ, năng lực phục vụ hiện tại, mức hoàn thiện hồ sơ
            và các thao tác quan trọng để cửa hàng vận hành gọn và rõ hơn mỗi ngày.
          </p>
          <div className="provider-clean-actions">
            <NavLink to="/provider/bookings" className="button primary">Đi tới booking</NavLink>
            <NavLink to="/provider/services" className="button secondary">Dịch vụ</NavLink>
            <NavLink to="/provider/profile" className="button secondary">Hồ sơ cửa hàng</NavLink>
            <NavLink to="/provider/messages" className="button secondary">Tin nhắn</NavLink>
          </div>
          <div className="provider-clean-chip-row">
            <span className="provider-clean-chip">Vừa màn hình</span>
            <span className="provider-clean-chip">Ưu tiên dữ liệu chính</span>
            <span className="provider-clean-chip">Thao tác nhanh</span>
            {sourceMode === "fallback" ? <span className="provider-clean-chip">Dữ liệu mẫu dự phòng</span> : null}
          </div>
        </div>

        <aside className="provider-clean-command">
          <div className="provider-clean-brand-row">
            <img src={getBusinessLogoMedia(business)} alt={business.name || "Logo"} className="provider-clean-logo" />
            <div>
              <strong>{business.name}</strong>
              <small>{business.category || "Danh mục"} · {[business.district, business.city].filter(Boolean).join(", ")}</small>
            </div>
          </div>

          <img src={getBusinessMedia(business)} alt={business.name || "Cửa hàng"} className="provider-clean-cover" />

          <div className="provider-clean-command-grid">
            <div>
              <span>Mã cửa hàng</span>
              <strong>{business.store_code || "STORE"}</strong>
            </div>
            <div>
              <span>Hồ sơ hoàn thiện</span>
              <strong>{profileChecks.percent}%</strong>
            </div>
            <div>
              <span>Giờ mở cửa</span>
              <strong>{business.opening_hours || "Đang cập nhật"}</strong>
            </div>
            <div>
              <span>Liên hệ chính</span>
              <strong>{business.phone || business.email || "Đang cập nhật"}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="provider-clean-summary-grid">
        {summaryCards.map((item) => (
          <SummaryCard key={item.label} {...item} />
        ))}
      </section>

      <section className="provider-clean-main-grid">
        <div className="stack-list">
          <article className="card provider-clean-card provider-clean-section-card">
            <div className="provider-clean-section-head">
              <div>
                <span className="provider-clean-eyebrow soft">Việc nên làm trước</span>
                <h3>Thao tác nhanh theo nhịp vận hành</h3>
              </div>
            </div>
            <div className="provider-clean-action-grid">
              {quickActions.map((item) => (
                <NavLink key={item.title} to={item.to} className={`provider-clean-action-card ${item.tone}`}>
                  <strong>{item.title}</strong>
                  <p>{item.desc}</p>
                  <span className="text-link">Mở ngay</span>
                </NavLink>
              ))}
            </div>
          </article>

          <article className="card provider-clean-card provider-clean-section-card">
            <div className="provider-clean-section-head between">
              <div>
                <span className="provider-clean-eyebrow soft">Booking sắp tới</span>
                <h3>Lịch cần nhìn thấy ngay</h3>
              </div>
              <NavLink to="/provider/bookings" className="button secondary small">Xem tất cả</NavLink>
            </div>
            <div className="provider-clean-booking-list">
              {!nextBookings.length ? (
                <div className="provider-clean-empty">Chưa có booking nào để hiển thị.</div>
              ) : (
                nextBookings.map((booking) => (
                  <article key={booking.id} className="provider-clean-booking-item">
                    <div className="provider-clean-booking-main">
                      <strong>{booking.service_title}</strong>
                      <small>{booking.customer_name || "Khách hàng đang cập nhật"}</small>
                    </div>
                    <div className="provider-clean-booking-meta">
                      <span>{formatDateTime(booking.booking_date, booking.start_time)}</span>
                      <small>{booking.resource_name || "Chưa gán tài nguyên"}</small>
                    </div>
                    <span className={`status-badge ${getStatusTone(booking.status)}`}>{formatStatusLabel(booking.status)}</span>
                  </article>
                ))
              )}
            </div>
          </article>
        </div>

        <div className="stack-list">
          <article className="card provider-clean-card provider-clean-section-card">
            <div className="provider-clean-section-head">
              <div>
                <span className="provider-clean-eyebrow soft">Tình trạng cửa hàng</span>
                <h3>Hồ sơ, nguồn lực và độ sẵn sàng</h3>
              </div>
            </div>

            <div className="provider-clean-mini-stats">
              <div className="provider-clean-mini-stat">
                <span>Địa chỉ</span>
                <strong>{business.address || "Đang cập nhật"}</strong>
              </div>
              <div className="provider-clean-mini-stat">
                <span>Website</span>
                <strong>{business.website || "Đang cập nhật"}</strong>
              </div>
            </div>

            <div className="provider-clean-check-grid">
              {profileChecks.items.map((item) => (
                <div key={item.label} className={`provider-clean-check-item ${item.done ? "done" : "todo"}`}>
                  <span>{item.label}</span>
                  <strong>{item.done ? "Đã có" : "Cần bổ sung"}</strong>
                </div>
              ))}
            </div>
          </article>

          <article className="card provider-clean-card provider-clean-section-card">
            <div className="provider-clean-section-head">
              <div>
                <span className="provider-clean-eyebrow soft">Hiệu suất nhanh</span>
                <h3>Nhìn nhanh trạng thái booking và đội ngũ</h3>
              </div>
            </div>

            <div className="provider-clean-progress-list">
              {bookingSummary.map((item) => (
                <MiniProgress key={item.label} label={item.label} value={item.value} max={maxBookingSummary} tone={item.tone} />
              ))}
            </div>

            <div className="provider-clean-divider" />

            <div className="provider-clean-progress-list">
              {!staffCoverage.length ? (
                <div className="provider-clean-empty">Chưa có dữ liệu nhân sự.</div>
              ) : (
                staffCoverage.slice(0, 4).map((item) => (
                  <MiniProgress
                    key={item.id}
                    label={item.name}
                    sublabel={item.specialty || "Chuyên môn đang cập nhật"}
                    value={item.booking_total}
                    max={topStaffMax}
                    tone="success"
                  />
                ))
              )}
            </div>
          </article>

          <article className="card provider-clean-card provider-clean-section-card">
            <div className="provider-clean-section-head between">
              <div>
                <span className="provider-clean-eyebrow soft">Tài nguyên đang có</span>
                <h3>Phòng, thiết bị và khu phục vụ</h3>
              </div>
              <NavLink to="/provider/resources" className="button secondary small">Quản lý</NavLink>
            </div>
            <div className="provider-clean-resource-list">
              {!resources.length ? (
                <div className="provider-clean-empty">Chưa có tài nguyên nào được khai báo.</div>
              ) : (
                resources.slice(0, 5).map((resource) => (
                  <div key={resource.id} className="provider-clean-resource-item">
                    <div>
                      <strong>{resource.name}</strong>
                      <small>{resource.resource_type || "Tài nguyên"} · {resource.zone || "Khu phục vụ"}</small>
                    </div>
                    <span className={`status-badge ${resource.status === "active" ? "success" : "warning"}`}>
                      {resource.capacity ? `${resource.capacity} chỗ` : formatStatusLabel(resource.status)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
