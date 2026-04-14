import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import StatCard from "../../components/StatCard";
import { formatDate, formatStatusLabel } from "../../utils/adminPresentation";
import WorkspaceModal from "../../components/WorkspaceModal";

function normalise(value, fallback = "Chưa cập nhật") {
  return String(value || "").trim() || fallback;
}

function getInitials(name) {
  const text = String(name || "").trim();
  if (!text) return "KH";
  return text
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function getCustomerStatusTone(status) {
  const value = String(status || "").toLowerCase();
  if (value === "active") return "success";
  if (value === "inactive") return "warning";
  if (value === "blocked") return "danger";
  return "neutral";
}

function getActivityTone(item) {
  const bookings = Number(item?.booking_count || 0);
  if (bookings >= 8) return { tone: "success", label: "Khách quay lại tốt" };
  if (bookings >= 3) return { tone: "warning", label: "Đang tăng tương tác" };
  return { tone: "neutral", label: "Mới bắt đầu sử dụng" };
}

function formatCurrency(value) {
  const number = Number(value || 0);
  if (!Number.isFinite(number) || number <= 0) return "0 đ";
  return `${number.toLocaleString("vi-VN")} đ`;
}

function getCustomerStory(item) {
  const service = normalise(item?.recent_booking_service, "dịch vụ gần đây");
  const business = normalise(item?.last_business_name, "đối tác gần nhất");
  return `${normalise(item?.name, "Khách hàng")} đang được theo dõi theo lịch sử booking, mức độ quay lại và cửa hàng tương tác gần nhất. Lần đặt gần đây liên quan tới ${service} tại ${business}.`;
}

export default function AdminCustomersPage() {
  const [items, setItems] = useState(null);
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recent");
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    async function load() {
      const response = await http.get("/admin/customers");
      setItems(response.data.items || []);
    }
    load();
  }, []);

  const rows = useMemo(() => {
    const source = items || [];
    return source
      .filter((item) => {
        const haystack = [
          item?.name,
          item?.email,
          item?.phone,
          item?.city,
          item?.last_business_name,
          item?.recent_booking_service,
        ]
          .join(" ")
          .toLowerCase();

        const matchesKeyword = !keyword || haystack.includes(keyword.toLowerCase());
        const matchesStatus = statusFilter === "all" || String(item?.status || "").toLowerCase() === statusFilter;
        return matchesKeyword && matchesStatus;
      })
      .sort((a, b) => {
        if (sortBy === "bookings") return Number(b?.booking_count || 0) - Number(a?.booking_count || 0);
        if (sortBy === "spent") return Number(b?.total_spent || 0) - Number(a?.total_spent || 0);
        if (sortBy === "name") return String(a?.name || "").localeCompare(String(b?.name || ""), "vi");
        return new Date(b?.last_booking_at || b?.created_at || 0) - new Date(a?.last_booking_at || a?.created_at || 0);
      });
  }, [items, keyword, statusFilter, sortBy]);

  useEffect(() => {
    if (!rows.length) {
      setSelectedId(null);
      return;
    }
    if (!rows.some((item) => item.id === selectedId)) {
      setSelectedId(rows[0].id);
    }
  }, [rows, selectedId]);

  const selected = useMemo(
    () => rows.find((item) => item.id === selectedId) || null,
    [rows, selectedId],
  );

  const stats = useMemo(() => {
    const source = items || [];
    const active = source.filter((item) => String(item?.status || "").toLowerCase() === "active").length;
    const recent = source.filter((item) => {
      const date = new Date(item?.last_booking_at || 0).getTime();
      if (!date) return false;
      return Date.now() - date <= 1000 * 60 * 60 * 24 * 30;
    }).length;
    const repeat = source.filter((item) => Number(item?.booking_count || 0) >= 3).length;
    const allBookings = source.reduce((sum, item) => sum + Number(item?.booking_count || 0), 0);
    const allSpent = source.reduce((sum, item) => sum + Number(item?.total_spent || 0), 0);

    return {
      total: source.length,
      active,
      recent,
      repeat,
      allBookings,
      allSpent,
    };
  }, [items]);

  const timeline = useMemo(() => {
    return (items || [])
      .filter((item) => item?.last_booking_at)
      .sort((a, b) => new Date(b.last_booking_at) - new Date(a.last_booking_at))
      .slice(0, 4);
  }, [items]);

  if (!items) return <LoadingState label="Đang tải dữ liệu khách hàng..." />;

  return (
    <div className="stack-list admin-page-stack admin-customer-orbit-page">
      <section className="dashboard-hero dashboard-hero-rich compact-dashboard-hero admin-hero-panel admin-customer-orbit-hero">
        <div className="admin-customer-orbit-copy">
          <span className="eyebrow">Theo dõi khách hàng</span>
          <h2>Biến danh sách người dùng thành một workspace chăm sóc khách hàng rõ nhịp, rõ lịch sử và rõ giá trị</h2>
          <p>
            Không chỉ liệt kê tên và email, khu vực này giúp quản trị viên nhìn được mức độ hoạt động, tần suất quay
            lại, lịch hẹn gần nhất và cửa hàng đang gắn với từng khách hàng trên nền tảng.
          </p>

          <div className="admin-customer-orbit-chip-row">
            <span className="admin-customer-orbit-chip">Lịch sử booking</span>
            <span className="admin-customer-orbit-chip">Khách quay lại</span>
            <span className="admin-customer-orbit-chip">Chi tiêu và mức gắn bó</span>
          </div>
        </div>

        <div className="admin-customer-orbit-timeline">
          <div className="admin-customer-orbit-timeline-head">
            <strong>Tệp hoạt động gần đây</strong>
            <span className="admin-customer-orbit-pill">{timeline.length} khách nổi bật</span>
          </div>

          <div className="admin-customer-orbit-timeline-list">
            {timeline.map((item) => (
              <div key={item.id} className="admin-customer-orbit-timeline-item">
                <div className="admin-customer-orbit-timeline-avatar">{getInitials(item.name)}</div>
                <div>
                  <h4>{normalise(item.name)}</h4>
                  <p>
                    {normalise(item?.recent_booking_service, "Booking gần đây")} · {formatDate(item?.last_booking_at)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <ul className="admin-customer-orbit-summary">
            <li>{stats.repeat} khách đã quay lại từ 3 booking trở lên.</li>
            <li>{stats.recent} khách có tương tác trong 30 ngày gần đây.</li>
            <li>Tổng số booking từ tệp hiện tại là {stats.allBookings}.</li>
          </ul>
        </div>
      </section>

      <div className="stats-grid admin-kpi-grid admin-customer-orbit-stat-grid">
        <StatCard label="Khách hàng" value={stats.total} hint="Toàn bộ tài khoản người dùng" />
        <StatCard label="Đang hoạt động" value={stats.active} tone="success" hint="Có trạng thái đang vận hành" />
        <StatCard label="Hoạt động 30 ngày" value={stats.recent} hint="Có booking hoặc tương tác gần đây" />
        <StatCard label="Khách quay lại" value={stats.repeat} tone="warning" hint="Từ 3 booking trở lên" />
        <StatCard label="Tổng booking" value={stats.allBookings} hint="Tất cả lịch hẹn đã ghi nhận" />
        <StatCard label="Tổng chi tiêu" value={formatCurrency(stats.allSpent)} hint="Doanh thu từ tệp khách hàng" />
      </div>

      <section className="card admin-customer-orbit-toolbar">
        <div className="admin-customer-orbit-toolbar-grid">
          <label>
            Tìm theo tên, email, số điện thoại hoặc cửa hàng hay dùng
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Ví dụ: Minh Phúc, salon, spa, 09..., gmail..."
            />
          </label>

          <label>
            Trạng thái tài khoản
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">Tất cả</option>
              <option value="active">Đang hoạt động</option>
              <option value="inactive">Không hoạt động</option>
              <option value="blocked">Đã khóa</option>
            </select>
          </label>

          <label>
            Sắp xếp
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="recent">Ưu tiên hoạt động gần</option>
              <option value="bookings">Nhiều booking nhất</option>
              <option value="spent">Chi tiêu cao nhất</option>
              <option value="name">Tên A-Z</option>
            </select>
          </label>
        </div>

        <div className="admin-customer-orbit-filter-row">
          <button
            type="button"
            className={`button ${statusFilter === "all" ? "primary" : "secondary"} button-small`}
            onClick={() => setStatusFilter("all")}
          >
            Tất cả
          </button>
          <button
            type="button"
            className={`button ${statusFilter === "active" ? "primary" : "secondary"} button-small`}
            onClick={() => setStatusFilter("active")}
          >
            Đang hoạt động
          </button>
          <button
            type="button"
            className={`button ${statusFilter === "inactive" ? "primary" : "secondary"} button-small`}
            onClick={() => setStatusFilter("inactive")}
          >
            Không hoạt động
          </button>
        </div>
      </section>

      <section className="card admin-customer-orbit-track-card">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Danh sách đang theo dõi</span>
            <h3>Tập khách hàng nổi bật để chăm sóc, giữ chân và nhận diện người dùng trung thành</h3>
          </div>
          <span className="status-badge neutral">{rows.length} hồ sơ</span>
        </div>

        {rows.length ? (
          <div className="admin-customer-orbit-track-grid">
            {rows.slice(0, 8).map((item) => {
              const activity = getActivityTone(item);
              return (
                <article
                  key={item.id}
                  className={`admin-customer-orbit-track-item ${item.id === selectedId ? "is-active" : ""}`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <div className="admin-customer-orbit-track-avatar">{getInitials(item.name)}</div>
                  <h4>{normalise(item.name)}</h4>
                  <p>{normalise(item.email)}</p>
                  <div className="admin-customer-orbit-track-meta">
                    <span className={`status-badge ${getCustomerStatusTone(item.status)}`}>
                      {formatStatusLabel(item.status)}
                    </span>
                    <span className={`status-badge ${activity.tone}`}>{activity.label}</span>
                  </div>
                  <strong>{Number(item?.booking_count || 0)} booking</strong>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">Không có khách hàng nào khớp bộ lọc hiện tại.</div>
        )}
      </section>

      {selected && (
        <section className="card admin-customer-orbit-detail">
          <div className="admin-customer-orbit-profile">
            <div className="admin-customer-orbit-profile-top">
              <div className="admin-customer-orbit-profile-avatar">{getInitials(selected.name)}</div>
              <div>
                <span className="eyebrow">Hồ sơ đang xem</span>
                <h3>{normalise(selected.name)}</h3>
                <p>{getCustomerStory(selected)}</p>
              </div>
            </div>

            <div className="admin-customer-orbit-detail-grid">
              <div className="admin-customer-orbit-detail-panel">
                <span className="eyebrow">Liên hệ</span>
                <ul>
                  <li><strong>Email:</strong> {normalise(selected.email)}</li>
                  <li><strong>Số điện thoại:</strong> {normalise(selected.phone)}</li>
                  <li><strong>Khu vực:</strong> {normalise(selected.city)}</li>
                  <li><strong>Ngày tạo:</strong> {formatDate(selected.created_at)}</li>
                </ul>
              </div>

              <div className="admin-customer-orbit-detail-panel">
                <span className="eyebrow">Hoạt động</span>
                <ul>
                  <li><strong>Booking:</strong> {Number(selected.booking_count || 0)}</li>
                  <li><strong>Lần gần nhất:</strong> {formatDate(selected.last_booking_at)}</li>
                  <li><strong>Cửa hàng gần đây:</strong> {normalise(selected.last_business_name)}</li>
                  <li><strong>Chi tiêu:</strong> {formatCurrency(selected.total_spent)}</li>
                </ul>
              </div>

              <div className="admin-customer-orbit-detail-panel">
                <span className="eyebrow">Điểm chăm sóc</span>
                <ul>
                  <li><strong>Trạng thái:</strong> {formatStatusLabel(selected.status)}</li>
                  <li><strong>Nhóm hiện tại:</strong> {getActivityTone(selected).label}</li>
                  <li><strong>Dịch vụ gần nhất:</strong> {normalise(selected.recent_booking_service)}</li>
                  <li><strong>Ghi chú:</strong> Theo dõi khách quay lại và cơ hội upsell phù hợp.</li>
                </ul>
              </div>
            </div>

            <div className="admin-customer-orbit-action-row">
              <button type="button" className="button primary" onClick={() => setDetailOpen(true)}>Xem popup chi tiết</button>
              <a className="button primary" href={`mailto:${selected.email || ""}`}>Gửi email</a>
              <a className="button secondary" href={`tel:${selected.phone || ""}`}>Gọi nhanh</a>
              <button type="button" className="button secondary">Xem lịch sử booking</button>
            </div>
          </div>

          <div className="admin-customer-orbit-booking-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Lịch sử gần đây</span>
                <h3>Điểm chạm mới nhất</h3>
              </div>
            </div>

            <div className="admin-customer-orbit-booking-highlight">
              <h4>{normalise(selected.recent_booking_service, "Chưa có lịch sử booking")}</h4>
              <p>
                {normalise(selected.last_business_name, "Chưa có cửa hàng gần đây")} · {formatDate(selected.last_booking_at)}
              </p>
              <span className={`status-badge ${getCustomerStatusTone(selected.status)}`}>
                {getActivityTone(selected).label}
              </span>
            </div>

            <ul className="admin-customer-orbit-booking-list">
              <li>Ưu tiên chăm sóc nếu khách có booking lặp lại trong tháng.</li>
              <li>Gợi ý nhắc lịch hoặc voucher nếu khách tạm ngưng sử dụng.</li>
              <li>Kết nối lại với cửa hàng đã phục vụ tốt nhất cho khách hàng này.</li>
            </ul>
          </div>
        </section>
      )}

      <WorkspaceModal
        open={Boolean(selected && detailOpen)}
        onClose={() => setDetailOpen(false)}
        size="lg"
        title={selected ? `Chi tiết khách hàng: ${normalise(selected.name)}` : "Chi tiết khách hàng"}
        subtitle="Mở hồ sơ khách hàng trong popup để theo dõi nhanh hơn"
      >
        {selected ? (
          <div className="workspace-modal-stack">
            <div className="workspace-modal-grid-two">
              <div className="admin-customer-orbit-detail-panel">
                <span className="eyebrow">Liên hệ</span>
                <ul>
                  <li><strong>Email:</strong> {normalise(selected.email)}</li>
                  <li><strong>Số điện thoại:</strong> {normalise(selected.phone)}</li>
                  <li><strong>Khu vực:</strong> {normalise(selected.city)}</li>
                  <li><strong>Ngày tạo:</strong> {formatDate(selected.created_at)}</li>
                </ul>
              </div>
              <div className="admin-customer-orbit-detail-panel">
                <span className="eyebrow">Hoạt động</span>
                <ul>
                  <li><strong>Booking:</strong> {Number(selected.booking_count || 0)}</li>
                  <li><strong>Lần gần nhất:</strong> {formatDate(selected.last_booking_at)}</li>
                  <li><strong>Cửa hàng gần đây:</strong> {normalise(selected.last_business_name)}</li>
                  <li><strong>Chi tiêu:</strong> {formatCurrency(selected.total_spent)}</li>
                </ul>
              </div>
            </div>
            <div className="admin-customer-orbit-detail-panel">
              <span className="eyebrow">Điểm chăm sóc</span>
              <ul>
                <li><strong>Trạng thái:</strong> {formatStatusLabel(selected.status)}</li>
                <li><strong>Nhóm hiện tại:</strong> {getActivityTone(selected).label}</li>
                <li><strong>Dịch vụ gần nhất:</strong> {normalise(selected.recent_booking_service)}</li>
              </ul>
            </div>
          </div>
        ) : null}
      </WorkspaceModal>

      <section className="card admin-customer-orbit-table-card">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Danh sách khách hàng đã đăng ký</span>
            <h3>Rà soát nhanh dữ liệu, lần tương tác gần nhất và mức hoạt động từng booking</h3>
          </div>
        </div>

        <div className="admin-customer-orbit-table-wrap">
          <table className="admin-customer-orbit-table">
            <thead>
              <tr>
                <th>Khách hàng</th>
                <th>Email</th>
                <th>Điện thoại</th>
                <th>Booking</th>
                <th>Lần gần nhất</th>
                <th>Cửa hàng hay dùng</th>
                <th>Trạng thái</th>
                <th>Ngày tạo</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <tr key={item.id} onClick={() => setSelectedId(item.id)} className={item.id === selectedId ? "is-selected" : ""}>
                  <td>
                    <div className="admin-customer-orbit-name-cell">
                      <strong>{normalise(item.name)}</strong>
                      <span>{normalise(item.city)}</span>
                    </div>
                  </td>
                  <td>{normalise(item.email)}</td>
                  <td>{normalise(item.phone)}</td>
                  <td>{Number(item.booking_count || 0)}</td>
                  <td>{formatDate(item.last_booking_at)}</td>
                  <td>{normalise(item.last_business_name)}</td>
                  <td>
                    <span className={`status-badge ${getCustomerStatusTone(item.status)}`}>
                      {formatStatusLabel(item.status)}
                    </span>
                  </td>
                  <td>{formatDate(item.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {!rows.length && <div className="empty-state">Không có khách hàng nào để hiển thị.</div>}
        </div>
      </section>
    </div>
  );
}
