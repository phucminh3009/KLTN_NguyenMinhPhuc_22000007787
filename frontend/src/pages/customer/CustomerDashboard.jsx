import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import { getStoredUser } from "../../app/auth";

const STATUS_META = {
  pending: { label: "Chờ xác nhận", tone: "warning" },
  confirmed: { label: "Đã xác nhận", tone: "success" },
  in_progress: { label: "Đang phục vụ", tone: "success" },
  completed: { label: "Hoàn tất", tone: "success" },
  cancelled: { label: "Đã hủy", tone: "danger" },
};

function toDateTime(item) {
  if (!item?.booking_date) return new Date(0);
  return new Date(`${item.booking_date}T${item.start_time || "00:00"}:00`);
}

function formatDateVN(value) {
  if (!value) return "Đang cập nhật";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatTime(value) {
  return value ? value.slice(0, 5) : "--:--";
}

function formatMoney(value) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount <= 0) return "0đ";
  return `${amount.toLocaleString("vi-VN")}đ`;
}

function getStatusMeta(status) {
  const key = String(status || "").toLowerCase();
  return STATUS_META[key] || { label: status || "Đang cập nhật", tone: "default" };
}

function getFirstName(name) {
  const clean = String(name || "Khách hàng").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  return parts[parts.length - 1] || clean;
}

function getDistinctCount(items, key) {
  return new Set(items.map((item) => item[key]).filter(Boolean)).size;
}

function getCurrentMonthCount(items) {
  const now = new Date();
  return items.filter((item) => {
    const date = toDateTime(item);
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  }).length;
}

function getEstimatedSpend(items) {
  return items
    .filter((item) => String(item.status || "").toLowerCase() === "completed")
    .reduce((sum, item) => sum + Number(item.final_amount || item.total_amount || item.estimated_amount || 0), 0);
}

function buildStores(items) {
  const grouped = new Map();
  items.forEach((item) => {
    const name = String(item.business_name || "").trim();
    if (!name) return;
    if (!grouped.has(name)) {
      grouped.set(name, {
        name,
        count: 0,
        serviceTitle: item.service_title || "Dịch vụ đang cập nhật",
        lastVisit: item.booking_date,
      });
    }
    const entry = grouped.get(name);
    entry.count += 1;
    if (!entry.lastVisit || toDateTime(item) > new Date(`${entry.lastVisit}T00:00:00`)) {
      entry.lastVisit = item.booking_date;
      entry.serviceTitle = item.service_title || entry.serviceTitle;
    }
  });
  return Array.from(grouped.values())
    .sort((a, b) => new Date(`${b.lastVisit || "1970-01-01"}T00:00:00`) - new Date(`${a.lastVisit || "1970-01-01"}T00:00:00`))
    .slice(0, 4);
}

function buildRecommendations(metrics) {
  const list = [];
  if (metrics.pending.length) {
    list.push({
      title: `Có ${metrics.pending.length} lịch đang chờ xác nhận`,
      desc: "Theo dõi để phản hồi nhanh nếu cửa hàng đổi khung giờ hoặc cần bổ sung thông tin.",
      to: "/customer/bookings",
      cta: "Mở lịch của tôi",
    });
  }
  if (!metrics.upcoming.length) {
    list.push({
      title: "Bạn chưa có lịch sắp tới",
      desc: "Khám phá thêm dịch vụ phù hợp để giữ nhịp trải nghiệm đều hơn trong tháng.",
      to: "/services",
      cta: "Đặt thêm dịch vụ",
    });
  }
  if (!metrics.completed.length) {
    list.push({
      title: "Chưa có lịch hoàn tất để đánh giá",
      desc: "Sau khi trải nghiệm xong, bạn có thể quay lại trang lịch để đánh giá và lưu lại cửa hàng phù hợp.",
      to: "/customer/bookings",
      cta: "Xem lịch sử",
    });
  }
  if (!list.length) {
    list.push({
      title: "Tài khoản đang ở trạng thái tốt",
      desc: "Bạn có thể tiếp tục cập nhật hồ sơ, theo dõi thông báo và đặt thêm dịch vụ khi cần.",
      to: "/customer/profile",
      cta: "Cập nhật hồ sơ",
    });
  }
  return list.slice(0, 3);
}

