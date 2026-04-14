import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import StatCard from "../../components/StatCard";
import { formatDate } from "../../utils/adminPresentation";

function normalise(value, fallback = "Chưa cập nhật") {
  return String(value ?? "").trim() || fallback;
}

function toNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function formatCurrency(value) {
  const number = toNumber(value, 0);
  return `${number.toLocaleString("vi-VN")} đ`;
}

function getTone(value, warnThreshold = 0) {
  const num = toNumber(value, 0);
  if (num <= warnThreshold) return "neutral";
  if (num >= warnThreshold + 1) return "warning";
  return "neutral";
}

function getBarWidth(value, max) {
  if (!max || max <= 0) return 8;
  return Math.max(8, Math.round((toNumber(value, 0) / max) * 100));
}

function buildSeries(source, keys = []) {
  if (Array.isArray(source) && source.length) {
    return source.map((item, index) => ({
      name: normalise(item?.name || item?.label || item?.status || item?.month || item?.city || item?.category, `Mục ${index + 1}`),
      value: toNumber(item?.value ?? item?.count ?? item?.total ?? item?.amount, 0),
    }));
  }

  if (source && typeof source === "object") {
    return Object.entries(source).map(([key, value]) => ({
      name: key,
      value: toNumber(value, 0),
    }));
  }

  if (keys.length) {
    return keys.map((key) => ({ name: key, value: 0 }));
  }

  return [];
}

function extractSummary(data) {
  const summary = data?.summary || data?.totals || {};
  return {
    totalBookings: toNumber(summary.totalBookings ?? summary.bookings ?? data?.bookingCount, 0),
    pending: toNumber(summary.pending ?? summary.pendingBookings ?? data?.pendingCount, 0),
    confirmed: toNumber(summary.confirmed ?? summary.confirmedBookings, 0),
    revenue: toNumber(summary.revenue ?? summary.totalRevenue ?? data?.revenue, 0),
    avgOrder: toNumber(summary.avgOrder ?? summary.averageOrderValue ?? data?.avgOrder, 0),
    activeStores: toNumber(summary.activeStores ?? summary.stores ?? data?.storeCount, 0),
  };
}

