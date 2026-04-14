import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import {
  formatDate,
  formatDateTime,
  formatStatusLabel,
  getProgressWidth,
  sortByTotalDesc,
} from "../../utils/adminPresentation";

function formatCount(value) {
  return new Intl.NumberFormat("vi-VN").format(Number(value || 0));
}

function formatCompact(value) {
  return new Intl.NumberFormat("vi-VN", { notation: "compact" }).format(Number(value || 0));
}

function toneForStatus(value) {
  const key = String(value || "").toLowerCase();
  if (["approved", "active", "confirmed", "completed", "done"].includes(key)) return "success";
  if (["pending", "new", "draft", "consulting", "processing"].includes(key)) return "warning";
  if (["rejected", "cancelled", "inactive"].includes(key)) return "danger";
  return "default";
}

function MetricCard({ label, value, note, tone = "default" }) {
  return (
    <article className={`admin-hq-metric admin-hq-metric--${tone}`}>
      <span className="admin-hq-metric__label">{label}</span>
      <strong>{value}</strong>
      <p>{note}</p>
    </article>
  );
}

function QueueCard({ title, value, desc, to, tone = "default" }) {
  return (
    <NavLink to={to} className={`admin-hq-queue admin-hq-queue--${tone}`}>
      <div>
        <span>{title}</span>
        <strong>{value}</strong>
        <p>{desc}</p>
      </div>
      <span className="admin-hq-link">Mở nhanh</span>
    </NavLink>
  );
}

function ActivityItem({ title, subtitle, meta, status }) {
  return (
    <article className="admin-hq-activity">
      <div className="admin-hq-activity__copy">
        <strong>{title}</strong>
        <p>{subtitle}</p>
      </div>
      <div className="admin-hq-activity__meta">
        <span>{meta}</span>
        {status ? <span className={`status-badge ${toneForStatus(status)}`}>{formatStatusLabel(status)}</span> : null}
      </div>
    </article>
  );
}

