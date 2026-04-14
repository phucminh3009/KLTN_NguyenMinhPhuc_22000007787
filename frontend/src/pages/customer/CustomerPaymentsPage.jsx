import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";

function formatMoney(value) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount <= 0) return "0đ";
  return `${amount.toLocaleString("vi-VN")}đ`;
}

function formatDateTime(value) {
  if (!value) return "Đang cập nhật";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatBookingDate(dateValue, timeValue) {
  if (!dateValue) return "Đang cập nhật";
  const date = new Date(`${dateValue}T${timeValue || "00:00"}:00`);
  if (Number.isNaN(date.getTime())) {
    return `${dateValue}${timeValue ? ` • ${String(timeValue).slice(0, 5)}` : ""}`;
  }
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function paymentStatusMeta(status) {
  const key = String(status || "").toLowerCase();
  if (key === "paid") return { label: "Đã thanh toán", tone: "success" };
  if (key === "pending") return { label: "Đang chờ", tone: "warning" };
  if (key === "refunded") return { label: "Hoàn tiền", tone: "default" };
  if (key === "forfeited") return { label: "Giữ cọc", tone: "danger" };
  if (key === "partial") return { label: "Hoàn một phần", tone: "warning" };
  if (key === "failed") return { label: "Thất bại", tone: "danger" };
  return { label: status || "Đang cập nhật", tone: "default" };
}

function paymentMethodLabel(method) {
  const key = String(method || "").toLowerCase();
  if (key === "vnpay") return "VNPAY";
  if (key === "bank_transfer") return "Chuyển khoản";
  if (key === "cash") return "Tiền mặt";
  return method || "Khác";
}

function groupMethods(items) {
  const map = new Map();
  items.forEach((item) => {
    const label = paymentMethodLabel(item.payment_method);
    map.set(label, (map.get(label) || 0) + 1);
  });
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

export default function CustomerPaymentsPage() {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    let mounted = true;
    http
      .get("/customer/payments")
      .then((response) => {
        if (!mounted) return;
        setData(response.data);
      })
      .catch((error) => {
        if (!mounted) return;
        setMessage(error.response?.data?.message || "Không thể tải lịch sử thanh toán.");
        setData({ items: [], summary: {} });
      });
    return () => {
      mounted = false;
    };
  }, []);

  const items = data?.items || [];
  const summary = data?.summary || {};

  const stats = useMemo(() => {
    const refundedCount = items.filter((item) => String(item.payment_status || "").toLowerCase() === "refunded").length;
    return [
      {
        label: "Tổng giao dịch",
        value: summary.transactions || 0,
        hint: "Tất cả biến động đặt cọc và thanh toán",
        tone: "info",
      },
      {
        label: "Đã thanh toán",
        value: formatMoney(summary.paid || 0),
        hint: "Các giao dịch đã ghi nhận thành công",
        tone: "success",
      },
      {
        label: "Đang chờ",
        value: formatMoney(summary.pending || 0),
        hint: "Các khoản cần hoàn tất hoặc đối soát",
        tone: "warning",
      },
      {
        label: "Hoàn tiền",
        value: refundedCount,
        hint: "Số giao dịch đã hoàn lại cho khách hàng",
        tone: "default",
      },
      {
        label: "Giữ cọc",
        value: formatMoney(summary.forfeited || 0),
        hint: "Khoản đặt cọc bị giữ lại khi hủy đơn theo chính sách",
        tone: "danger",
      },
    ];
  }, [items, summary]);

  const filteredItems = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return [...items]
      .filter((item) => {
        if (statusFilter !== "all" && String(item.payment_status || "").toLowerCase() !== statusFilter) return false;
        if (methodFilter !== "all" && String(item.payment_method || "").toLowerCase() !== methodFilter) return false;
        if (!q) return true;
        const haystack = [
          item.business_name,
          item.service_title,
          item.reference_code,
          item.payment_method,
          item.payment_status,
          item.booking_date,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        const createdDiff = new Date(b.created_at || 0) - new Date(a.created_at || 0);
        if (createdDiff !== 0) return createdDiff;
        return new Date(`${b.booking_date || "1970-01-01"}T${b.start_time || "00:00"}:00`) - new Date(`${a.booking_date || "1970-01-01"}T${a.start_time || "00:00"}:00`);
      });
  }, [items, keyword, statusFilter, methodFilter]);

  useEffect(() => {
    if (!filteredItems.length) {
      setSelectedId(null);
      return;
    }
    if (!filteredItems.some((item) => item.id === selectedId)) {
      setSelectedId(filteredItems[0].id);
    }
  }, [filteredItems, selectedId]);

  const selectedItem = useMemo(
    () => filteredItems.find((item) => item.id === selectedId) || filteredItems[0] || null,
    [filteredItems, selectedId]
  );

  const highlights = useMemo(() => {
    const methods = groupMethods(items);
    const latest = [...items].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))[0] || null;
    const pendingItems = items.filter((item) => String(item.payment_status || "").toLowerCase() === "pending");

    return {
      topMethod: methods[0] || null,
      latest,
      pendingItems,
    };
  }, [items]);

  if (!data && !message) return <LoadingState />;

  return (
    <div className="customer-payments-clean stack-list">
      {message ? <div className="customer-payments-clean__alert danger">{message}</div> : null}

      <section className="card customer-payments-clean__hero">
        <div className="customer-payments-clean__hero-copy">
          <span className="eyebrow">Finance</span>
          <h2>Thanh toán của bạn giờ gọn hơn, rõ trạng thái hơn và dễ đối chiếu hơn.</h2>
          <p>
            Theo dõi các khoản đặt cọc, thanh toán hoàn tất và giao dịch hoàn tiền trong một bố cục sạch hơn,
            phù hợp với khu khách hàng hiện đại.
          </p>

          <div className="customer-payments-clean__hero-actions">
            <NavLink to="/customer/bookings" className="button primary">Mở lịch của tôi</NavLink>
            <NavLink to="/services" className="button secondary">Đặt thêm dịch vụ</NavLink>
          </div>
        </div>

        <aside className="customer-payments-clean__hero-panel">
          <div className="customer-payments-clean__panel-head">
            <div>
              <span className="eyebrow">Tóm tắt nhanh</span>
              <h3>Giao dịch cần chú ý</h3>
            </div>
          </div>

          {highlights.pendingItems.length ? (
            <div className="customer-payments-clean__highlight-block">
              <small>Đang chờ xử lý</small>
              <strong>{highlights.pendingItems.length} giao dịch</strong>
              <p>
                Có {highlights.pendingItems.length} khoản thanh toán đang chờ xác nhận hoặc cần bạn kiểm tra lại trong
                trang lịch hẹn.
              </p>
            </div>
          ) : (
            <div className="customer-payments-clean__highlight-block is-success">
              <small>Trạng thái hiện tại</small>
              <strong>Mọi khoản thanh toán đang ổn</strong>
              <p>Không có giao dịch chờ xác nhận. Bạn có thể tiếp tục theo dõi lịch hẹn hoặc đặt thêm dịch vụ mới.</p>
            </div>
          )}

          <div className="customer-payments-clean__hero-meta">
            <div>
              <small>Phương thức dùng nhiều</small>
              <strong>{highlights.topMethod ? `${highlights.topMethod.label} • ${highlights.topMethod.count}` : "Đang cập nhật"}</strong>
            </div>
            <div>
              <small>Giao dịch gần nhất</small>
              <strong>{highlights.latest ? formatDateTime(highlights.latest.created_at) : "Chưa phát sinh"}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="customer-payments-clean__stats-grid">
        {stats.map((item) => (
          <article key={item.label} className={`card customer-payments-clean__stat-card ${item.tone}`}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <small>{item.hint}</small>
          </article>
        ))}
      </section>

      <section className="card customer-payments-clean__filters">
        <div className="customer-payments-clean__filters-head">
          <div>
            <span className="eyebrow">Tra cứu giao dịch</span>
            <h3>Lọc nhanh theo trạng thái, phương thức hoặc từ khóa</h3>
          </div>
          <div className="customer-payments-clean__record-badge">{filteredItems.length} giao dịch • mới nhất ở đầu</div>
        </div>

        <div className="customer-payments-clean__filters-grid">
          <label>
            <span>Tìm kiếm</span>
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Tên cửa hàng, dịch vụ hoặc mã giao dịch"
            />
          </label>
          <label>
            <span>Trạng thái</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">Tất cả trạng thái</option>
              <option value="paid">Đã thanh toán</option>
              <option value="pending">Đang chờ</option>
              <option value="refunded">Hoàn tiền</option>
              <option value="failed">Thất bại</option>
            </select>
          </label>
          <label>
            <span>Phương thức</span>
            <select value={methodFilter} onChange={(event) => setMethodFilter(event.target.value)}>
              <option value="all">Tất cả phương thức</option>
              <option value="cash">Tiền mặt</option>
              <option value="bank_transfer">Chuyển khoản</option>
              <option value="vnpay">VNPAY</option>
            </select>
          </label>
        </div>

        <div className="customer-payments-clean__chip-row">
          <button type="button" className={`customer-payments-clean__chip ${statusFilter === "all" ? "active" : ""}`} onClick={() => setStatusFilter("all")}>Tất cả</button>
          <button type="button" className={`customer-payments-clean__chip ${statusFilter === "paid" ? "active" : ""}`} onClick={() => setStatusFilter("paid")}>Đã thanh toán</button>
          <button type="button" className={`customer-payments-clean__chip ${statusFilter === "pending" ? "active" : ""}`} onClick={() => setStatusFilter("pending")}>Đang chờ</button>
          <button type="button" className={`customer-payments-clean__chip ${statusFilter === "refunded" ? "active" : ""}`} onClick={() => setStatusFilter("refunded")}>Hoàn tiền</button>
        </div>
      </section>

      <section className="customer-payments-clean__workspace">
        <article className="card customer-payments-clean__list-panel">
          <div className="customer-payments-clean__panel-head">
            <div>
              <span className="eyebrow">Danh sách giao dịch</span>
              <h3>Lịch sử thanh toán phát sinh từ các booking</h3>
            </div>
            <span className="customer-payments-clean__inline-note">Danh sách này có vùng cuộn riêng, giao dịch mới nhất luôn nằm ở đầu.</span>
          </div>

          {filteredItems.length ? (
            <div className="customer-payments-clean__list">
              {filteredItems.map((item) => {
                const meta = paymentStatusMeta(item.payment_status);
                const active = item.id === selectedItem?.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`customer-payments-clean__row ${active ? "active" : ""}`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="customer-payments-clean__row-top">
                      <div>
                        <strong>{item.service_title || "Dịch vụ đang cập nhật"}</strong>
                        <span>{item.business_name || "Đối tác đang cập nhật"}</span>
                      </div>
                      <span className={`customer-payments-clean__status ${meta.tone}`}>{meta.label}</span>
                    </div>

                    <div className="customer-payments-clean__row-meta">
                      <span>{formatMoney(item.amount)}</span>
                      <span>{paymentMethodLabel(item.payment_method)}</span>
                      <span>{item.reference_code || "Không có mã"}</span>
                    </div>

                    <div className="customer-payments-clean__row-footer">
                      <small>{formatBookingDate(item.booking_date, item.start_time)}</small>
                      <small>{formatDateTime(item.created_at)}</small>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="card subtle customer-payments-clean__empty-state">
              <span className="eyebrow">Chưa có dữ liệu</span>
              <h3>Không tìm thấy giao dịch phù hợp</h3>
              <p>Hãy đổi từ khóa hoặc bộ lọc để xem thêm kết quả khác.</p>
            </div>
          )}
        </article>

        <aside className="card customer-payments-clean__detail">
          {selectedItem ? (
            <>
              <div className="customer-payments-clean__panel-head">
                <div>
                  <span className="eyebrow">Chi tiết giao dịch</span>
                  <h3>{selectedItem.service_title || "Dịch vụ đang cập nhật"}</h3>
                </div>
                <span className={`customer-payments-clean__status ${paymentStatusMeta(selectedItem.payment_status).tone}`}>
                  {paymentStatusMeta(selectedItem.payment_status).label}
                </span>
              </div>

              <p className="customer-payments-clean__detail-copy">
                Giao dịch này được tạo từ booking tại {selectedItem.business_name || "đối tác đang cập nhật"}. Bạn có thể
                dùng mã tham chiếu để đối chiếu khi cần hỗ trợ.
              </p>

              <div className="customer-payments-clean__detail-grid">
                <div>
                  <small>Số tiền</small>
                  <strong>{formatMoney(selectedItem.amount)}</strong>
                </div>
                <div>
                  <small>Phương thức</small>
                  <strong>{paymentMethodLabel(selectedItem.payment_method)}</strong>
                </div>
                <div>
                  <small>Mã giao dịch</small>
                  <strong>{selectedItem.reference_code || "Đang cập nhật"}</strong>
                </div>
                <div>
                  <small>Thời gian tạo</small>
                  <strong>{formatDateTime(selectedItem.created_at)}</strong>
                </div>
                <div>
                  <small>Lịch liên quan</small>
                  <strong>{formatBookingDate(selectedItem.booking_date, selectedItem.start_time)}</strong>
                </div>
                <div>
                  <small>Trạng thái booking</small>
                  <strong>{selectedItem.booking_status || "Đang cập nhật"}</strong>
                </div>
              </div>

              <div className="customer-payments-clean__money-block">
                <div>
                  <small>Đặt cọc của booking</small>
                  <strong>{formatMoney(selectedItem.deposit_amount)}</strong>
                </div>
                <div>
                  <small>Tổng tiền booking</small>
                  <strong>{formatMoney(selectedItem.final_amount || selectedItem.amount)}</strong>
                </div>
              </div>

              <div className="customer-payments-clean__detail-actions">
                <NavLink to="/customer/bookings" className="button primary">Mở lịch liên quan</NavLink>
                <NavLink to="/customer/support" className="button secondary">Cần hỗ trợ giao dịch</NavLink>
              </div>
            </>
          ) : (
            <div className="customer-payments-clean__empty-state inner">
              <span className="eyebrow">Chưa có giao dịch</span>
              <h3>Hãy tạo booking đầu tiên để theo dõi thanh toán tại đây</h3>
              <p>Những khoản đặt cọc, thanh toán thành công và hoàn tiền sẽ xuất hiện ở khu vực này.</p>
            </div>
          )}
        </aside>
      </section>
    </div>
  );
}