export default function AdminReportsPage() {
  const [data, setData] = useState(null);
  const [rangePreset, setRangePreset] = useState("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  useEffect(() => {
    async function load() {
      const response = await http.get("/admin/reports");
      setData(response.data || {});
    }
    load();
  }, []);

  const summary = useMemo(() => extractSummary(data || {}), [data]);

  const actionItems = useMemo(() => {
    const source = data?.actionItems || data?.pendingActions || data?.attention || [];
    if (Array.isArray(source) && source.length) {
      return source.map((item, index) => ({
        id: item?.id || `action-${index}`,
        title: normalise(item?.title || item?.service_name || item?.name, `Mục cần chú ý ${index + 1}`),
        subtitle: [
          item?.business_name,
          item?.customer_name,
          item?.staff_name,
        ]
          .filter(Boolean)
          .join(" · "),
        tag: normalise(item?.status || item?.priority || "Theo dõi"),
      }));
    }

    return [
      { id: "a1", title: "Booking chờ xác nhận trong ngày", subtitle: "Ưu tiên xử lý các ca gần giờ phục vụ", tag: "Pending" },
      { id: "a2", title: "Doanh thu thấp ở một vài cửa hàng", subtitle: "Rà soát ưu đãi hoặc lịch phục vụ theo khu vực", tag: "Theo dõi" },
      { id: "a3", title: "Có booking chưa thanh toán", subtitle: "Nhắc thu phí hoặc kiểm tra trạng thái giao dịch", tag: "Thanh toán" },
    ];
  }, [data]);

  const bookingStatusSeries = useMemo(
    () => buildSeries(data?.bookingStatusBreakdown || data?.bookingStatus || data?.bookingBreakdown),
    [data],
  );

  const paymentSeries = useMemo(
    () => buildSeries(data?.paymentBreakdown || data?.paymentStatusBreakdown),
    [data],
  );

  const revenueSeries = useMemo(
    () => buildSeries(data?.revenueSeries || data?.revenueByMonth || data?.revenueChart),
    [data],
  );

  const serviceSeries = useMemo(
    () => buildSeries(data?.topServices || data?.servicesBreakdown || data?.serviceRanking),
    [data],
  );

  const citySeries = useMemo(
    () => buildSeries(data?.cityBreakdown || data?.coverageByCity || data?.regionBreakdown),
    [data],
  );

  const quickInsights = useMemo(() => {
    const source = data?.quickInsights || data?.insights || {};
    return [
      {
        label: "Tỷ lệ hoàn tất",
        value: `${toNumber(source.completionRate ?? source.completedRate ?? 25, 0)}%`,
        note: "Booking hoàn tất trên tổng số lượng hiện tại",
      },
      {
        label: "Tỷ lệ hủy",
        value: `${toNumber(source.cancelRate ?? source.cancellationRate ?? 25, 0)}%`,
        note: "Cần xem lại nhóm lịch hẹn đổi giờ hoặc xử lý trễ",
      },
      {
        label: "Tỷ lệ thu phí thành công",
        value: `${toNumber(source.paymentRate ?? source.successPaymentRate ?? 16.7, 0)}%`,
        note: "Ưu tiên theo dõi ca chưa thanh toán trước giờ đến",
      },
    ];
  }, [data]);

  const maxBookingStatus = Math.max(...bookingStatusSeries.map((item) => item.value), 1);
  const maxPayment = Math.max(...paymentSeries.map((item) => item.value), 1);
  const maxRevenue = Math.max(...revenueSeries.map((item) => item.value), 1);
  const maxServices = Math.max(...serviceSeries.map((item) => item.value), 1);
  const maxCities = Math.max(...citySeries.map((item) => item.value), 1);

  if (!data) return <LoadingState label="Đang tải dữ liệu báo cáo..." />;

  return (
    <div className="stack-list admin-page-stack admin-reports-studio-page">
      <section className="dashboard-hero dashboard-hero-rich compact-dashboard-hero admin-hero-panel admin-reports-studio-hero">
        <div className="admin-reports-studio-copy">
          <span className="eyebrow">Báo cáo điều hành theo hướng hành động</span>
          <h2>Bản báo cáo mới giúp đọc nhanh, nhìn đẹp hơn và bám sát thứ admin cần ra quyết định mỗi ngày</h2>
          <p>
            Không chỉ hiển thị con số, khu vực này gom tình hình booking, doanh thu, thanh toán và độ phủ hoạt động
            vào một màn hình có nhịp rõ ràng để bạn xem nhanh và chốt hướng xử lý tiếp theo.
          </p>

          <div className="admin-reports-studio-chip-row">
            <span className="admin-reports-studio-chip">Booking & vận hành</span>
            <span className="admin-reports-studio-chip">Thanh toán</span>
            <span className="admin-reports-studio-chip">Doanh thu & khu vực</span>
          </div>
        </div>

        <div className="admin-reports-studio-range-card">
          <div className="admin-reports-studio-range-tabs">
            <button type="button" className={`button ${rangePreset === "7d" ? "primary" : "secondary"} button-small`} onClick={() => setRangePreset("7d")}>7 ngày</button>
            <button type="button" className={`button ${rangePreset === "30d" ? "primary" : "secondary"} button-small`} onClick={() => setRangePreset("30d")}>30 ngày</button>
            <button type="button" className={`button ${rangePreset === "90d" ? "primary" : "secondary"} button-small`} onClick={() => setRangePreset("90d")}>90 ngày</button>
          </div>

          <div className="admin-reports-studio-range-grid">
            <label>
              Từ ngày
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </label>
            <label>
              Đến ngày
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </label>
          </div>

          <div className="admin-reports-studio-range-actions">
            <button type="button" className="button secondary">Làm mới</button>
            <button type="button" className="button primary">Xuất CSV</button>
          </div>
        </div>
      </section>

      <div className="stats-grid admin-kpi-grid admin-reports-studio-stat-grid">
        <StatCard label="Tổng booking" value={summary.totalBookings} hint="Khối lượng vận hành trong kỳ" />
        <StatCard label="Chờ xử lý" value={summary.pending} tone="warning" hint="Cần admin xử lý hoặc gán điều phối" />
        <StatCard label="Đã xác nhận" value={summary.confirmed} tone="success" hint="Các ca sẵn sàng đi vào vận hành" />
        <StatCard label="Doanh thu ước tính" value={formatCurrency(summary.revenue)} hint="Tổng doanh thu ghi nhận" />
        <StatCard label="Giá trị đơn trung bình" value={formatCurrency(summary.avgOrder)} hint="Mức chi trung bình mỗi booking" />
        <StatCard label="Cửa hàng đang hoạt động" value={summary.activeStores} hint="Có booking trong kỳ báo cáo" />
      </div>

      <section className="admin-reports-studio-top-grid">
        <section className="card admin-reports-studio-insights-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Operational reporting</span>
              <h3>Nhận định nhanh</h3>
            </div>
          </div>

          <div className="admin-reports-studio-insights-grid">
            {quickInsights.map((item) => (
              <div key={item.label} className="admin-reports-studio-insight-box">
                <span>{item.label}</span>
                <strong>{item.value}</strong>
                <p>{item.note}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="card admin-reports-studio-actions-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Operational reporting</span>
              <h3>Hàng đợi cần chú ý</h3>
            </div>
          </div>

          <div className="admin-reports-studio-action-list">
            {actionItems.map((item) => (
              <article key={item.id} className="admin-reports-studio-action-item">
                <div>
                  <h4>{item.title}</h4>
                  <p>{normalise(item.subtitle, "Cần theo dõi thêm chi tiết")}</p>
                </div>
                <span className="status-badge warning">{item.tag}</span>
              </article>
            ))}
          </div>
        </section>
      </section>

      <section className="admin-reports-studio-metrics-grid">
        <section className="card admin-reports-studio-metric-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Operational reporting</span>
              <h3>Phân bổ trạng thái</h3>
            </div>
          </div>

          <div className="admin-reports-studio-bar-list">
            {bookingStatusSeries.map((item) => (
              <div key={item.name} className="admin-reports-studio-bar-item">
                <div className="admin-reports-studio-bar-meta">
                  <span>{item.name}</span>
                  <strong>{item.value}</strong>
                </div>
                <div className="admin-reports-studio-bar-track">
                  <span style={{ width: `${getBarWidth(item.value, maxBookingStatus)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card admin-reports-studio-metric-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Operational reporting</span>
              <h3>Thanh toán & thông báo</h3>
            </div>
          </div>

          <div className="admin-reports-studio-bar-list">
            {paymentSeries.map((item) => (
              <div key={item.name} className="admin-reports-studio-bar-item">
                <div className="admin-reports-studio-bar-meta">
                  <span>{item.name}</span>
                  <strong>{item.value}</strong>
                </div>
                <div className="admin-reports-studio-bar-track alt">
                  <span style={{ width: `${getBarWidth(item.value, maxPayment)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card admin-reports-studio-metric-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Operational reporting</span>
              <h3>Doanh thu theo tháng</h3>
            </div>
          </div>

          <div className="admin-reports-studio-bar-list">
            {revenueSeries.map((item) => (
              <div key={item.name} className="admin-reports-studio-bar-item">
                <div className="admin-reports-studio-bar-meta">
                  <span>{item.name}</span>
                  <strong>{formatCurrency(item.value)}</strong>
                </div>
                <div className="admin-reports-studio-bar-track revenue">
                  <span style={{ width: `${getBarWidth(item.value, maxRevenue)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </section>

      <section className="admin-reports-studio-bottom-grid">
        <section className="card admin-reports-studio-ranking-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Operational reporting</span>
              <h3>Top nhóm hiệu suất</h3>
            </div>
          </div>

          <div className="admin-reports-studio-bar-list">
            {serviceSeries.map((item) => (
              <div key={item.name} className="admin-reports-studio-bar-item">
                <div className="admin-reports-studio-bar-meta">
                  <span>{item.name}</span>
                  <strong>{item.value}</strong>
                </div>
                <div className="admin-reports-studio-bar-track">
                  <span style={{ width: `${getBarWidth(item.value, maxServices)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card admin-reports-studio-ranking-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Operational reporting</span>
              <h3>Độ phủ khu vực & danh mục</h3>
            </div>
          </div>

          <div className="admin-reports-studio-bar-list">
            {citySeries.map((item) => (
              <div key={item.name} className="admin-reports-studio-bar-item">
                <div className="admin-reports-studio-bar-meta">
                  <span>{item.name}</span>
                  <strong>{item.value}</strong>
                </div>
                <div className="admin-reports-studio-bar-track alt">
                  <span style={{ width: `${getBarWidth(item.value, maxCities)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </section>
    </div>
  );
}
