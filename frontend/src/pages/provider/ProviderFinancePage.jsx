import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";

function formatMoney(value) {
  return `${new Intl.NumberFormat("vi-VN").format(Number(value || 0))}₫`;
}

function formatDateTime(value) {
  if (!value) return "--";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatusLabel(status) {
  const map = {
    paid: "Đã thanh toán",
    pending: "Đang chờ",
    refunded: "Hoàn tiền",
    failed: "Thất bại",
    cancelled: "Đã hủy",
  };
  return map[String(status || "").toLowerCase()] || status || "Chưa rõ";
}

function getMethodLabel(method) {
  const map = {
    cash: "Tiền mặt",
    vnpay: "VNPay",
    momo: "MoMo",
    transfer: "Chuyển khoản",
    card: "Thẻ",
  };
  return map[String(method || "").toLowerCase()] || method || "Chưa rõ";
}

function getStatusTone(status) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "paid") return "success";
  if (normalized === "pending") return "warning";
  if (normalized === "refunded") return "ink";
  if (normalized === "failed" || normalized === "cancelled") return "danger";
  return "default";
}

export default function ProviderFinancePage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);

  const loadFinance = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await http.get("/provider/finance");
      setData(response.data || null);
    } catch (err) {
      setError(err.response?.data?.message || "Không thể tải trung tâm tài chính.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFinance();
  }, []);

  const summary = data?.summary || {};
  const items = Array.isArray(data?.items) ? data.items : [];

  const stats = useMemo(
    () => [
      {
        label: "Tổng giao dịch",
        value: Number(summary.transactions || items.length || 0),
        hint: "Tất cả giao dịch của cửa hàng",
        tone: "brand",
      },
      {
        label: "Đã thanh toán",
        value: formatMoney(summary.paid || 0),
        hint: "Doanh thu đã ghi nhận",
        tone: "success",
      },
      {
        label: "Đang chờ",
        value: formatMoney(summary.pending || 0),
        hint: "Cần theo dõi đối soát",
        tone: "warning",
      },
      {
        label: "Hoàn tiền",
        value: formatMoney(summary.refunded || 0),
        hint: "Các giao dịch hoàn lại",
        tone: "ink",
      },
    ],
    [summary, items.length]
  );

  const filteredItems = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return items.filter((item) => {
      const matchesKeyword =
        !q ||
        [item.customer_name, item.service_title, item.reference_code, item.payment_method, item.payment_status]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(q));
      const matchesStatus = statusFilter === "all" || String(item.payment_status || "").toLowerCase() === statusFilter;
      const matchesMethod = methodFilter === "all" || String(item.payment_method || "").toLowerCase() === methodFilter;
      return matchesKeyword && matchesStatus && matchesMethod;
    });
  }, [items, keyword, statusFilter, methodFilter]);

  useEffect(() => {
    if (!filteredItems.length) {
      setSelectedId(null);
      return;
    }
    const stillExists = filteredItems.some((item, index) => (item.id ?? index) === selectedId);
    if (!stillExists) {
      setSelectedId(filteredItems[0].id ?? 0);
    }
  }, [filteredItems, selectedId]);

  const selectedItem = useMemo(() => {
    if (!filteredItems.length) return null;
    return filteredItems.find((item, index) => (item.id ?? index) === selectedId) || filteredItems[0];
  }, [filteredItems, selectedId]);

  const financeInsights = useMemo(() => {
    const totalTransactions = Number(summary.transactions || items.length || 0);
    const paidAmount = Number(summary.paid || 0);
    const pendingAmount = Number(summary.pending || 0);
    const refundedAmount = Number(summary.refunded || 0);
    const paidTransactions = items.filter((item) => String(item.payment_status || "").toLowerCase() === "paid").length;
    const pendingTransactions = items.filter((item) => String(item.payment_status || "").toLowerCase() === "pending").length;
    const vnpayTransactions = items.filter((item) => String(item.payment_method || "").toLowerCase() === "vnpay").length;

    return {
      collectionRate: totalTransactions ? Math.round((paidTransactions / totalTransactions) * 100) : 0,
      pendingTransactions,
      vnpayTransactions,
      pendingAmount,
      refundedAmount,
      paidAmount,
    };
  }, [summary, items]);

  if (loading && !data && !error) {
    return <LoadingState />;
  }

  return (
    <div className="provider-finance-clean-page">
      <section className="provider-finance-clean-hero card">
        <div className="provider-finance-clean-hero__main">
          <span className="provider-finance-clean-chip">Finance</span>
          <h1>Quản lý dòng tiền gọn hơn để đối tác nhìn nhanh trạng thái thanh toán, mã giao dịch và các khoản cần đối soát</h1>
          <p>
            Gom doanh thu, giao dịch chờ, hoàn tiền và chi tiết từng booking vào một màn hình gọn để cửa hàng dễ kiểm tra hơn mà vẫn đủ dữ liệu vận hành thật.
          </p>
          <div className="provider-finance-clean-hero__actions">
            <button type="button" className="provider-finance-clean-primary" onClick={loadFinance}>
              Làm mới giao dịch
            </button>
            <Link className="provider-finance-clean-secondary" to="/provider/reports">
              Xem báo cáo tổng hợp
            </Link>
          </div>
        </div>

        <aside className="provider-finance-clean-hero__panel">
          <div className="provider-finance-clean-panel-card">
            <span className="provider-finance-clean-panel-card__label">Tình hình hiện tại</span>
            <strong>{formatMoney(financeInsights.pendingAmount)}</strong>
            <p>Giá trị giao dịch đang chờ đối soát hoặc xác nhận hoàn tất.</p>
          </div>
          <div className="provider-finance-clean-panel-grid">
            <div>
              <span>Tỷ lệ thu tiền</span>
              <strong>{financeInsights.collectionRate}%</strong>
            </div>
            <div>
              <span>Giao dịch VNPay</span>
              <strong>{financeInsights.vnpayTransactions}</strong>
            </div>
          </div>
        </aside>
      </section>

      {error ? <div className="provider-finance-clean-alert">{error}</div> : null}

      <section className="provider-finance-clean-stats">
        {stats.map((item) => (
          <article key={item.label} className={`provider-finance-clean-stat provider-finance-clean-stat--${item.tone}`}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <p>{item.hint}</p>
          </article>
        ))}
      </section>

      <section className="provider-finance-clean-insights card">
        <article>
          <span className="provider-finance-clean-chip subtle">Thu tiền thành công</span>
          <strong>{financeInsights.collectionRate}%</strong>
          <p>Tỷ lệ giao dịch đã thanh toán trên toàn bộ booking có phát sinh giao dịch.</p>
        </article>
        <article>
          <span className="provider-finance-clean-chip subtle">Đang chờ xử lý</span>
          <strong>{financeInsights.pendingTransactions} giao dịch</strong>
          <p>Ưu tiên kiểm tra các khoản còn chờ để giữ báo cáo doanh thu luôn đúng nhịp.</p>
        </article>
        <article>
          <span className="provider-finance-clean-chip subtle">Hoàn tiền</span>
          <strong>{formatMoney(financeInsights.refundedAmount)}</strong>
          <p>Nhìn nhanh tổng giá trị hoàn để đối chiếu với booking hủy hoặc khách đổi lịch.</p>
        </article>
      </section>

      <section className="provider-finance-clean-toolbar card">
        <div className="provider-finance-clean-field provider-finance-clean-field--search">
          <label htmlFor="provider-finance-keyword">Tìm giao dịch</label>
          <input
            id="provider-finance-keyword"
            type="text"
            placeholder="Khách hàng, dịch vụ, mã giao dịch..."
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
          />
        </div>
        <div className="provider-finance-clean-field">
          <label htmlFor="provider-finance-status">Trạng thái</label>
          <select id="provider-finance-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="all">Tất cả</option>
            <option value="paid">Đã thanh toán</option>
            <option value="pending">Đang chờ</option>
            <option value="refunded">Hoàn tiền</option>
            <option value="failed">Thất bại</option>
            <option value="cancelled">Đã hủy</option>
          </select>
        </div>
        <div className="provider-finance-clean-field">
          <label htmlFor="provider-finance-method">Phương thức</label>
          <select id="provider-finance-method" value={methodFilter} onChange={(event) => setMethodFilter(event.target.value)}>
            <option value="all">Tất cả</option>
            <option value="cash">Tiền mặt</option>
            <option value="vnpay">VNPay</option>
            <option value="momo">MoMo</option>
            <option value="transfer">Chuyển khoản</option>
            <option value="card">Thẻ</option>
          </select>
        </div>
      </section>

      <section className="provider-finance-clean-grid">
        <div className="provider-finance-clean-list card">
          <div className="provider-finance-clean-card__head">
            <div>
              <span className="provider-finance-clean-chip subtle">Lịch sử giao dịch</span>
              <h2>Danh sách giao dịch</h2>
            </div>
            <p>{filteredItems.length} giao dịch hiển thị</p>
          </div>

          <div className="provider-finance-clean-transaction-list">
            {filteredItems.length ? (
              filteredItems.map((item, index) => {
                const itemId = item.id ?? index;
                const isActive = (selectedItem?.id ?? filteredItems.indexOf(selectedItem)) === itemId;
                return (
                  <button
                    type="button"
                    key={itemId}
                    className={`provider-finance-clean-transaction ${isActive ? "is-active" : ""}`}
                    onClick={() => setSelectedId(itemId)}
                  >
                    <div className="provider-finance-clean-transaction__top">
                      <strong>{item.customer_name || "Khách hàng"}</strong>
                      <span className={`provider-finance-clean-badge provider-finance-clean-badge--${getStatusTone(item.payment_status)}`}>
                        {getStatusLabel(item.payment_status)}
                      </span>
                    </div>
                    <div className="provider-finance-clean-transaction__service">{item.service_title || "Dịch vụ chưa xác định"}</div>
                    <div className="provider-finance-clean-transaction__meta">
                      <span>{getMethodLabel(item.payment_method)}</span>
                      <span>{formatDateTime(item.booking_date)}</span>
                    </div>
                    <div className="provider-finance-clean-transaction__bottom">
                      <strong>{formatMoney(item.amount || 0)}</strong>
                      <span>{item.reference_code || "Chưa có mã"}</span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="provider-finance-clean-empty">Chưa có giao dịch phù hợp với bộ lọc hiện tại.</div>
            )}
          </div>
        </div>

        <aside className="provider-finance-clean-detail card">
          <div className="provider-finance-clean-card__head compact">
            <div>
              <span className="provider-finance-clean-chip subtle">Chi tiết đang chọn</span>
              <h2>Thông tin giao dịch</h2>
            </div>
          </div>

          {selectedItem ? (
            <>
              <div className="provider-finance-clean-detail__hero">
                <div>
                  <span className={`provider-finance-clean-badge provider-finance-clean-badge--${getStatusTone(selectedItem.payment_status)}`}>
                    {getStatusLabel(selectedItem.payment_status)}
                  </span>
                  <h3>{selectedItem.customer_name || "Khách hàng"}</h3>
                  <p>{selectedItem.service_title || "Dịch vụ chưa xác định"}</p>
                </div>
                <strong>{formatMoney(selectedItem.amount || 0)}</strong>
              </div>

              <div className="provider-finance-clean-detail-grid">
                <div>
                  <span>Phương thức</span>
                  <strong>{getMethodLabel(selectedItem.payment_method)}</strong>
                </div>
                <div>
                  <span>Ngày hẹn</span>
                  <strong>{formatDateTime(selectedItem.booking_date)}</strong>
                </div>
                <div>
                  <span>Mã giao dịch</span>
                  <strong>{selectedItem.reference_code || "Chưa có mã"}</strong>
                </div>
                <div>
                  <span>Mã booking</span>
                  <strong>{selectedItem.booking_id || "--"}</strong>
                </div>
              </div>

              <div className="provider-finance-clean-checklist">
                <h4>Gợi ý đối soát</h4>
                <ul>
                  <li>Kiểm tra trạng thái thanh toán của booking tương ứng trước khi chốt báo cáo cuối ngày.</li>
                  <li>Đối chiếu số tiền và phương thức để tránh lệch giữa giao dịch và booking đã hoàn tất.</li>
                  <li>Lưu lại mã tham chiếu khi cần xử lý hoàn tiền hoặc xác minh với khách hàng.</li>
                </ul>
              </div>
            </>
          ) : (
            <div className="provider-finance-clean-empty">Chọn một giao dịch để xem chi tiết tài chính.</div>
          )}
        </aside>
      </section>
    </div>
  );
}
