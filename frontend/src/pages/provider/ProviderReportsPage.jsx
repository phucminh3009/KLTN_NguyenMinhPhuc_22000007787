import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";

function formatMoney(value) {
  return `${new Intl.NumberFormat("vi-VN").format(Number(value || 0))}₫`;
}

function formatPercent(value) {
  return `${Number(value || 0).toFixed(1)}%`;
}

function formatDateLabel(value) {
  if (!value) return "--";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}

function getMaxValue(rows, key) {
  return Math.max(1, ...(rows || []).map((item) => Number(item?.[key] || 0)));
}

export default function ProviderReportsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadReports = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await http.get("/provider/reports");
      setData(response.data || null);
    } catch (err) {
      setError(err.response?.data?.message || "Không thể tải báo cáo của cửa hàng.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const overview = data?.overview || {};
  const topServices = data?.topServices || [];
  const topStaff = data?.topStaff || [];
  const dailyBookings = data?.dailyBookings || [];

  const totalBookings = Number(overview.total_bookings || 0);
  const completedBookings = Number(overview.completed_bookings || 0);
  const cancelledBookings = Number(overview.cancelled_bookings || 0);
  const revenue = Number(overview.revenue || 0);

  const stats = useMemo(
    () => [
      {
        label: "Tổng booking",
        value: totalBookings,
        hint: "Toàn bộ lịch phát sinh",
        tone: "brand",
      },
      {
        label: "Hoàn tất",
        value: completedBookings,
        hint: "Đơn đã phục vụ xong",
        tone: "success",
      },
      {
        label: "Đã hủy",
        value: cancelledBookings,
        hint: "Booking bị hủy hoặc không thành công",
        tone: "warning",
      },
      {
        label: "Doanh thu",
        value: formatMoney(revenue),
        hint: "Tính trên booking hoàn tất",
        tone: "ink",
      },
    ],
    [totalBookings, completedBookings, cancelledBookings, revenue]
  );

  const summary = useMemo(() => {
    const topService = topServices[0] || null;
    const topPerformer = topStaff[0] || null;
    const cancelRate = totalBookings ? (cancelledBookings / totalBookings) * 100 : 0;
    const completionRate = totalBookings ? (completedBookings / totalBookings) * 100 : 0;
    const averageRevenue = completedBookings ? revenue / completedBookings : 0;

    return {
      topService,
      topPerformer,
      cancelRate,
      completionRate,
      averageRevenue,
    };
  }, [topServices, topStaff, totalBookings, cancelledBookings, completedBookings, revenue]);

  const maxDailyBookings = useMemo(() => getMaxValue(dailyBookings, "total_bookings"), [dailyBookings]);
  const maxServiceRevenue = useMemo(() => getMaxValue(topServices, "revenue"), [topServices]);
  const maxStaffRevenue = useMemo(() => getMaxValue(topStaff, "revenue"), [topStaff]);

  if (loading && !data && !error) {
    return <LoadingState />;
  }

  return (
    <div className="provider-reports-clean-page">
      <section className="provider-reports-clean-hero card">
        <div className="provider-reports-clean-hero__main">
          <span className="provider-reports-clean-eyebrow">Báo cáo vận hành</span>
          <h1>Bảng báo cáo gọn hơn để nhìn doanh thu, nhịp booking và hiệu suất cửa hàng trong cùng một màn hình</h1>
          <p>
            Theo dõi doanh thu, tỷ lệ hoàn tất, dịch vụ bán tốt, nhân sự nổi bật và nhịp booking theo ngày để
            đưa ra quyết định vận hành nhanh hơn.
          </p>
          <div className="provider-reports-clean-hero__actions">
            <button type="button" className="provider-reports-clean-primary" onClick={loadReports}>
              Làm mới báo cáo
            </button>
            <Link className="provider-reports-clean-secondary" to="/provider/bookings">
              Xem lịch hẹn
            </Link>
          </div>
        </div>
        <aside className="provider-reports-clean-hero__panel">
          <div className="provider-reports-clean-panel-card">
            <span className="provider-reports-clean-panel-card__label">Điểm nổi bật</span>
            <strong>{summary.topService?.label || "Chưa có dữ liệu dịch vụ"}</strong>
            <p>
              {summary.topService
                ? `${summary.topService.total_bookings || 0} booking • ${formatMoney(summary.topService.revenue || 0)}`
                : "Khi có booking hoàn tất, dịch vụ nổi bật sẽ hiển thị tại đây."}
            </p>
          </div>
          <div className="provider-reports-clean-mini-grid">
            <div>
              <span>Tỷ lệ hoàn tất</span>
              <strong>{formatPercent(summary.completionRate)}</strong>
            </div>
            <div>
              <span>Giá trị/đơn</span>
              <strong>{formatMoney(summary.averageRevenue)}</strong>
            </div>
          </div>
        </aside>
      </section>

      {error ? <div className="provider-reports-clean-alert">{error}</div> : null}

      <section className="provider-reports-clean-stats">
        {stats.map((item) => (
          <article key={item.label} className={`provider-reports-clean-stat provider-reports-clean-stat--${item.tone}`}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <p>{item.hint}</p>
          </article>
        ))}
      </section>

      <section className="provider-reports-clean-insights card">
        <article>
          <span className="provider-reports-clean-chip">Dịch vụ dẫn đầu</span>
          <strong>{summary.topService?.label || "Chưa có"}</strong>
          <p>
            {summary.topService
              ? `${summary.topService.total_bookings || 0} booking • ${formatMoney(summary.topService.revenue || 0)} doanh thu`
              : "Chưa đủ dữ liệu để xếp hạng dịch vụ."}
          </p>
        </article>
        <article>
          <span className="provider-reports-clean-chip">Nhân sự nổi bật</span>
          <strong>{summary.topPerformer?.label || "Chưa có"}</strong>
          <p>
            {summary.topPerformer
              ? `${summary.topPerformer.total_bookings || 0} booking • ${formatMoney(summary.topPerformer.revenue || 0)} doanh thu`
              : "Chưa đủ dữ liệu để xếp hạng nhân sự."}
          </p>
        </article>
        <article>
          <span className="provider-reports-clean-chip">Tỷ lệ hủy</span>
          <strong>{formatPercent(summary.cancelRate)}</strong>
          <p>Giữ tỷ lệ hủy thấp bằng cách xác nhận sớm và phân ca sát thực tế.</p>
        </article>
      </section>

      <section className="provider-reports-clean-grid">
        <article className="card provider-reports-clean-card provider-reports-clean-card--trend">
          <div className="provider-reports-clean-card__head">
            <div>
              <span className="provider-reports-clean-chip">14 ngày gần nhất</span>
              <h2>Nhịp booking theo ngày</h2>
            </div>
            <p>Nhìn nhanh ngày nào có nhu cầu cao để chuẩn bị nhân sự và tài nguyên.</p>
          </div>
          <div className="provider-reports-clean-trend-list">
            {dailyBookings.length ? (
              dailyBookings.map((item) => {
                const bookingWidth = `${(Number(item.total_bookings || 0) / maxDailyBookings) * 100}%`;
                return (
                  <div key={`${item.label}-${item.total_bookings}`} className="provider-reports-clean-trend-row">
                    <div className="provider-reports-clean-trend-row__meta">
                      <strong>{formatDateLabel(item.label)}</strong>
                      <span>{item.total_bookings || 0} booking</span>
                    </div>
                    <div className="provider-reports-clean-progress">
                      <div style={{ width: bookingWidth }} />
                    </div>
                    <div className="provider-reports-clean-trend-row__value">{formatMoney(item.revenue || 0)}</div>
                  </div>
                );
              })
            ) : (
              <div className="provider-reports-clean-empty">Chưa có dữ liệu theo ngày.</div>
            )}
          </div>
        </article>

        <aside className="provider-reports-clean-side-stack">
          <article className="card provider-reports-clean-card">
            <div className="provider-reports-clean-card__head compact">
              <div>
                <span className="provider-reports-clean-chip">Top dịch vụ</span>
                <h2>Dịch vụ tạo doanh thu</h2>
              </div>
            </div>
            <div className="provider-reports-clean-ranking-list">
              {topServices.length ? (
                topServices.slice(0, 5).map((item, index) => (
                  <div key={`${item.label}-${index}`} className="provider-reports-clean-ranking-item">
                    <div className="provider-reports-clean-ranking-item__title">
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      <div>
                        <strong>{item.label || "Dịch vụ"}</strong>
                        <small>{item.total_bookings || 0} booking</small>
                      </div>
                    </div>
                    <div className="provider-reports-clean-ranking-item__metric">
                      <div className="provider-reports-clean-progress slim">
                        <div style={{ width: `${(Number(item.revenue || 0) / maxServiceRevenue) * 100}%` }} />
                      </div>
                      <b>{formatMoney(item.revenue || 0)}</b>
                    </div>
                  </div>
                ))
              ) : (
                <div className="provider-reports-clean-empty">Chưa có dữ liệu dịch vụ.</div>
              )}
            </div>
          </article>

          <article className="card provider-reports-clean-card">
            <div className="provider-reports-clean-card__head compact">
              <div>
                <span className="provider-reports-clean-chip">Top nhân sự</span>
                <h2>Nhân sự tạo nhiều đơn</h2>
              </div>
            </div>
            <div className="provider-reports-clean-ranking-list">
              {topStaff.length ? (
                topStaff.slice(0, 5).map((item, index) => (
                  <div key={`${item.label}-${index}`} className="provider-reports-clean-ranking-item">
                    <div className="provider-reports-clean-ranking-item__title">
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      <div>
                        <strong>{item.label || "Nhân sự"}</strong>
                        <small>{item.total_bookings || 0} booking</small>
                      </div>
                    </div>
                    <div className="provider-reports-clean-ranking-item__metric">
                      <div className="provider-reports-clean-progress slim">
                        <div style={{ width: `${(Number(item.revenue || 0) / maxStaffRevenue) * 100}%` }} />
                      </div>
                      <b>{formatMoney(item.revenue || 0)}</b>
                    </div>
                  </div>
                ))
              ) : (
                <div className="provider-reports-clean-empty">Chưa có dữ liệu nhân sự.</div>
              )}
            </div>
          </article>
        </aside>
      </section>

      <section className="provider-reports-clean-actions card">
        <div>
          <span className="provider-reports-clean-chip">Gợi ý vận hành</span>
          <h2>Nên làm gì sau khi xem báo cáo</h2>
        </div>
        <div className="provider-reports-clean-actions__grid">
          <article>
            <strong>Ưu tiên dịch vụ mạnh</strong>
            <p>Tăng truyền thông hoặc tăng slot cho nhóm dịch vụ đang có tỷ lệ đặt và doanh thu tốt.</p>
          </article>
          <article>
            <strong>Giảm tỷ lệ hủy</strong>
            <p>Xác nhận booking sớm hơn và rà lại các khung giờ thường phát sinh đổi hoặc hủy.</p>
          </article>
          <article>
            <strong>Cân lại nhân sự</strong>
            <p>Nhân sự đang tạo nhiều đơn nên được phân lịch hợp lý để giữ chất lượng phục vụ ổn định.</p>
          </article>
        </div>
      </section>
    </div>
  );
}
