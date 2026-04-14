import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";

const DAY_LABELS = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

const FALLBACK_PAYLOAD = {
  staff: {
    name: "Trịnh Gia Hân",
    portal_role: "RECEPTIONIST",
    business_name: "An Nhiên Wellness Hub",
    city: "TP. Hồ Chí Minh",
    specialty: "Lễ tân & điều phối lịch hẹn",
    email: "trinh-gia-han@staff.lichhenso.vn",
  },
  stats: {
    total: 7,
    pending: 2,
    today: 3,
    completed: 28,
  },
  upcoming: [
    {
      id: "s1",
      service_title: "Vật lý trị liệu",
      customer_name: "Nguyễn Quỳnh Trâm",
      booking_date: "2026-04-13",
      start_time: "15:00",
      end_time: "16:00",
      staff_name: "Trịnh Gia Hân",
      resource_name: "Phòng trị liệu 02",
      status: "confirmed",
      business_name: "An Nhiên Wellness Hub",
    },
    {
      id: "s2",
      service_title: "Chăm sóc mẹ và bé",
      customer_name: "Lê Ngọc Mai",
      booking_date: "2026-04-13",
      start_time: "17:00",
      end_time: "18:00",
      staff_name: "Trịnh Gia Hân",
      resource_name: "Phòng chăm sóc 01",
      status: "pending",
      business_name: "An Nhiên Wellness Hub",
    },
    {
      id: "s3",
      service_title: "Tư vấn dinh dưỡng",
      customer_name: "Phạm Minh Đức",
      booking_date: "2026-04-14",
      start_time: "09:00",
      end_time: "09:45",
      staff_name: "Trịnh Gia Hân",
      resource_name: "Bàn tư vấn 03",
      status: "confirmed",
      business_name: "An Nhiên Wellness Hub",
    },
  ],
  schedules: [
    { id: "d1", day_of_week: 1, start_time: "08:00", end_time: "12:00" },
    { id: "d2", day_of_week: 1, start_time: "13:30", end_time: "17:30" },
    { id: "d3", day_of_week: 2, start_time: "08:00", end_time: "12:00" },
    { id: "d4", day_of_week: 3, start_time: "13:30", end_time: "17:30" },
    { id: "d5", day_of_week: 4, start_time: "08:00", end_time: "12:00" },
    { id: "d6", day_of_week: 5, start_time: "08:00", end_time: "12:00" },
  ],
};

function normalise(value, fallback = "Chưa cập nhật") {
  return String(value ?? "").trim() || fallback;
}