export default function CustomerDashboard() {
  const [bookings, setBookings] = useState(null);
  const user = getStoredUser();

  useEffect(() => {
    let mounted = true;
    http
      .get("/customer/bookings")
      .then((response) => {
        if (!mounted) return;
        setBookings(response.data.items || []);
      })
      .catch(() => {
        if (!mounted) return;
        setBookings([]);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const metrics = useMemo(() => {
    const items = bookings || [];
    const sortedAsc = [...items].sort((a, b) => toDateTime(a) - toDateTime(b));
    const sortedDesc = [...items].sort((a, b) => toDateTime(b) - toDateTime(a));
    const today = new Date();
    const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const upcoming = sortedAsc.filter((item) => {
      const status = String(item.status || "").toLowerCase();
      return ["pending", "confirmed", "in_progress"].includes(status) && toDateTime(item) >= startToday;
    });
    const pending = items.filter((item) => String(item.status || "").toLowerCase() === "pending");
    const completed = items.filter((item) => String(item.status || "").toLowerCase() === "completed");
    const cancelled = items.filter((item) => String(item.status || "").toLowerCase() === "cancelled");
    const completionRate = items.length ? Math.round((completed.length / items.length) * 100) : 0;

    return {
      total: items.length,
      upcoming,
      pending,
      completed,
      cancelled,
      nextBooking: upcoming[0] || null,
      recent: sortedDesc.slice(0, 5),
      stores: getDistinctCount(items, "business_name"),
      staff: getDistinctCount(items, "staff_name"),
      thisMonth: getCurrentMonthCount(items),
      spend: getEstimatedSpend(items),
      completionRate,
      storesList: buildStores(sortedDesc),
    };
  }, [bookings]);

  if (!bookings) return <LoadingState />;

  const firstName = getFirstName(user?.name);
  const recommendations = buildRecommendations(metrics);

  return (
    <div className="customer-overview-clean stack-list">
      <section className="card customer-overview-clean__hero">
        <div className="customer-overview-clean__hero-copy">
          <span className="eyebrow">Customer overview</span>
          <h2>Chào {firstName}, khu khách hàng giờ đã gọn hơn, rõ lịch hơn và dễ theo dõi hơn.</h2>
          <p>
            Bạn có thể xem nhanh lịch sắp tới, việc cần làm, các cửa hàng đã trải nghiệm và tình trạng tài khoản
            trong một bố cục sạch, vừa màn hình và đủ chức năng hơn.
          </p>

          <div className="customer-overview-clean__hero-stats">
            <span>{metrics.total} booking</span>
            <span>{metrics.thisMonth} lịch trong tháng</span>
            <span>{metrics.stores} cửa hàng đã ghé</span>
          </div>

          <div className="customer-overview-clean__hero-actions">
            <NavLink to="/customer/bookings" className="button primary">Lịch của tôi</NavLink>
            <NavLink to="/services" className="button secondary">Đặt thêm dịch vụ</NavLink>
          </div>
        </div>

        <aside className="customer-overview-clean__next card subtle">
          <div className="customer-overview-clean__panel-head compact">
            <div>
              <span className="eyebrow">Lịch gần nhất</span>
              <h3>Cần theo dõi trước mắt</h3>
            </div>
            {metrics.nextBooking ? (
              <span className={`status-badge ${getStatusMeta(metrics.nextBooking.status).tone}`}>
                {getStatusMeta(metrics.nextBooking.status).label}
              </span>
            ) : (
              <span className="status-badge default">Chưa có lịch sắp tới</span>
            )}
          </div>

          {metrics.nextBooking ? (
            <>
              <div className="customer-overview-clean__next-main">
                <strong>{metrics.nextBooking.service_title || "Dịch vụ đang cập nhật"}</strong>
                <p>{metrics.nextBooking.business_name || "Cửa hàng đang cập nhật"}</p>
              </div>
              <div className="customer-overview-clean__next-grid">
                <div>
                  <small>Thời gian</small>
                  <strong>{formatDateVN(metrics.nextBooking.booking_date)} • {formatTime(metrics.nextBooking.start_time)}</strong>
                </div>
                <div>
                  <small>Nhân sự</small>
                  <strong>{metrics.nextBooking.staff_name || "Sẽ xác nhận sau"}</strong>
                </div>
                <div>
                  <small>Tài nguyên</small>
                  <strong>{metrics.nextBooking.resource_name || "Bố trí theo cửa hàng"}</strong>
                </div>
                <div>
                  <small>Thanh toán</small>
                  <strong>{formatMoney(metrics.nextBooking.final_amount || metrics.nextBooking.total_amount)}</strong>
                </div>
              </div>
            </>
          ) : (
            <div className="customer-overview-clean__empty-box">
              <strong>Bạn chưa có lịch nào sắp tới.</strong>
              <p>Khám phá thêm dịch vụ để khu khách hàng hiện lịch mới và trạng thái theo dõi.</p>
            </div>
          )}
        </aside>
      </section>

      <section className="customer-overview-clean__kpis">
        <article className="customer-overview-clean__kpi">
          <span>Tổng booking</span>
          <strong>{metrics.total}</strong>
          <small>Tất cả lịch đã tạo</small>
        </article>
        <article className="customer-overview-clean__kpi is-warning">
          <span>Chờ xác nhận</span>
          <strong>{metrics.pending.length}</strong>
          <small>Cần theo dõi phản hồi</small>
        </article>
        <article className="customer-overview-clean__kpi is-success">
          <span>Đã hoàn tất</span>
          <strong>{metrics.completed.length}</strong>
          <small>Lịch đã phục vụ xong</small>
        </article>
        <article className="customer-overview-clean__kpi is-accent">
          <span>Chi tiêu ước tính</span>
          <strong>{formatMoney(metrics.spend)}</strong>
          <small>Tính trên lịch hoàn tất</small>
        </article>
      </section>

      <section className="customer-overview-clean__grid customer-overview-clean__grid--main">
        <article className="card customer-overview-clean__panel">
          <div className="customer-overview-clean__panel-head">
            <div>
              <span className="eyebrow">Lịch sắp tới</span>
              <h3>Những booking cần theo dõi</h3>
            </div>
            <NavLink to="/customer/bookings" className="button secondary">Xem tất cả</NavLink>
          </div>

          {metrics.upcoming.length ? (
            <div className="customer-overview-clean__agenda-list">
              {metrics.upcoming.slice(0, 4).map((item) => {
                const meta = getStatusMeta(item.status);
                return (
                  <article key={item.id} className="customer-overview-clean__agenda-item">
                    <div className="customer-overview-clean__agenda-date">
                      <strong>{formatTime(item.start_time)}</strong>
                      <span>{formatDateVN(item.booking_date)}</span>
                    </div>
                    <div className="customer-overview-clean__agenda-copy">
                      <h4>{item.service_title || "Dịch vụ đang cập nhật"}</h4>
                      <p>{item.business_name || "Cửa hàng đang cập nhật"}</p>
                      <div className="customer-overview-clean__tags">
                        <span>{item.staff_name || "Nhân sự sẽ cập nhật"}</span>
                        <span>{item.resource_name || "Bố trí theo cửa hàng"}</span>
                      </div>
                    </div>
                    <span className={`status-badge ${meta.tone}`}>{meta.label}</span>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="customer-overview-clean__inline-empty">Chưa có lịch hẹn sắp tới để hiển thị tại đây.</div>
          )}
        </article>

        <div className="customer-overview-clean__side-stack">
          <article className="card customer-overview-clean__panel">
            <div className="customer-overview-clean__panel-head compact">
              <div>
                <span className="eyebrow">Tài khoản</span>
                <h3>Thông tin đang dùng</h3>
              </div>
            </div>
            <dl className="customer-overview-clean__profile-list">
              <div>
                <dt>Họ tên</dt>
                <dd>{user?.name || "Đang cập nhật"}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{user?.email || "Đang cập nhật"}</dd>
              </div>
              <div>
                <dt>Vai trò</dt>
                <dd>Khách hàng</dd>
              </div>
            </dl>
            <NavLink to="/customer/profile" className="button secondary">Cập nhật hồ sơ</NavLink>
          </article>

          <article className="card customer-overview-clean__panel">
            <div className="customer-overview-clean__panel-head compact">
              <div>
                <span className="eyebrow">Tóm tắt nhanh</span>
                <h3>Nhịp sử dụng tài khoản</h3>
              </div>
            </div>
            <div className="customer-overview-clean__mini-grid">
              <div>
                <strong>{metrics.stores}</strong>
                <span>Cửa hàng đã trải nghiệm</span>
              </div>
              <div>
                <strong>{metrics.staff}</strong>
                <span>Nhân sự từng phục vụ</span>
              </div>
              <div>
                <strong>{metrics.completionRate}%</strong>
                <span>Tỷ lệ hoàn tất</span>
              </div>
            </div>
          </article>
        </div>
      </section>

      <section className="customer-overview-clean__grid customer-overview-clean__grid--secondary">
        <article className="card customer-overview-clean__panel">
          <div className="customer-overview-clean__panel-head compact">
            <div>
              <span className="eyebrow">Gợi ý tiếp theo</span>
              <h3>Những việc nên làm lúc này</h3>
            </div>
          </div>

          <div className="customer-overview-clean__checklist">
            {recommendations.map((item, index) => (
              <div key={item.title} className="customer-overview-clean__checklist-item">
                <span className="customer-overview-clean__order">0{index + 1}</span>
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.desc}</p>
                </div>
                <NavLink to={item.to} className="button secondary">{item.cta}</NavLink>
              </div>
            ))}
          </div>
        </article>

        <article className="card customer-overview-clean__panel">
          <div className="customer-overview-clean__panel-head compact">
            <div>
              <span className="eyebrow">Cửa hàng đã ghé</span>
              <h3>Nhìn lại nơi bạn từng trải nghiệm</h3>
            </div>
          </div>

          {metrics.storesList.length ? (
            <div className="customer-overview-clean__store-list">
              {metrics.storesList.map((item) => (
                <article key={item.name} className="customer-overview-clean__store-item">
                  <strong>{item.name}</strong>
                  <p>{item.serviceTitle}</p>
                  <div>
                    <span>{item.count} booking</span>
                    <span>{formatDateVN(item.lastVisit)}</span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="customer-overview-clean__inline-empty">Danh sách cửa hàng đã trải nghiệm sẽ xuất hiện sau khi bạn bắt đầu đặt lịch.</div>
          )}
        </article>
      </section>

      <section className="card customer-overview-clean__panel">
        <div className="customer-overview-clean__panel-head">
          <div>
            <span className="eyebrow">Lịch sử gần đây</span>
            <h3>Các booking vừa cập nhật</h3>
          </div>
          <NavLink to="/customer/bookings" className="button secondary">Mở trang lịch</NavLink>
        </div>

        {metrics.recent.length ? (
          <div className="customer-overview-clean__history-grid">
            {metrics.recent.map((item) => {
              const meta = getStatusMeta(item.status);
              return (
                <article className="customer-overview-clean__history-card" key={item.id}>
                  <div className="customer-overview-clean__history-top">
                    <span className={`status-badge ${meta.tone}`}>{meta.label}</span>
                    <small>{formatDateVN(item.booking_date)} • {formatTime(item.start_time)}</small>
                  </div>
                  <h4>{item.service_title || "Dịch vụ đang cập nhật"}</h4>
                  <p>{item.business_name || "Cửa hàng đang cập nhật"}</p>
                  <div className="customer-overview-clean__tags">
                    <span>{item.staff_name || "Nhân sự sẽ cập nhật"}</span>
                    <span>{formatMoney(item.final_amount || item.total_amount)}</span>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="customer-overview-clean__inline-empty">Bạn chưa có booking nào để hiển thị trong lịch sử gần đây.</div>
        )}
      </section>
    </div>
  );
}
