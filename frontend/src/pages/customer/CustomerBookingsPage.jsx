import { useEffect, useMemo, useState } from "react";
import { NavLink, useSearchParams } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import WorkspaceModal from "../../components/WorkspaceModal";
import ConfirmModal from "../../components/ConfirmModal";
import "./CustomerBookingsPage.css";

const emptyRescheduleForm = { booking_date: "", start_time: "09:00", staff_id: "", resource_id: "" };
const emptyReviewForm = { rating: 5, content: "" };

const STATUS_META = {
  pending: { label: "Chờ xử lý", tone: "warning" },
  confirmed: { label: "Đã xác nhận", tone: "success" },
  in_progress: { label: "Đang phục vụ", tone: "info" },
  completed: { label: "Hoàn tất", tone: "success" },
  cancelled: { label: "Đã hủy", tone: "danger" },
};

function formatMoney(value) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount <= 0) return "0đ";
  return `${amount.toLocaleString("vi-VN")}đ`;
}

function formatDateVN(value) {
  if (!value) return "Đang cập nhật";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatDateLong(value) {
  if (!value) return "Đang cập nhật";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatTime(value) {
  return value ? value.slice(0, 5) : "--:--";
}

function formatDateTimeLabel(item) {
  return `${formatDateVN(item.booking_date)} • ${formatTime(item.start_time)}`;
}

function paymentMethodLabel(value) {
  if (value === "vnpay") return "VNPAY";
  if (value === "bank_transfer") return "Chuyển khoản";
  return "Tiền mặt";
}

function paymentStatusLabel(value) {
  if (value === "paid") return "Đã thanh toán";
  if (value === "partial") return "Đã cọc";
  if (value === "refunded") return "Hoàn tiền";
  return "Chưa thanh toán";
}

function toneForPayment(value) {
  if (value === "paid") return "success";
  if (value === "partial") return "warning";
  if (value === "refunded") return "default";
  return "danger";
}

function getStatusMeta(status) {
  const key = String(status || "").toLowerCase();
  return STATUS_META[key] || { label: status || "Đang cập nhật", tone: "default" };
}

function canManageBooking(row) {
  return !["cancelled", "completed"].includes(String(row?.status || "").toLowerCase());
}

function toBookingDateTime(item) {
  if (!item?.booking_date) return new Date(0);
  return new Date(`${item.booking_date}T${item.start_time || "00:00"}:00`);
}

function toCreatedTime(item) {
  const value = item?.created_at || item?.updated_at;
  if (!value) return 0;
  const date = new Date(value).getTime();
  return Number.isNaN(date) ? 0 : date;
}

function newestSortScore(item) {
  const created = toCreatedTime(item);
  if (created > 0) return created;
  return toBookingDateTime(item).getTime();
}

function sortNewestFirst(items) {
  return [...items].sort((a, b) => newestSortScore(b) - newestSortScore(a));
}

function getUpcomingItems(items) {
  const now = new Date();
  return [...items]
    .filter((item) => ["pending", "confirmed", "in_progress"].includes(String(item.status || "").toLowerCase()))
    .sort((a, b) => toBookingDateTime(a) - toBookingDateTime(b))
    .filter((item) => toBookingDateTime(item) >= now);
}

export default function CustomerBookingsPage() {
  const [items, setItems] = useState(null);
  const [message, setMessage] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState(emptyRescheduleForm);
  const [reviewForm, setReviewForm] = useState(emptyReviewForm);
  const [searchParams, setSearchParams] = useSearchParams();

  async function load() {
    const response = await http.get("/customer/bookings");
    setItems(sortNewestFirst(response.data.items || []));
  }

  useEffect(() => {
    load().catch(() => setItems([]));
  }, []);

  useEffect(() => {
    const paymentStatus = searchParams.get("payment");
    const paymentMessage = searchParams.get("message");
    const bookingId = searchParams.get("booking_id") || searchParams.get("booking");
    if (!paymentStatus) return;

    if (paymentStatus === "success") {
      setMessage(paymentMessage || `Thanh toán cho booking #${bookingId || ""} thành công.`);
    } else if (paymentStatus === "failed") {
      setMessage(paymentMessage || `Thanh toán cho booking #${bookingId || ""} chưa thành công.`);
    } else {
      setMessage(paymentMessage || "Kết quả thanh toán không hợp lệ.");
    }

    const next = new URLSearchParams(searchParams);
    next.delete("payment");
    next.delete("message");
    next.delete("booking_id");
    next.delete("booking");
    setSearchParams(next, { replace: true });
    load().catch(() => {});
  }, [searchParams, setSearchParams]);

  async function cancelBooking(id) {
    try {
      const response = await http.put(`/customer/bookings/${id}/cancel`);
      setMessage(response.data.message || "Đã hủy lịch hẹn.");
      await load();
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể hủy lịch hẹn.");
    }
  }

  async function submitReschedule(event) {
    event.preventDefault();
    if (!rescheduleTarget) return;
    try {
      const response = await http.put(`/customer/bookings/${rescheduleTarget.id}/reschedule`, {
        ...rescheduleForm,
        staff_id: rescheduleForm.staff_id || null,
        resource_id: rescheduleForm.resource_id || null,
      });
      setMessage(response.data.message || "Đã gửi yêu cầu đổi lịch.");
      setRescheduleTarget(null);
      setRescheduleForm(emptyRescheduleForm);
      await load();
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể đổi lịch.");
    }
  }

  async function submitReview(event) {
    event.preventDefault();
    if (!reviewTarget) return;
    try {
      const response = await http.post("/customer/reviews", {
        booking_id: reviewTarget.id,
        rating: Number(reviewForm.rating),
        content: reviewForm.content,
      });
      setMessage(response.data.message || "Đã gửi đánh giá.");
      setReviewTarget(null);
      setReviewForm(emptyReviewForm);
      await load();
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể gửi đánh giá.");
    }
  }

  async function confirmManualDeposit(id) {
    try {
      const response = await http.post(`/customer/bookings/${id}/pay-deposit`);
      setMessage(response.data.message || "Đã ghi nhận đặt cọc.");
      await load();
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể ghi nhận đặt cọc.");
    }
  }

  async function payWithVnpay(id) {
    try {
      const response = await http.post(`/customer/bookings/${id}/pay-vnpay`);
      if (response.data?.payment_url) {
        window.location.href = response.data.payment_url;
        return;
      }
      setMessage(response.data?.message || "Không thể tạo liên kết thanh toán VNPAY.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể tạo liên kết thanh toán VNPAY.");
    }
  }

  const rows = useMemo(() => {
    const source = items || [];
    const byStatus = filterStatus === "all" ? source : source.filter((item) => item.status === filterStatus);
    const q = keyword.trim().toLowerCase();
    const filtered = !q
      ? byStatus
      : byStatus.filter((item) => {
          const haystack = [
            item.service_title,
            item.business_name,
            item.staff_name,
            item.resource_name,
            item.booking_date,
            item.start_time,
            item.payment_reference,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return haystack.includes(q);
        });
    return sortNewestFirst(filtered);
  }, [items, filterStatus, keyword]);

  const metrics = useMemo(() => {
    const all = items || [];
    const upcoming = getUpcomingItems(all);
    const completed = all.filter((item) => item.status === "completed");
    const waitingDeposit = all.filter((item) => Number(item.deposit_required || 0) === 1 && item.payment_status !== "paid");
    const totalValue = all.reduce((sum, item) => sum + Number(item.deposit_amount || 0), 0);

    return {
      total: all.length,
      upcoming: upcoming.length,
      completed: completed.length,
      waitingDeposit: waitingDeposit.length,
      nextBooking: upcoming[0] || null,
      latestCompleted: [...completed].sort((a, b) => toBookingDateTime(b) - toBookingDateTime(a))[0] || null,
      totalDepositValue: totalValue,
    };
  }, [items]);

  useEffect(() => {
    if (!rows.length) {
      setSelectedId(null);
      return;
    }
    if (!rows.some((item) => item.id === selectedId)) {
      setSelectedId(rows[0].id);
    }
  }, [rows, selectedId]);

  const selectedBooking = useMemo(() => rows.find((item) => item.id === selectedId) || rows[0] || null, [rows, selectedId]);

  const highlightedStatuses = [
    { value: "all", label: "Tất cả" },
    { value: "pending", label: "Chờ xử lý" },
    { value: "confirmed", label: "Đã xác nhận" },
    { value: "in_progress", label: "Đang phục vụ" },
    { value: "completed", label: "Hoàn tất" },
    { value: "cancelled", label: "Đã hủy" },
  ];

  if (!items) return <LoadingState />;

  const selectedStatus = selectedBooking ? getStatusMeta(selectedBooking.status) : null;
  const selectedDepositPending =
    selectedBooking && Number(selectedBooking.deposit_required || 0) === 1 && selectedBooking.payment_status !== "paid";

  return (
    <div className="customer-bookings-clean stack-list customer-bookings-polished">
      {message ? (
        <div
          className={`customer-bookings-clean__alert ${
            message.toLowerCase().includes("không thể") ||
            message.toLowerCase().includes("chưa") ||
            message.toLowerCase().includes("không hợp lệ")
              ? "danger"
              : "success"
          }`}
        >
          {message}
        </div>
      ) : null}

      <section className="card customer-bookings-clean__hero customer-bookings-polished__hero">
        <div className="customer-bookings-clean__hero-copy">
          <span className="eyebrow">Customer • Lịch của tôi</span>
          <h2>Theo dõi lịch hẹn theo cách gọn hơn, mới hơn và ưu tiên đúng lịch cần xem trước.</h2>
          <p>
            Danh sách bên trái đã được ưu tiên lịch mới lên trên cùng để bạn mở nhanh booking vừa tạo hoặc vừa cập
            nhật. Khung bên phải giữ chi tiết của lịch đang chọn để thao tác đỡ rối hơn.
          </p>

          <div className="customer-bookings-clean__hero-actions">
            <NavLink to="/services" className="button primary">Đặt thêm dịch vụ</NavLink>
            <NavLink to="/customer/notifications" className="button secondary">Xem thông báo</NavLink>
          </div>
        </div>

        <aside className="customer-bookings-clean__spotlight customer-bookings-polished__spotlight">
          <div className="customer-bookings-clean__spotlight-head">
            <div>
              <span className="eyebrow">Lịch gần nhất cần ưu tiên</span>
              <h3>{metrics.nextBooking ? metrics.nextBooking.service_title : "Chưa có lịch sắp tới"}</h3>
            </div>
            {metrics.nextBooking ? (
              <span className={`customer-bookings-clean__pill ${getStatusMeta(metrics.nextBooking.status).tone}`}>
                {getStatusMeta(metrics.nextBooking.status).label}
              </span>
            ) : null}
          </div>

          {metrics.nextBooking ? (
            <div className="customer-bookings-clean__spotlight-grid">
              <div>
                <small>Cửa hàng</small>
                <strong>{metrics.nextBooking.business_name || "Đang cập nhật"}</strong>
              </div>
              <div>
                <small>Thời gian</small>
                <strong>{formatDateTimeLabel(metrics.nextBooking)}</strong>
              </div>
              <div>
                <small>Nhân sự</small>
                <strong>{metrics.nextBooking.staff_name || "Sẽ xác nhận sau"}</strong>
              </div>
              <div>
                <small>Đặt cọc</small>
                <strong>{formatMoney(metrics.nextBooking.deposit_amount)}</strong>
              </div>
            </div>
          ) : (
            <p className="customer-bookings-clean__empty-note">Khi có lịch mới, phần này sẽ hiện thẻ cần ưu tiên theo dõi.</p>
          )}
        </aside>
      </section>

      <section className="customer-bookings-clean__stats-grid">
        <article className="card customer-bookings-clean__stat-card">
          <span>Tổng lịch hẹn</span>
          <strong>{metrics.total}</strong>
          <small>Tất cả booking trên tài khoản</small>
        </article>
        <article className="card customer-bookings-clean__stat-card warning">
          <span>Sắp diễn ra</span>
          <strong>{metrics.upcoming}</strong>
          <small>Các lịch đang hoạt động</small>
        </article>
        <article className="card customer-bookings-clean__stat-card success">
          <span>Hoàn tất</span>
          <strong>{metrics.completed}</strong>
          <small>Booking đã trải nghiệm xong</small>
        </article>
        <article className="card customer-bookings-clean__stat-card info">
          <span>Chờ đặt cọc</span>
          <strong>{metrics.waitingDeposit}</strong>
          <small>{formatMoney(metrics.totalDepositValue)} tổng giá trị cọc</small>
        </article>
      </section>

      <section className="card customer-bookings-clean__filters customer-bookings-polished__filters">
        <div className="customer-bookings-clean__filters-head">
          <div>
            <span className="eyebrow">Lọc và tra cứu</span>
            <h3>Danh sách lịch mới nhất luôn nằm trên đầu để bạn mở nhanh hơn.</h3>
          </div>
          <span className="customer-bookings-clean__record-badge">{rows.length} bản ghi</span>
        </div>

        <div className="customer-bookings-clean__filters-grid">
          <label>
            Tìm booking nhanh
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Dịch vụ, cửa hàng, nhân sự, mã thanh toán..."
            />
          </label>
          <label>
            Trạng thái
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              {highlightedStatuses.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="customer-bookings-clean__chip-row">
          {highlightedStatuses.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`customer-bookings-clean__chip ${filterStatus === option.value ? "active" : ""}`}
              onClick={() => setFilterStatus(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      {rows.length ? (
        <section className="customer-bookings-clean__workspace customer-bookings-polished__workspace">
          <div className="customer-bookings-clean__list-panel card customer-bookings-polished__list-panel">
            <div className="customer-bookings-clean__panel-head">
              <div>
                <span className="eyebrow">Danh sách lịch hẹn</span>
                <h3>Lịch của tôi</h3>
              </div>
              <span className="customer-bookings-clean__inline-note customer-bookings-polished__newest-note">
                Mới nhất ở trên cùng
              </span>
            </div>

            <div className="customer-bookings-clean__list customer-bookings-polished__list-scroll">
              {rows.map((row) => {
                const statusMeta = getStatusMeta(row.status);
                return (
                  <button
                    key={row.id}
                    type="button"
                    className={`customer-bookings-clean__row ${selectedBooking?.id === row.id ? "active" : ""}`}
                    onClick={() => setSelectedId(row.id)}
                  >
                    <div className="customer-bookings-clean__row-top">
                      <div>
                        <h4>{row.service_title || "Dịch vụ đang cập nhật"}</h4>
                        <p>{row.business_name || "Cửa hàng đang cập nhật"}</p>
                      </div>
                      <span className={`customer-bookings-clean__pill ${statusMeta.tone}`}>{statusMeta.label}</span>
                    </div>
                    <div className="customer-bookings-clean__row-meta">
                      <span>{formatDateTimeLabel(row)}</span>
                      <span>{row.staff_name || "Sẽ xác nhận sau"}</span>
                    </div>
                    <div className="customer-bookings-clean__row-footer">
                      <span className={`customer-bookings-clean__pill subtle ${toneForPayment(row.payment_status)}`}>
                        {paymentStatusLabel(row.payment_status)}
                      </span>
                      <strong>{formatMoney(row.final_amount || row.total_amount || row.deposit_amount)}</strong>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <aside className="customer-bookings-clean__detail card customer-bookings-polished__detail-panel">
            {selectedBooking ? (
              <>
                <div className="customer-bookings-clean__panel-head detail">
                  <div>
                    <span className="eyebrow">Chi tiết lịch đang chọn</span>
                    <h3>{selectedBooking.service_title || "Dịch vụ đang cập nhật"}</h3>
                    <p>{selectedBooking.business_name || "Cửa hàng đang cập nhật"}</p>
                  </div>
                  <div className="customer-bookings-clean__detail-badges">
                    <span className={`customer-bookings-clean__pill ${selectedStatus?.tone || "default"}`}>{selectedStatus?.label}</span>
                    <span className={`customer-bookings-clean__pill subtle ${toneForPayment(selectedBooking.payment_status)}`}>
                      {paymentStatusLabel(selectedBooking.payment_status)}
                    </span>
                  </div>
                </div>

                <div className="customer-bookings-clean__detail-grid">
                  <div>
                    <small>Ngày phục vụ</small>
                    <strong>{formatDateLong(selectedBooking.booking_date)}</strong>
                  </div>
                  <div>
                    <small>Giờ bắt đầu</small>
                    <strong>{formatTime(selectedBooking.start_time)}</strong>
                  </div>
                  <div>
                    <small>Nhân sự</small>
                    <strong>{selectedBooking.staff_name || "Sẽ xác nhận sau"}</strong>
                  </div>
                  <div>
                    <small>Tài nguyên</small>
                    <strong>{selectedBooking.resource_name || "Bố trí theo cửa hàng"}</strong>
                  </div>
                  <div>
                    <small>Phương thức thanh toán</small>
                    <strong>{paymentMethodLabel(selectedBooking.payment_method)}</strong>
                  </div>
                  <div>
                    <small>Mã tham chiếu</small>
                    <strong>{selectedBooking.payment_reference || "-"}</strong>
                  </div>
                </div>

                <div className="customer-bookings-clean__money-block">
                  <div>
                    <small>Đặt cọc</small>
                    <strong>{formatMoney(selectedBooking.deposit_amount)}</strong>
                  </div>
                  <div>
                    <small>Tổng tạm tính</small>
                    <strong>{formatMoney(selectedBooking.final_amount || selectedBooking.total_amount || selectedBooking.estimated_amount)}</strong>
                  </div>
                </div>

                <div className="customer-bookings-clean__helper-box">
                  {selectedDepositPending ? (
                    <p>Cần xử lý đặt cọc trước để giữ lịch chắc chắn hơn và hoàn tất bước thanh toán.</p>
                  ) : selectedBooking.status === "completed" ? (
                    <p>Booking đã hoàn tất. Đây là thời điểm phù hợp để để lại đánh giá cho trải nghiệm này.</p>
                  ) : (
                    <p>Booking đang hoạt động. Bạn có thể tiếp tục theo dõi hoặc điều chỉnh nếu cần.</p>
                  )}
                </div>

                <div className="customer-bookings-clean__detail-actions">
                  {canManageBooking(selectedBooking) ? (
                    <button type="button" className="button secondary" onClick={() => setCancelTarget(selectedBooking)}>
                      Hủy lịch
                    </button>
                  ) : null}

                  {canManageBooking(selectedBooking) ? (
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => {
                        setRescheduleTarget(selectedBooking);
                        setReviewTarget(null);
                        setRescheduleForm({
                          booking_date: selectedBooking.booking_date,
                          start_time: selectedBooking.start_time,
                          staff_id: selectedBooking.staff_id ? String(selectedBooking.staff_id) : "",
                          resource_id: selectedBooking.resource_id ? String(selectedBooking.resource_id) : "",
                        });
                      }}
                    >
                      Đổi lịch
                    </button>
                  ) : null}

                  {selectedDepositPending && selectedBooking.payment_method === "vnpay" ? (
                    <button type="button" className="button primary" onClick={() => payWithVnpay(selectedBooking.id)}>
                      Thanh toán VNPAY
                    </button>
                  ) : null}

                  {selectedDepositPending && selectedBooking.payment_method !== "vnpay" ? (
                    <button type="button" className="button primary" onClick={() => confirmManualDeposit(selectedBooking.id)}>
                      Xác nhận chuyển khoản
                    </button>
                  ) : null}

                  {selectedBooking.status === "completed" ? (
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => {
                        setReviewTarget(selectedBooking);
                        setRescheduleTarget(null);
                      }}
                    >
                      Đánh giá
                    </button>
                  ) : null}
                </div>
              </>
            ) : null}
          </aside>
        </section>
      ) : (
        <section className="card customer-bookings-clean__empty-state">
          <h3>Chưa có booking phù hợp với bộ lọc hiện tại.</h3>
          <p>Thử đổi trạng thái lọc hoặc đặt thêm dịch vụ để khu khách hàng hiển thị lịch mới.</p>
          <NavLink to="/services" className="button primary">Khám phá dịch vụ</NavLink>
        </section>
      )}

      <section className="card customer-bookings-clean__tips">
        <div>
          <span className="eyebrow">Gợi ý sử dụng</span>
          <h3>Giữ phần lịch của tôi gọn bằng cách ưu tiên xem lịch mới, lịch sắp tới, đặt cọc và đánh giá sau sử dụng.</h3>
        </div>
        <div className="customer-bookings-clean__tips-actions">
          <NavLink to="/customer/notifications" className="button secondary">Xem thông báo</NavLink>
          <NavLink to="/customer/profile" className="button secondary">Cập nhật hồ sơ</NavLink>
        </div>
      </section>

      <WorkspaceModal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        size="sm"
        title={rescheduleTarget ? `Đổi lịch cho booking #${rescheduleTarget.id}` : "Đổi lịch"}
        subtitle="Chọn ngày và giờ mới, hệ thống sẽ kiểm tra chống trùng trước khi lưu"
      >
        {rescheduleTarget ? (
          <form className="customer-bookings-clean__editor-card" onSubmit={submitReschedule}>
            <div className="customer-bookings-clean__form-grid">
              <label>
                Ngày mới
                <input
                  type="date"
                  value={rescheduleForm.booking_date}
                  onChange={(e) => setRescheduleForm((prev) => ({ ...prev, booking_date: e.target.value }))}
                  required
                />
              </label>
              <label>
                Giờ mới
                <input
                  type="time"
                  value={rescheduleForm.start_time}
                  onChange={(e) => setRescheduleForm((prev) => ({ ...prev, start_time: e.target.value }))}
                  required
                />
              </label>
            </div>
            <div className="customer-bookings-clean__editor-actions">
              <button className="button primary">Gửi yêu cầu đổi lịch</button>
              <button type="button" className="button secondary" onClick={() => setRescheduleTarget(null)}>
                Đóng
              </button>
            </div>
          </form>
        ) : null}
      </WorkspaceModal>

      <WorkspaceModal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        size="sm"
        title={reviewTarget ? `Đánh giá booking #${reviewTarget.id}` : "Đánh giá dịch vụ"}
        subtitle="Chia sẻ ngắn gọn về trải nghiệm để lưu lại chất lượng phục vụ"
      >
        {reviewTarget ? (
          <form className="customer-bookings-clean__editor-card" onSubmit={submitReview}>
            <div className="customer-bookings-clean__form-grid single">
              <label>
                Số sao
                <select
                  value={reviewForm.rating}
                  onChange={(e) => setReviewForm((prev) => ({ ...prev, rating: Number(e.target.value) }))}
                >
                  {[5, 4, 3, 2, 1].map((value) => (
                    <option key={value} value={value}>{value} sao</option>
                  ))}
                </select>
              </label>
              <label>
                Nhận xét
                <textarea
                  rows="5"
                  value={reviewForm.content}
                  onChange={(e) => setReviewForm((prev) => ({ ...prev, content: e.target.value }))}
                  placeholder="Chia sẻ ngắn gọn về dịch vụ, nhân sự hoặc trải nghiệm tổng thể"
                />
              </label>
            </div>
            <div className="customer-bookings-clean__editor-actions">
              <button className="button primary">Gửi đánh giá</button>
              <button type="button" className="button secondary" onClick={() => setReviewTarget(null)}>
                Đóng
              </button>
            </div>
          </form>
        ) : null}
      </WorkspaceModal>

      <ConfirmModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `Hủy booking #${cancelTarget.id}` : "Hủy lịch hẹn"}
        description="Sau khi hủy, hệ thống sẽ áp chính sách tiền cọc/hoàn tiền theo cấu hình cửa hàng. Nếu booking đã đặt cọc thì khoản cọc có thể bị giữ lại."
        confirmText="Xác nhận hủy lịch"
        onConfirm={async () => {
          if (!cancelTarget) return;
          await cancelBooking(cancelTarget.id);
          setCancelTarget(null);
        }}
      />
    </div>
  );
}