function EmptyBlock({ text }) {
  return <div className="admin-hq-empty">{text}</div>;
}

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const response = await http.get("/admin/dashboard");
        if (!active) return;
        setData(response.data);
      } catch (err) {
        if (!active) return;
        setError(err?.response?.data?.message || "Không tải được dữ liệu tổng quan admin.");
      }
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const cityCoverage = useMemo(() => sortByTotalDesc(data?.cityCoverage), [data]);
  const latestBookings = useMemo(() => (data?.latestBookings || []).slice(0, 6), [data]);
  const latestApplications = useMemo(() => (data?.latestPartnerApplications || []).slice(0, 5), [data]);
  const latestLeads = useMemo(() => (data?.latestLeads || []).slice(0, 5), [data]);
  const cityMax = useMemo(() => Math.max(...cityCoverage.map((item) => Number(item.total || 0)), 1), [cityCoverage]);

  const stats = data?.stats || {};

  const priorityItems = useMemo(
    () => [
      {
        title: "Hồ sơ hợp tác",
        value: `${formatCount(stats.pendingPartners)} hồ sơ`,
        desc: "Ưu tiên duyệt nhanh để mở rộng mạng lưới cửa hàng.",
        tone: Number(stats.pendingPartners) > 0 ? "warning" : "success",
        to: "/admin/applications",
      },
      {
        title: "Lead liên hệ",
        value: `${formatCount(stats.leads)} yêu cầu`,
        desc: "Không để rơi nhịp tư vấn của cửa hàng đang quan tâm triển khai.",
        tone: Number(stats.leads) > 0 ? "warning" : "default",
        to: "/admin/leads",
      },
      {
        title: "Đơn đặt lịch mới",
        value: `${formatCount(latestBookings.length)} lịch`,
        desc: "Kiểm tra lịch mới để tránh sót xác nhận, cửa hàng hoặc tài nguyên.",
        tone: "brand",
        to: "/admin/bookings",
      },
      {
        title: "Hỗ trợ cần theo dõi",
        value: `${formatCount(stats.supportTickets || 0)} ticket`,
        desc: "Giữ trải nghiệm vận hành và hỗ trợ khách hàng nhất quán.",
        tone: Number(stats.supportTickets || 0) > 0 ? "danger" : "default",
        to: "/admin/support",
      },
    ],
    [latestBookings.length, stats.leads, stats.pendingPartners, stats.supportTickets],
  );

  const metrics = useMemo(
    () => [
      {
        label: "Đối tác đang hoạt động",
        value: formatCount(stats.businesses),
        note: `${formatCount(cityCoverage.length)} khu vực đã có mô hình`,
        tone: "success",
      },
      {
        label: "Đơn đặt lịch toàn hệ thống",
        value: formatCount(stats.bookings),
        note: "Theo dõi nhịp phát sinh booking toàn sàn",
        tone: "brand",
      },
      {
        label: "Khách hàng đã lưu",
        value: formatCount(stats.customers),
        note: "Tập khách hàng đang sử dụng nền tảng",
        tone: "default",
      },
      {
        label: "Dịch vụ đang công khai",
        value: formatCount(stats.services),
        note: "Độ phủ danh mục cần theo dõi liên tục",
        tone: "default",
      },
      {
        label: "Tài nguyên đang quản lý",
        value: formatCount(stats.resources),
        note: "Phòng, thiết bị và khu phục vụ của đối tác",
        tone: "default",
      },
    ],
    [cityCoverage.length, stats.bookings, stats.businesses, stats.customers, stats.resources, stats.services],
  );

  const highlights = useMemo(
    () => [
      {
        label: "Độ phủ khu vực",
        value: formatCount(cityCoverage.length),
        note: cityCoverage[0] ? `${cityCoverage[0].city} đang dẫn đầu mạng lưới` : "Chưa có dữ liệu khu vực",
      },
      {
        label: "Nhịp đầu vào",
        value: formatCompact(Number(stats.pendingPartners || 0) + Number(stats.leads || 0)),
        note: "Tổng hồ sơ hợp tác và lead đang cần phản hồi",
      },
      {
        label: "Điều phối gần đây",
        value: latestBookings.length ? `${latestBookings.length}/6` : "0/6",
        note: "Số booking mới đang hiển thị trong bảng rà soát nhanh",
      },
    ],
    [cityCoverage, latestBookings.length, stats.leads, stats.pendingPartners],
  );

  if (!data && !error) return <LoadingState />;

  if (error) {
    return (
      <div className="card admin-hq-error">
        <span className="eyebrow">Không tải được dữ liệu</span>
        <h3>Tổng quan admin đang tạm thời chưa hiển thị được.</h3>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="stack-list admin-hq-shell">
      <section className="card admin-hq-hero">
        <div className="admin-hq-hero__main">
          <span className="eyebrow">Công quản trị hệ thống</span>
          <h2>Bảng điều hành admin gọn hơn, rõ thứ tự ưu tiên và dễ kiểm soát toàn sàn hơn.</h2>
          <p>
            Tập trung các việc admin phải nhìn mỗi ngày: đối tác cần duyệt, lead cần phản hồi,
            booking mới phát sinh, độ phủ khu vực và các tín hiệu vận hành cần chạm vào trước.
          </p>

          <div className="admin-hq-hero__actions">
            <NavLink to="/admin/applications" className="button primary">Duyệt hồ sơ</NavLink>
            <NavLink to="/admin/leads" className="button secondary">Xử lý lead</NavLink>
            <NavLink to="/admin/reports" className="button secondary">Mở báo cáo</NavLink>
            <NavLink to="/admin/messages" className="button secondary">Tin nhắn vận hành</NavLink>
          </div>

          <div className="admin-hq-topline">
            <article>
              <small>Mạng lưới đang hoạt động</small>
              <strong>{formatCount(stats.businesses)}</strong>
            </article>
            <article>
              <small>Booking toàn hệ thống</small>
              <strong>{formatCount(stats.bookings)}</strong>
            </article>
            <article>
              <small>Lead cần phản hồi</small>
              <strong>{formatCount(stats.leads)}</strong>
            </article>
          </div>
        </div>

        <aside className="admin-hq-hero__aside">
          <div className="admin-hq-prioritybox">
            <span className="eyebrow">Ưu tiên hôm nay</span>
            <h3>Những đầu việc nên chạm vào trước</h3>
            <div className="admin-hq-prioritylist">
              {priorityItems.map((item) => (
                <NavLink key={item.title} to={item.to} className={`admin-hq-priorityitem admin-hq-priorityitem--${item.tone}`}>
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.desc}</p>
                  </div>
                  <span className={`status-badge ${item.tone === "brand" ? "info" : item.tone}`}>{item.value}</span>
                </NavLink>
              ))}
            </div>
          </div>
        </aside>
      </section>

      <section className="admin-hq-metricsgrid">
        {metrics.map((item) => (
          <MetricCard key={item.label} {...item} />
        ))}
      </section>

      <section className="admin-hq-layout">
        <div className="stack-list">
          <article className="card admin-hq-panel">
            <div className="admin-hq-panel__head admin-hq-panel__head--between">
              <div>
                <span className="eyebrow">Điều phối chính</span>
                <h3>4 hàng đợi cần theo dõi liên tục</h3>
                <p>Giúp admin vào đúng việc thay vì đi qua nhiều màn hình rời rạc.</p>
              </div>
            </div>
            <div className="admin-hq-queues">
              {priorityItems.map((item) => (
                <QueueCard key={item.title} {...item} />
              ))}
            </div>
          </article>

          <article className="card admin-hq-panel">
            <div className="admin-hq-panel__head admin-hq-panel__head--between">
              <div>
                <span className="eyebrow">Đơn đặt lịch mới</span>
                <h3>Booking phát sinh gần đây</h3>
                <p>Rà soát nhanh cửa hàng, khách hàng, tài nguyên và trạng thái hiện tại.</p>
              </div>
              <NavLink to="/admin/bookings" className="admin-hq-textlink">Xem tất cả</NavLink>
            </div>

            {!latestBookings.length ? (
              <EmptyBlock text="Hiện chưa có booking mới cần rà soát." />
            ) : (
              <div className="admin-hq-bookings">
                {latestBookings.map((item) => (
                  <article key={item.id} className="admin-hq-booking">
                    <div className="admin-hq-booking__top">
                      <div>
                        <strong>{item.service_title || "Dịch vụ chưa đặt tên"}</strong>
                        <p>{item.business_name || "Chưa gán cửa hàng"}</p>
                      </div>
                      <span className={`status-badge ${toneForStatus(item.status)}`}>{formatStatusLabel(item.status)}</span>
                    </div>
                    <div className="admin-hq-booking__meta">
                      <span><b>Khách:</b> {item.customer_name || "Khách vãng lai"}</span>
                      <span><b>Lịch:</b> {formatDateTime(item.booking_date, item.start_time)}</span>
                      <span><b>Tài nguyên:</b> {item.resource_name || "Chưa gán"}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </article>

          <article className="card admin-hq-panel">
            <div className="admin-hq-panel__head admin-hq-panel__head--between">
              <div>
                <span className="eyebrow">Độ phủ khu vực</span>
                <h3>Khu vực đang có đối tác hoạt động</h3>
                <p>Kiểm tra nhanh thành phố hoặc khu vực đang dẫn đầu để điều chỉnh mở rộng.</p>
              </div>
              <NavLink to="/admin/businesses" className="admin-hq-textlink">Mở danh sách đối tác</NavLink>
            </div>

            {cityCoverage.length ? (
              <div className="admin-hq-bars">
                {cityCoverage.map((item) => (
                  <div key={item.city} className="admin-hq-bar">
                    <div className="admin-hq-bar__head">
                      <span>{item.city}</span>
                      <strong>{item.total} cửa hàng</strong>
                    </div>
                    <div className="admin-hq-bar__track">
                      <div className="admin-hq-bar__fill" style={{ width: `${getProgressWidth(item.total, cityMax)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyBlock text="Chưa có dữ liệu khu vực hoạt động." />
            )}
          </article>
        </div>

        <div className="stack-list">
          <article className="card admin-hq-panel">
            <div className="admin-hq-panel__head">
              <div>
                <span className="eyebrow">Tín hiệu vận hành</span>
                <h3>Nhìn nhanh sức khỏe hệ thống</h3>
              </div>
            </div>
            <div className="admin-hq-healthgrid">
              {highlights.map((item) => (
                <article key={item.label} className="admin-hq-healthcard">
                  <small>{item.label}</small>
                  <strong>{item.value}</strong>
                  <p>{item.note}</p>
                </article>
              ))}
            </div>
          </article>

          <article className="card admin-hq-panel">
            <div className="admin-hq-panel__head admin-hq-panel__head--between">
              <div>
                <span className="eyebrow">Hồ sơ hợp tác mới</span>
                <h3>Danh sách chờ thẩm định</h3>
              </div>
              <NavLink to="/admin/applications" className="admin-hq-textlink">Xem tất cả</NavLink>
            </div>

            {latestApplications.length ? (
              <div className="admin-hq-activities">
                {latestApplications.map((item) => (
                  <ActivityItem
                    key={item.id}
                    title={item.business_name || "Hồ sơ chưa có tên"}
                    subtitle={`${item.owner_name || "Chưa có người đại diện"} · ${item.category || "Đang bổ sung lĩnh vực"}`}
                    meta={formatDate(item.created_at)}
                    status={item.status}
                  />
                ))}
              </div>
            ) : (
              <EmptyBlock text="Hiện chưa có hồ sơ hợp tác mới cần xử lý." />
            )}
          </article>

          <article className="card admin-hq-panel">
            <div className="admin-hq-panel__head admin-hq-panel__head--between">
              <div>
                <span className="eyebrow">Lead mới</span>
                <h3>Liên hệ cần phản hồi</h3>
              </div>
              <NavLink to="/admin/leads" className="admin-hq-textlink">Mở hàng đợi</NavLink>
            </div>

            {latestLeads.length ? (
              <div className="admin-hq-activities">
                {latestLeads.map((item) => (
                  <ActivityItem
                    key={item.id}
                    title={item.full_name || "Khách chưa để tên"}
                    subtitle={item.subject || "Yêu cầu cần phản hồi"}
                    meta={item.phone || item.email || "Chưa có liên hệ"}
                    status={item.status}
                  />
                ))}
              </div>
            ) : (
              <EmptyBlock text="Hiện chưa có lead mới cần phản hồi." />
            )}
          </article>
        </div>
      </section>
    </div>
  );
}
