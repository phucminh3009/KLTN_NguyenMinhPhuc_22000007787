import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import StatCard from "../../components/StatCard";
import { formatDate, formatStatusLabel } from "../../utils/adminPresentation";

function normalise(value, fallback = "Chưa cập nhật") {
  return String(value || "").trim() || fallback;
}

function formatSchedule(item) {
  const date = item?.starts_at || item?.booking_date || item?.date;
  const time = item?.booking_time || item?.time || item?.start_time;
  if (date && time) return `${formatDate(date)} · ${time}`;
  if (date) return formatDate(date);
  return "Chưa có lịch";
}

function getStatusTone(status) {
  const value = String(status || "").toLowerCase();
  if (["confirmed", "completed", "success"].includes(value)) return "success";
  if (["pending", "processing", "awaiting_payment"].includes(value)) return "warning";
  if (["cancelled", "failed", "no_show"].includes(value)) return "danger";
  return "neutral";
}

function getPaymentTone(status) {
  const value = String(status || "").toLowerCase();
  if (["paid", "completed", "success"].includes(value)) return "success";
  if (["unpaid", "pending", "awaiting"].includes(value)) return "warning";
  return "neutral";
}

function getQueueLabel(item) {
  const status = String(item?.status || "").toLowerCase();
  if (status === "pending") return "Chờ xử lý";
  if (status === "confirmed") return "Đã xác nhận";
  if (status === "completed") return "Hoàn tất";
  if (status === "cancelled") return "Đã hủy";
  return formatStatusLabel(item?.status || "Đang xử lý");
}

function getBookingStory(item) {
  return `${normalise(item?.service_name, "Booking")} được tạo cho ${normalise(item?.customer_name, "khách hàng")} tại ${normalise(item?.business_name, "đối tác")}, hiện cần theo dõi trạng thái xử lý, nhân sự phục vụ và phương thức thanh toán.`;
}

function formatCurrency(value) {
  const number = Number(value || 0);
  if (!Number.isFinite(number) || number <= 0) return "0 đ";
  return `${number.toLocaleString("vi-VN")} đ`;
}