function getInitials(name = "") {
  return String(name || "NV")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function formatStatusLabel(status) {
  const key = String(status || "").toLowerCase();
  if (key === "pending") return "Chờ xác nhận";
  if (key === "confirmed") return "Đã xác nhận";
  if (key === "in_progress") return "Đang phục vụ";
  if (key === "completed") return "Hoàn tất";
  if (key === "cancelled") return "Đã hủy";
  return normalise(status, "Đang cập nhật");
}

function getStatusTone(status) {
  const key = String(status || "").toLowerCase();
  if (["confirmed", "completed"].includes(key)) return "success";
  if (["pending", "in_progress"].includes(key)) return "warning";
  if (["cancelled", "failed"].includes(key)) return "danger";
  return "neutral";
}

function groupCoverage(schedules = []) {
  const grouped = new Map();
  schedules.forEach((item) => {
    const index = Number(item.day_of_week) || 0;
    const label = DAY_LABELS[index];
    if (!grouped.has(label)) grouped.set(label, []);
    grouped.get(label).push(`${item.start_time} - ${item.end_time}`);
  });
  return Array.from(grouped.entries());
}

export default function StaffDashboard() {
  const [payload, setPayload] = useState(null);
  const [sourceMode, setSourceMode] = useState("api");

  useEffect(() => {
    let mounted = true;

    async function loadOverview() {
      try {
        const response = await Promise.race([
          http.get("/staff/overview"),
          new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 2500)),
        ]);

        if (!mounted) return;
        const incoming = response?.data || {};
        setPayload({
          staff: incoming.staff || incoming.profile || FALLBACK_PAYLOAD.staff,
          stats: incoming.stats || FALLBACK_PAYLOAD.stats,
          upcoming: incoming.upcoming || incoming.bookings || FALLBACK_PAYLOAD.upcoming,
          schedules: incoming.schedules || incoming.schedule || FALLBACK_PAYLOAD.schedules,
        });
        setSourceMode("api");
      } catch (error) {
        if (!mounted) return;
        setPayload(FALLBACK_PAYLOAD);
        setSourceMode("fallback");
      }
    }

    loadOverview();
    return () => {
      mounted = false;
    };
  }, []);

  const staff = payload?.staff || FALLBACK_PAYLOAD.staff;
  const stats = payload?.stats || FALLBACK_PAYLOAD.stats;
  const upcoming = payload?.upcoming || FALLBACK_PAYLOAD.upcoming;
  const coverage = useMemo(() => groupCoverage(payload?.schedules || []), [payload]);
  const nextBooking = upcoming[0] || null;

  const quickActions = useMemo(() => {
    const items = [];
    if (toNumber(stats.pending) > 0) {
      items.push({
        title: `${stats.pending} lịch đang chờ phản hồi`,
        desc: "Ưu tiên rà soát để xác nhận sớm hoặc báo lại cửa hàng nếu cần dời lịch.",
      });
    }
    if (toNumber(stats.today) > 0) {
      items.push({
        title: `${stats.today} lịch nằm trong hôm nay`,
        desc: "Chuẩn bị trước phòng, tài nguyên và thông tin khách để vào ca gọn hơn.",
      });
    }
    if (nextBooking) {
      items.push({
        title: `Lịch gần nhất bắt đầu lúc ${nextBooking.start_time}`,
        desc: `${nextBooking.customer_name} · ${nextBooking.service_title}`,
      });
    }
    if (!items.length) {
      items.push({
        title: "Hiện chưa có lịch cần xử lý gấp",
        desc: "Bạn có thể tranh thủ xem lại ca làm việc, thông báo mới hoặc hồ sơ cá nhân.",
      });
    }
    return items.slice(0, 3);
  }, [stats, nextBooking]);

  const kpis = [
    {
      title: "Lịch được giao",
      value: toNumber(stats.total),
      note: "Tổng lịch bạn có quyền theo dõi",
      tone: "primary",
    },
    {
      title: "Chờ phản hồi",
      value: toNumber(stats.pending),
      note: "Ưu tiên xử lý trước khi vào ca",
      tone: "warning",
    },
    {
      title: "Lịch hôm nay",
      value: toNumber(stats.today),
      note: "Nhịp việc của ngày hiện tại",
      tone: "success",
    },
    {
      title: "Đã hoàn tất",
      value: toNumber(stats.completed),
      note: "Khối lượng công việc đã xong",
      tone: "accent",
    },
  ];

  if (!payload) return <LoadingState label="Đang tải tổng quan nhân sự..." />;

  return (
    <div className="staff-overview-clean stack-list">
      <section className="card staff-overview-clean__hero">
        <div className="staff-overview-clean__hero-copy">
          <span className="eyebrow">Staff overview</span>
          <h2>Khu staff được làm lại để nhìn việc gọn hơn, vào ca nhanh hơn và bớt cảm giác rối.</h2>
          <p>
            Màn tổng quan này gom lịch gần nhất, nhịp việc trong ngày, khung giờ làm việc và hồ sơ cá nhân về một bố
            cục vừa màn hình hơn để bạn tập trung vào việc được giao thay vì phải dò từng khối nhỏ.
          </p>

          <div className="staff-overview-clean__hero-tags">
            <span>Booking được giao</span>
            <span>Ca làm việc</span>
            <span>Nhịp việc trong ngày</span>
            {sourceMode === "fallback" ? <span>Dữ liệu dự phòng</span> : null}
          </div>

          <div className="staff-overview-clean__hero-actions">
            <NavLink to="/staff/bookings" className="button primary">Mở booking được giao</NavLink>
            <NavLink to="/staff/attendance" className="button secondary">Đi tới chấm công</NavLink>
            <NavLink to="/staff/messages" className="button secondary">Tin nhắn</NavLink>
          </div>
        </div>

        <aside className="staff-overview-clean__profile card subtle">
          <div className="staff-overview-clean__profile-top">
            <div className="staff-overview-clean__avatar">{getInitials(staff.name)}</div>
            <div>
              <h3>{staff.name}</h3>
              <div className="staff-overview-clean__role">
                {staff.portal_role === "RECEPTIONIST" ? "Lễ tân / điều phối" : "Nhân viên phục vụ"}
              </div>
              <p>{staff.business_name}</p>
            </div>
          </div>

          <div className="staff-overview-clean__profile-meta">
            <span>{staff.city}</span>
            <span>{staff.specialty || "Vận hành dịch vụ"}</span>
            <span>{staff.email || "staff@lichhenso.vn"}</span>
          </div>

          {nextBooking ? (
            <div className="staff-overview-clean__next">
              <span className="eyebrow">Lịch cần ưu tiên</span>
              <strong>{nextBooking.service_title}</strong>
              <p>{nextBooking.customer_name} · {nextBooking.business_name || staff.business_name}</p>
              <div className="staff-overview-clean__next-grid">
                <div>
                  <small>Thời gian</small>
                  <strong>{nextBooking.booking_date}</strong>
                  <span>{nextBooking.start_time} - {nextBooking.end_time}</span>
                </div>
                <div>
                  <small>Tài nguyên</small>
                  <strong>{nextBooking.resource_name || "Đang cập nhật"}</strong>
                  <span className={`status-badge ${getStatusTone(nextBooking.status)}`}>
                    {formatStatusLabel(nextBooking.status)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="staff-overview-clean__empty-box">Hiện chưa có lịch sắp tới cần ưu tiên.</div>
          )}
        </aside>
      </section>

      <section className="staff-overview-clean__kpis">
        {kpis.map((item) => (
          <article key={item.title} className={`staff-overview-clean__kpi is-${item.tone}`}>
            <span>{item.title}</span>
            <strong>{item.value}</strong>
            <small>{item.note}</small>
          </article>
        ))}
      </section>

      <section className="staff-overview-clean__grid staff-overview-clean__grid--main">
        <section className="card staff-overview-clean__panel">
          <div className="staff-overview-clean__panel-head">
            <div>
              <span className="eyebrow">Booking sắp tới</span>
              <h3>Lịch cần theo dõi tiếp theo</h3>
              <p>Ưu tiên các lịch gần giờ phục vụ, đang chờ xác nhận hoặc còn thiếu tài nguyên.</p>
            </div>
          </div>

          <div className="staff-overview-clean__agenda-list">
            {upcoming.length ? (
              upcoming.map((item) => (
                <article key={item.id} className="staff-overview-clean__agenda-item">
                  <div className="staff-overview-clean__agenda-time">
                    <strong>{item.start_time}</strong>
                    <span>{item.booking_date}</span>
                  </div>

                  <div className="staff-overview-clean__agenda-copy">
                    <div className="staff-overview-clean__agenda-head">
                      <div>
                        <h4>{item.service_title}</h4>
                        <p>{item.customer_name} · {item.start_time} - {item.end_time}</p>
                      </div>
                      <span className={`status-badge ${getStatusTone(item.status)}`}>
                        {formatStatusLabel(item.status)}
                      </span>
                    </div>

                    <div className="staff-overview-clean__meta-line">
                      <span>{item.business_name || staff.business_name}</span>
                      <span>{item.resource_name || "Chưa gắn tài nguyên"}</span>
                    </div>
                  </div>
                </article>
              ))
            ) : (
              <div className="staff-overview-clean__inline-empty">Chưa có booking mới trong danh sách được giao.</div>
            )}
          </div>
        </section>

        <section className="card staff-overview-clean__panel">
          <div className="staff-overview-clean__panel-head compact">
            <div>
              <span className="eyebrow">Việc nên làm</span>
              <h3>Ưu tiên trong ngày</h3>
            </div>
          </div>

          <div className="staff-overview-clean__checklist">
            {quickActions.map((item, index) => (
              <article key={item.title} className="staff-overview-clean__checklist-item">
                <span>{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.desc}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </section>

      <section className="staff-overview-clean__grid staff-overview-clean__grid--secondary">
        <section className="card staff-overview-clean__panel">
          <div className="staff-overview-clean__panel-head compact">
            <div>
              <span className="eyebrow">Độ phủ lịch làm việc</span>
              <h3>Khung giờ đang mở</h3>
            </div>
          </div>

          <div className="staff-overview-clean__schedule-grid">
            {coverage.length ? (
              coverage.map(([day, slots]) => (
                <article key={day} className="staff-overview-clean__schedule-card">
                  <div className="staff-overview-clean__schedule-head">
                    <strong>{day}</strong>
                    <small>{slots.length} ca</small>
                  </div>
                  <div className="staff-overview-clean__slot-list">
                    {slots.map((slot) => (
                      <span key={slot}>{slot}</span>
                    ))}
                  </div>
                </article>
              ))
            ) : (
              <div className="staff-overview-clean__inline-empty">Chưa có ca làm việc nào được khai báo.</div>
            )}
          </div>
        </section>

        <section className="card staff-overview-clean__panel">
          <div className="staff-overview-clean__panel-head compact">
            <div>
              <span className="eyebrow">Thông tin đang dùng</span>
              <h3>Hồ sơ nhân sự</h3>
            </div>
          </div>

          <div className="staff-overview-clean__profile-list">
            <div>
              <small>Họ tên</small>
              <strong>{staff.name}</strong>
            </div>
            <div>
              <small>Vai trò</small>
              <strong>{staff.portal_role === "RECEPTIONIST" ? "Lễ tân / điều phối" : "Nhân viên phục vụ"}</strong>
            </div>
            <div>
              <small>Chuyên môn</small>
              <strong>{staff.specialty || "Đang cập nhật"}</strong>
            </div>
            <div>
              <small>Đơn vị</small>
              <strong>{staff.business_name}</strong>
            </div>
          </div>

          <div className="staff-overview-clean__mini-grid">
            <div>
              <small>Cổng nên mở tiếp</small>
              <strong>Booking được giao</strong>
            </div>
            <div>
              <small>Khu cần cập nhật thêm</small>
              <strong>Chấm công & lịch làm việc</strong>
            </div>
          </div>
        </section>
      </section>
    </div>
  );
}