export default function AdminBookingsPage() {
  const [items, setItems] = useState(null);
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [timeFilter, setTimeFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    async function load() {
      const response = await http.get("/admin/bookings");
      setItems(response.data.items || []);
    }
    load();
  }, []);

  const rows = useMemo(() => {
    const source = items || [];
    return source
      .filter((item) => {
        const haystack = [
          item?.service_name,
          item?.customer_name,
          item?.business_name,
          item?.staff_name,
          item?.resource_name,
          item?.reference_code,
          item?.payment_status,
        ]
          .join(" ")
          .toLowerCase();

        const matchesKeyword = !keyword || haystack.includes(keyword.toLowerCase());
        const matchesStatus = statusFilter === "all" || String(item?.status || "").toLowerCase() === statusFilter;

        let matchesTime = true;
        const dateValue = new Date(item?.starts_at || item?.booking_date || item?.date || 0).getTime();
        const now = new Date();
        if (timeFilter !== "all" && dateValue) {
          const itemDate = new Date(dateValue);
          const sameDay =
            itemDate.getFullYear() === now.getFullYear() &&
            itemDate.getMonth() === now.getMonth() &&
            itemDate.getDate() === now.getDate();
          const sameMonth =
            itemDate.getFullYear() === now.getFullYear() &&
            itemDate.getMonth() === now.getMonth();

          if (timeFilter === "today") matchesTime = sameDay;
          if (timeFilter === "month") matchesTime = sameMonth;
          if (timeFilter === "future") matchesTime = dateValue >= now.getTime();
        }

        return matchesKeyword && matchesStatus && matchesTime;
      })
      .sort((a, b) => {
        const aDate = new Date(a?.starts_at || a?.booking_date || a?.date || 0).getTime();
        const bDate = new Date(b?.starts_at || b?.booking_date || b?.date || 0).getTime();
        return bDate - aDate;
      });
  }, [items, keyword, statusFilter, timeFilter]);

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
    const pending = source.filter((item) => String(item?.status || "").toLowerCase() === "pending").length;
    const confirmed = source.filter((item) => String(item?.status || "").toLowerCase() === "confirmed").length;
    const completed = source.filter((item) => String(item?.status || "").toLowerCase() === "completed").length;
    const unpaid = source.filter((item) => ["unpaid", "pending", "awaiting"].includes(String(item?.payment_status || "").toLowerCase())).length;
    const today = new Date();
    const todayCount = source.filter((item) => {
      const value = new Date(item?.starts_at || item?.booking_date || item?.date || 0);
      return (
        value.getFullYear() === today.getFullYear() &&
        value.getMonth() === today.getMonth() &&
        value.getDate() === today.getDate()
      );
    }).length;

    return {
      total: source.length,
      pending,
      confirmed,
      completed,
      unpaid,
      todayCount,
    };
  }, [items]);

  const queue = useMemo(() => rows.slice(0, 6), [rows]);

  if (!items) return <LoadingState label="Đang tải dữ liệu booking..." />;

  return (
    <div className="stack-list admin-page-stack admin-bookings-studio-page">
      <section className="dashboard-hero dashboard-hero-rich compact-dashboard-hero admin-hero-panel admin-bookings-studio-hero">
        <div className="admin-bookings-studio-copy">
          <span className="eyebrow">Điều phối booking toàn hệ thống</span>
          <h2>Theo dõi booking theo đúng kiểu workspace vận hành: rõ trạng thái, rõ lịch hẹn và rõ điểm cần xử lý</h2>
          <p>
            Thiết kế mới gom booking vào một màn hình gọn hơn, ưu tiên các tín hiệu quan trọng như ca chờ xác nhận,
            thanh toán chưa hoàn tất, nhân sự phục vụ và lịch gần nhất để admin xử lý nhanh mà không bị rối.
          </p>

          <div className="admin-bookings-studio-chip-row">
            <span className="admin-bookings-studio-chip">Lịch gần nhất</span>
            <span className="admin-bookings-studio-chip">Thanh toán</span>
            <span className="admin-bookings-studio-chip">Nhân sự / tài nguyên</span>
          </div>
        </div>

        <div className="admin-bookings-studio-focus">
          <div className="admin-bookings-studio-focus-head">
            <strong>Khung việc cần theo dõi</strong>
            <span className="admin-bookings-studio-pill">{stats.pending} ca chờ xử lý</span>
          </div>

          <ul className="admin-bookings-studio-focus-list">
            <li>Ưu tiên xác nhận các booking đang ở trạng thái pending.</li>
            <li>Rà soát những ca chưa gán nhân sự hoặc tài nguyên phục vụ.</li>
            <li>Theo dõi các booking chưa thanh toán để tránh nghẽn vận hành.</li>
          </ul>
        </div>
      </section>

      <div className="stats-grid admin-kpi-grid admin-bookings-studio-stat-grid">
        <StatCard label="Tổng booking" value={stats.total} hint="Toàn bộ booking trong hệ thống" />
        <StatCard label="Chờ xử lý" value={stats.pending} tone="warning" hint="Cần admin xác nhận hoặc điều phối" />
        <StatCard label="Đã xác nhận" value={stats.confirmed} tone="success" hint="Sẵn sàng đưa vào vận hành" />
        <StatCard label="Hoàn tất" value={stats.completed} hint="Đã xong và lưu vào lịch sử" />
        <StatCard label="Thanh toán chưa xong" value={stats.unpaid} tone="danger" hint="Cần theo dõi thu phí" />
        <StatCard label="Ca diễn ra hôm nay" value={stats.todayCount} tone="warning" hint="Đang tới hạn xử lý hoặc phục vụ" />
      </div>

      <section className="card admin-bookings-studio-toolbar">
        <div className="admin-bookings-studio-toolbar-grid">
          <label>
            Tìm theo dịch vụ, khách hàng, cửa hàng hoặc mã tham chiếu
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Ví dụ: spa, salon, booking cưới, mã LHS..."
            />
          </label>

          <label>
            Trạng thái
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">Tất cả</option>
              <option value="pending">Chờ xử lý</option>
              <option value="confirmed">Đã xác nhận</option>
              <option value="completed">Hoàn tất</option>
              <option value="cancelled">Đã hủy</option>
            </select>
          </label>

          <label>
            Khung thời gian
            <select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value)}>
              <option value="all">Toàn bộ thời gian</option>
              <option value="today">Hôm nay</option>
              <option value="month">Trong tháng</option>
              <option value="future">Sắp tới</option>
            </select>
          </label>
        </div>

        <div className="admin-bookings-studio-filter-row">
          <button type="button" className={`button ${statusFilter === "all" ? "primary" : "secondary"} button-small`} onClick={() => setStatusFilter("all")}>Tất cả</button>
          <button type="button" className={`button ${statusFilter === "pending" ? "primary" : "secondary"} button-small`} onClick={() => setStatusFilter("pending")}>Chờ xử lý</button>
          <button type="button" className={`button ${statusFilter === "confirmed" ? "primary" : "secondary"} button-small`} onClick={() => setStatusFilter("confirmed")}>Đã xác nhận</button>
          <button type="button" className={`button ${statusFilter === "completed" ? "primary" : "secondary"} button-small`} onClick={() => setStatusFilter("completed")}>Hoàn tất</button>
        </div>
      </section>

      <section className="card admin-bookings-studio-queue-card">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Hàng đợi booking</span>
            <h3>Booking cần admin nhìn nhanh trước khi đi vào điều phối chi tiết</h3>
          </div>
          <span className="status-badge neutral">{queue.length} mục</span>
        </div>

        {queue.length ? (
          <div className="admin-bookings-studio-queue-grid">
            {queue.map((item) => (
              <article
                key={item.id}
                className={`admin-bookings-studio-queue-item ${item.id === selectedId ? "is-active" : ""}`}
                onClick={() => setSelectedId(item.id)}
              >
                <div className="admin-bookings-studio-queue-head">
                  <span className={`status-badge ${getStatusTone(item.status)}`}>{getQueueLabel(item)}</span>
                  <span className={`status-badge ${getPaymentTone(item.payment_status)}`}>
                    {formatStatusLabel(item.payment_status || "Chưa thanh toán")}
                  </span>
                </div>
                <h4>{normalise(item.service_name)}</h4>
                <p>{normalise(item.customer_name)} · {normalise(item.business_name)}</p>
                <strong>{formatSchedule(item)}</strong>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">Không có booking nào khớp bộ lọc hiện tại.</div>
        )}
      </section>

      {selected && (
        <section className="card admin-bookings-studio-detail">
          <div className="admin-bookings-studio-detail-main">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Booking đang xem</span>
                <h3>{normalise(selected.service_name)}</h3>
              </div>
              <span className={`status-badge ${getStatusTone(selected.status)}`}>
                {getQueueLabel(selected)}
              </span>
            </div>

            <p className="admin-bookings-studio-story">{getBookingStory(selected)}</p>

            <div className="admin-bookings-studio-detail-grid">
              <div className="admin-bookings-studio-detail-panel">
                <span className="eyebrow">Khách hàng & lịch hẹn</span>
                <ul>
                  <li><strong>Khách hàng:</strong> {normalise(selected.customer_name)}</li>
                  <li><strong>Lịch hẹn:</strong> {formatSchedule(selected)}</li>
                  <li><strong>Mã tham chiếu:</strong> {normalise(selected.reference_code || selected.code || "-")}</li>
                  <li><strong>Giá trị:</strong> {formatCurrency(selected.total_amount || selected.amount)}</li>
                </ul>
              </div>

              <div className="admin-bookings-studio-detail-panel">
                <span className="eyebrow">Điều phối</span>
                <ul>
                  <li><strong>Cửa hàng:</strong> {normalise(selected.business_name)}</li>
                  <li><strong>Nhân sự:</strong> {normalise(selected.staff_name, "Chưa gán")}</li>
                  <li><strong>Tài nguyên:</strong> {normalise(selected.resource_name, "Chưa gán")}</li>
                  <li><strong>Trạng thái:</strong> {formatStatusLabel(selected.status)}</li>
                </ul>
              </div>

              <div className="admin-bookings-studio-detail-panel">
                <span className="eyebrow">Thanh toán</span>
                <ul>
                  <li><strong>Phương thức:</strong> {normalise(selected.payment_method, "Chưa cập nhật")}</li>
                  <li><strong>TT thanh toán:</strong> {formatStatusLabel(selected.payment_status || "Chưa thanh toán")}</li>
                  <li><strong>Đặt cọc:</strong> {formatCurrency(selected.deposit_amount)}</li>
                  <li><strong>Ghi chú:</strong> Kiểm tra thu phí và xác nhận trước giờ phục vụ.</li>
                </ul>
              </div>
            </div>

            <div className="admin-bookings-studio-action-row">
              <button type="button" className="button primary">Xác nhận</button>
              <button type="button" className="button secondary">Gán nhân sự</button>
              <button type="button" className="button secondary">Đánh dấu hoàn tất</button>
              <button type="button" className="button secondary">Hủy booking</button>
            </div>
          </div>

          <div className="admin-bookings-studio-side">
            <div className="admin-bookings-studio-side-card">
              <span className="eyebrow">Checklist vận hành</span>
              <ul>
                <li>Đã xác minh thời gian và cửa hàng phục vụ.</li>
                <li>Đã gán hoặc kiểm tra nhân sự / tài nguyên.</li>
                <li>Đã rà soát tình trạng thanh toán trước ca.</li>
              </ul>
            </div>

            <div className="admin-bookings-studio-side-card">
              <span className="eyebrow">Gợi ý xử lý</span>
              <p>Nếu booking sắp diễn ra trong ngày và chưa xác nhận, ưu tiên xử lý ngay để tránh đứt luồng điều phối.</p>
            </div>
          </div>
        </section>
      )}

      <section className="card admin-bookings-studio-table-card">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Bảng booking toàn hệ thống</span>
            <h3>Rà soát nhanh theo lịch hẹn, cửa hàng, khách hàng và trạng thái vận hành</h3>
          </div>
        </div>

        <div className="admin-bookings-studio-table-wrap">
          <table className="admin-bookings-studio-table">
            <thead>
              <tr>
                <th>Dịch vụ</th>
                <th>Khách hàng</th>
                <th>Cửa hàng</th>
                <th>Khung giờ</th>
                <th>Nhân sự</th>
                <th>Thanh toán</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <tr key={item.id} onClick={() => setSelectedId(item.id)} className={item.id === selectedId ? "is-selected" : ""}>
                  <td>
                    <div className="admin-bookings-studio-name-cell">
                      <strong>{normalise(item.service_name)}</strong>
                      <span>{normalise(item.reference_code || item.code || "-")}</span>
                    </div>
                  </td>
                  <td>{normalise(item.customer_name)}</td>
                  <td>{normalise(item.business_name)}</td>
                  <td>{formatSchedule(item)}</td>
                  <td>{normalise(item.staff_name, "Chưa gán")}</td>
                  <td>{formatStatusLabel(item.payment_status || "Chưa thanh toán")}</td>
                  <td>
                    <span className={`status-badge ${getStatusTone(item.status)}`}>
                      {getQueueLabel(item)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {!rows.length && <div className="empty-state">Không có booking nào để hiển thị.</div>}
        </div>
      </section>
    </div>
  );
}
