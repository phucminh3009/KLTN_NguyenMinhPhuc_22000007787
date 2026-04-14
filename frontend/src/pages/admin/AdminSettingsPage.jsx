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

function toBool(value, fallback = false) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value > 0;
  if (typeof value === "string") {
    const v = value.toLowerCase();
    if (["true", "1", "yes", "on", "enabled"].includes(v)) return true;
    if (["false", "0", "no", "off", "disabled"].includes(v)) return false;
  }
  return fallback;
}

function buildList(source, fallback = []) {
  return Array.isArray(source) && source.length ? source : fallback;
}

function mapQueue(source) {
  if (!Array.isArray(source) || !source.length) return [];
  return source.map((item, index) => ({
    id: item?.id || `item-${index}`,
    title: normalise(item?.title || item?.service_name || item?.name, `Mục ${index + 1}`),
    subtitle: [item?.business_name, item?.customer_name, item?.staff_name].filter(Boolean).join(" · "),
    meta: item?.time || item?.booking_time || item?.created_at || item?.date || "",
    status: normalise(item?.status || item?.payment_status || "Theo dõi"),
  }));
}

function getStatusTone(status) {
  const value = String(status || "").toLowerCase();
  if (["active", "running", "enabled", "success", "healthy", "completed"].includes(value)) return "success";
  if (["pending", "warning", "draft", "processing"].includes(value)) return "warning";
  if (["failed", "error", "critical", "locked", "stopped", "cancelled"].includes(value)) return "danger";
  return "neutral";
}

function formatCurrency(value) {
  return `${toNumber(value, 0).toLocaleString("vi-VN")} đ`;
}

export default function AdminSettingsPage() {
  const [data, setData] = useState(null);
  const [activePanel, setActivePanel] = useState("operations");
  const [opsForm, setOpsForm] = useState({
    platformFee: "2.5",
    vatPercent: "10",
    depositPercent: "20",
    depositMin: "50000",
    cancelWindowHours: "24",
    bookingLimitPerDay: "24",
    paymentMethod: "Chuyển khoản",
    brandName: "LHS",
    hotline: "19002468",
    currency: "VND",
    holdName: "LỊCH HẸN SỐ",
    autoConfirm: false,
    allowDeposit: true,
    allowTransfer: true,
    allowCash: true,
    useVnpay: false,
  });

  const [envForm, setEnvForm] = useState({
    webhookEmail: "",
    webhookSms: "",
    webhookPush: "",
    officeWindow: "08:00 AM Chiều tối",
    defaultLanguage: "Tiếng Việt (VI)",
    backupCycle: "60 phút",
    enablePush: true,
    enableEmail: false,
    enableSms: false,
    enableDemoMode: false,
    memo: "",
    maintenanceNote: "",
  });

  useEffect(() => {
    async function load() {
      const response = await http.get("/admin/settings");
      const payload = response.data || {};
      setData(payload);

      const operational = payload.operational || payload.settings || payload.booking || {};
      const environment = payload.environment || payload.channels || payload.integrations || {};

      setOpsForm((prev) => ({
        ...prev,
        platformFee: String(operational.platformFee ?? operational.platform_fee ?? prev.platformFee),
        vatPercent: String(operational.vatPercent ?? operational.vat_rate ?? prev.vatPercent),
        depositPercent: String(operational.depositPercent ?? operational.deposit_rate ?? prev.depositPercent),
        depositMin: String(operational.depositMin ?? operational.deposit_min ?? prev.depositMin),
        cancelWindowHours: String(
          operational.cancelWindowHours ?? operational.cancellationWindowHours ?? operational.cancellation_window_hours ?? prev.cancelWindowHours
        ),
        bookingLimitPerDay: String(operational.bookingLimitPerDay ?? operational.booking_limit_per_day ?? prev.bookingLimitPerDay),
        paymentMethod: normalise(operational.paymentMethod ?? operational.default_payment_method, prev.paymentMethod),
        brandName: normalise(operational.brandName ?? operational.brand_name, prev.brandName),
        hotline: normalise(operational.hotline, prev.hotline),
        currency: normalise(operational.currency, prev.currency),
        holdName: normalise(operational.holdName ?? operational.businessDisplayName, prev.holdName),
        autoConfirm: toBool(operational.autoConfirm ?? operational.auto_confirm, prev.autoConfirm),
        allowDeposit: toBool(operational.allowDeposit ?? operational.deposit_enabled, prev.allowDeposit),
        allowTransfer: toBool(operational.allowTransfer ?? operational.transfer_enabled, prev.allowTransfer),
        allowCash: toBool(operational.allowCash ?? operational.cash_enabled, prev.allowCash),
        useVnpay: toBool(operational.useVnpay ?? operational.vnpay_enabled, prev.useVnpay),
      }));

      setEnvForm((prev) => ({
        ...prev,
        webhookEmail: normalise(environment.webhookEmail ?? environment.emailWebhook, ""),
        webhookSms: normalise(environment.webhookSms ?? environment.smsWebhook, ""),
        webhookPush: normalise(environment.webhookPush ?? environment.pushWebhook, ""),
        officeWindow: normalise(environment.officeWindow ?? environment.officeHours, prev.officeWindow),
        defaultLanguage: normalise(environment.defaultLanguage ?? environment.language, prev.defaultLanguage),
        backupCycle: normalise(environment.backupCycle ?? environment.backupInterval, prev.backupCycle),
        enablePush: toBool(environment.enablePush ?? environment.push_enabled, prev.enablePush),
        enableEmail: toBool(environment.enableEmail ?? environment.email_enabled, prev.enableEmail),
        enableSms: toBool(environment.enableSms ?? environment.sms_enabled, prev.enableSms),
        enableDemoMode: toBool(environment.enableDemoMode ?? environment.demo_mode, prev.enableDemoMode),
        memo: normalise(environment.memo ?? environment.note, ""),
        maintenanceNote: normalise(environment.maintenanceNote ?? environment.maintenance_note, ""),
      }));
    }
    load();
  }, []);

  const summary = useMemo(() => {
    const info = data?.summary || data?.totals || {};
    return {
      pendingBookings: toNumber(info.pendingBookings ?? data?.pendingBookings ?? 3),
      pendingPayments: toNumber(info.pendingPayments ?? data?.pendingPayments ?? 9),
      unreadNotifications: toNumber(info.unreadNotifications ?? data?.unreadNotifications ?? 16),
      errorSignals: toNumber(info.errorSignals ?? data?.errorSignals ?? 0),
      systemWarnings: toNumber(info.systemWarnings ?? data?.systemWarnings ?? 0),
      activeStores: toNumber(info.activeServices ?? data?.activeServices ?? 14),
    };
  }, [data]);

  const quickActions = useMemo(() => {
    return buildList(data?.quickActions, [
      "Lưu cấu hình",
      "Xuất backup JSON",
      "Đồng bộ cấu hình hệ thống",
      "Đối chiếu ví",
    ]);
  }, [data]);

  const pendingQueue = useMemo(() => mapQueue(data?.pendingBookings || data?.queues?.pendingBookings), [data]);
  const paymentQueue = useMemo(() => mapQueue(data?.paymentQueue || data?.queues?.pendingPayments), [data]);
  const errorMessages = useMemo(() => buildList(data?.errorLogs || data?.queues?.errors || []), [data]);
  const partnerToReview = useMemo(() => buildList(data?.partnerReviews || data?.queues?.partners || []), [data]);
  const maintenanceWindows = useMemo(() => buildList(data?.maintenanceWindows || data?.windows || []), [data]);
  const recentChanges = useMemo(() => buildList(data?.recentChanges || data?.auditLog || []), [data]);

  const healthScore = useMemo(() => {
    let score = 88;
    score -= Math.min(summary.pendingPayments, 10);
    score -= Math.min(summary.errorSignals * 8, 20);
    score -= Math.min(summary.systemWarnings * 5, 15);
    return Math.max(55, Math.min(98, score));
  }, [summary]);

  if (!data) return <LoadingState label="Đang tải dữ liệu cài đặt..." />;

  return (
    <div className="stack-list admin-page-stack admin-settings-premium-page">
      <section className="dashboard-hero dashboard-hero-rich compact-dashboard-hero admin-hero-panel admin-settings-premium-hero">
        <div className="admin-settings-premium-copy">
          <span className="eyebrow">System control center</span>
          <h2>Trung tâm vận hành hệ thống được nâng cấp để nhìn sang, sâu và gần với một bảng điều khiển thật</h2>
          <p>
            Bố cục mới ưu tiên cảm giác điều hành cao cấp: nhìn thấy sức khỏe hệ thống, cấu hình cốt lõi, môi trường mô phỏng,
            hàng đợi cần xử lý và lịch sử thay đổi trong cùng một nhịp giao diện.
          </p>

          <div className="admin-settings-premium-chip-row">
            <span className="admin-settings-premium-chip">Operations</span>
            <span className="admin-settings-premium-chip">Environment</span>
            <span className="admin-settings-premium-chip">Audit & queues</span>
          </div>
        </div>

        <div className="admin-settings-premium-command">
          <div className="admin-settings-premium-command-head">
            <strong>Sức khỏe hệ thống</strong>
            <span>{healthScore}%</span>
          </div>
          <div className="admin-settings-premium-progress">
            <span style={{ width: `${healthScore}%` }}></span>
          </div>
          <div className="admin-settings-premium-command-list">
            {quickActions.map((item, index) => (
              <button key={index} type="button" className={`button ${index === 0 ? "primary" : "secondary"}`}>
                {item}
              </button>
            ))}
          </div>
          <p className="admin-settings-premium-command-note">
            Ưu tiên xử lý hàng đợi thanh toán và các cảnh báo hệ thống trước khi xuất cấu hình hoặc chạy bảo trì.
          </p>
        </div>
      </section>

      <div className="stats-grid admin-kpi-grid admin-settings-premium-stat-grid">
        <StatCard label="Booking chờ xử lý" value={summary.pendingBookings} tone="warning" hint="Cần xác nhận hoặc điều phối tiếp" />
        <StatCard label="Theo dõi thanh toán" value={summary.pendingPayments} tone="warning" hint="Các ca chưa hoàn tất thu phí" />
        <StatCard label="Thông báo chưa đọc" value={summary.unreadNotifications} hint="Cần rà soát inbox / push / email" />
        <StatCard label="Lỗi vận hành" value={summary.errorSignals} tone="danger" hint="Sự cố đang mở hoặc cần rollback" />
        <StatCard label="Cảnh báo hệ thống" value={summary.systemWarnings} tone="danger" hint="JWT, origin, backup, môi trường..." />
        <StatCard label="Cửa hàng hoạt động" value={summary.activeStores} tone="success" hint="Đang phát sinh vận hành trong kỳ" />
      </div>

      <section className="admin-settings-premium-tabs">
        <button type="button" className={`button ${activePanel === "operations" ? "primary" : "secondary"}`} onClick={() => setActivePanel("operations")}>Cấu hình vận hành</button>
        <button type="button" className={`button ${activePanel === "environment" ? "primary" : "secondary"}`} onClick={() => setActivePanel("environment")}>Môi trường mô phỏng</button>
        <button type="button" className={`button ${activePanel === "queues" ? "primary" : "secondary"}`} onClick={() => setActivePanel("queues")}>Hàng đợi xử lý</button>
        <button type="button" className={`button ${activePanel === "audit" ? "primary" : "secondary"}`} onClick={() => setActivePanel("audit")}>Nhật ký thay đổi</button>
      </section>

      {activePanel === "operations" && (
        <section className="admin-settings-premium-grid">
          <section className="card admin-settings-premium-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Booking & thanh toán</span>
                <h3>Thiết lập vận hành thực tế</h3>
              </div>
            </div>

            <div className="admin-settings-premium-form-grid">
              <label>
                Phí nền tảng (%)
                <input value={opsForm.platformFee} onChange={(e) => setOpsForm((p) => ({ ...p, platformFee: e.target.value }))} />
              </label>
              <label>
                VAT (%)
                <input value={opsForm.vatPercent} onChange={(e) => setOpsForm((p) => ({ ...p, vatPercent: e.target.value }))} />
              </label>
              <label>
                Tỷ lệ đặt cọc (%)
                <input value={opsForm.depositPercent} onChange={(e) => setOpsForm((p) => ({ ...p, depositPercent: e.target.value }))} />
              </label>
              <label>
                Đặt cọc tối thiểu
                <input value={opsForm.depositMin} onChange={(e) => setOpsForm((p) => ({ ...p, depositMin: e.target.value }))} />
              </label>
              <label>
                Cửa sổ hủy miễn phí (giờ)
                <input value={opsForm.cancelWindowHours} onChange={(e) => setOpsForm((p) => ({ ...p, cancelWindowHours: e.target.value }))} />
              </label>
              <label>
                Booking tối đa / ngày
                <input value={opsForm.bookingLimitPerDay} onChange={(e) => setOpsForm((p) => ({ ...p, bookingLimitPerDay: e.target.value }))} />
              </label>
              <label>
                Phương thức mặc định
                <select value={opsForm.paymentMethod} onChange={(e) => setOpsForm((p) => ({ ...p, paymentMethod: e.target.value }))}>
                  <option>Chuyển khoản</option>
                  <option>Tiền mặt</option>
                  <option>Ví điện tử</option>
                </select>
              </label>
              <label>
                Tên hiển thị hệ thống
                <input value={opsForm.brandName} onChange={(e) => setOpsForm((p) => ({ ...p, brandName: e.target.value }))} />
              </label>
              <label>
                Hotline
                <input value={opsForm.hotline} onChange={(e) => setOpsForm((p) => ({ ...p, hotline: e.target.value }))} />
              </label>
              <label>
                Loại tiền
                <input value={opsForm.currency} onChange={(e) => setOpsForm((p) => ({ ...p, currency: e.target.value }))} />
              </label>
              <label className="full">
                Chi nhánh hiển thị
                <input value={opsForm.holdName} onChange={(e) => setOpsForm((p) => ({ ...p, holdName: e.target.value }))} />
              </label>
            </div>

            <div className="admin-settings-premium-toggle-grid">
              <label className="admin-settings-premium-toggle">
                <input type="checkbox" checked={opsForm.allowDeposit} onChange={(e) => setOpsForm((p) => ({ ...p, allowDeposit: e.target.checked }))} />
                <span>Bắt buộc đặt cọc</span>
              </label>
              <label className="admin-settings-premium-toggle">
                <input type="checkbox" checked={opsForm.autoConfirm} onChange={(e) => setOpsForm((p) => ({ ...p, autoConfirm: e.target.checked }))} />
                <span>Tự xác nhận booking</span>
              </label>
              <label className="admin-settings-premium-toggle">
                <input type="checkbox" checked={opsForm.allowTransfer} onChange={(e) => setOpsForm((p) => ({ ...p, allowTransfer: e.target.checked }))} />
                <span>Cho phép chuyển khoản</span>
              </label>
              <label className="admin-settings-premium-toggle">
                <input type="checkbox" checked={opsForm.allowCash} onChange={(e) => setOpsForm((p) => ({ ...p, allowCash: e.target.checked }))} />
                <span>Cho phép tiền mặt</span>
              </label>
              <label className="admin-settings-premium-toggle">
                <input type="checkbox" checked={opsForm.useVnpay} onChange={(e) => setOpsForm((p) => ({ ...p, useVnpay: e.target.checked }))} />
                <span>Bật VNPay</span>
              </label>
            </div>

            <div className="admin-settings-premium-footer-actions">
              <button type="button" className="button primary">Lưu cấu hình vận hành</button>
              <button type="button" className="button secondary">Khôi phục giá trị gợi ý</button>
            </div>
          </section>

          <section className="card admin-settings-premium-card admin-settings-premium-highlight-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Tóm tắt cấu hình</span>
                <h3>Ảnh chụp nhanh các thông số chính</h3>
              </div>
            </div>

            <div className="admin-settings-premium-highlight-list">
              <article>
                <span>Doanh thu giữ lại</span>
                <strong>{opsForm.platformFee}%</strong>
              </article>
              <article>
                <span>Đặt cọc mặc định</span>
                <strong>{opsForm.depositPercent}%</strong>
              </article>
              <article>
                <span>Đặt cọc tối thiểu</span>
                <strong>{formatCurrency(opsForm.depositMin)}</strong>
              </article>
              <article>
                <span>Chính sách hủy</span>
                <strong>{opsForm.cancelWindowHours} giờ</strong>
              </article>
              <article>
                <span>Phương thức mặc định</span>
                <strong>{opsForm.paymentMethod}</strong>
              </article>
              <article>
                <span>Trạng thái cọc</span>
                <strong>{opsForm.allowDeposit ? "Bật" : "Tắt"}</strong>
              </article>
            </div>
          </section>
        </section>
      )}

      {activePanel === "environment" && (
        <section className="admin-settings-premium-grid">
          <section className="card admin-settings-premium-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Environment</span>
                <h3>Kênh gọi và mô phỏng hệ thống</h3>
              </div>
            </div>

            <div className="admin-settings-premium-form-grid">
              <label>
                Webhook email
                <input value={envForm.webhookEmail} onChange={(e) => setEnvForm((p) => ({ ...p, webhookEmail: e.target.value }))} placeholder="https://..." />
              </label>
              <label>
                Webhook SMS
                <input value={envForm.webhookSms} onChange={(e) => setEnvForm((p) => ({ ...p, webhookSms: e.target.value }))} placeholder="https://..." />
              </label>
              <label>
                Webhook push
                <input value={envForm.webhookPush} onChange={(e) => setEnvForm((p) => ({ ...p, webhookPush: e.target.value }))} placeholder="https://..." />
              </label>
              <label>
                Cửa sổ điều phối
                <input value={envForm.officeWindow} onChange={(e) => setEnvForm((p) => ({ ...p, officeWindow: e.target.value }))} />
              </label>
              <label>
                Ngôn ngữ mặc định
                <input value={envForm.defaultLanguage} onChange={(e) => setEnvForm((p) => ({ ...p, defaultLanguage: e.target.value }))} />
              </label>
              <label>
                Chu kỳ backup
                <input value={envForm.backupCycle} onChange={(e) => setEnvForm((p) => ({ ...p, backupCycle: e.target.value }))} />
              </label>
            </div>

            <div className="admin-settings-premium-toggle-grid">
              <label className="admin-settings-premium-toggle">
                <input type="checkbox" checked={envForm.enablePush} onChange={(e) => setEnvForm((p) => ({ ...p, enablePush: e.target.checked }))} />
                <span>Bật push</span>
              </label>
              <label className="admin-settings-premium-toggle">
                <input type="checkbox" checked={envForm.enableEmail} onChange={(e) => setEnvForm((p) => ({ ...p, enableEmail: e.target.checked }))} />
                <span>Bật email</span>
              </label>
              <label className="admin-settings-premium-toggle">
                <input type="checkbox" checked={envForm.enableSms} onChange={(e) => setEnvForm((p) => ({ ...p, enableSms: e.target.checked }))} />
                <span>Bật SMS</span>
              </label>
              <label className="admin-settings-premium-toggle">
                <input type="checkbox" checked={envForm.enableDemoMode} onChange={(e) => setEnvForm((p) => ({ ...p, enableDemoMode: e.target.checked }))} />
                <span>Chế độ thử nghiệm</span>
              </label>
            </div>

            <label className="admin-settings-premium-textarea">
              Ghi chú thông báo
              <textarea value={envForm.memo} onChange={(e) => setEnvForm((p) => ({ ...p, memo: e.target.value }))} placeholder="Kiểm tra luồng test và vận hành..." />
            </label>

            <label className="admin-settings-premium-textarea">
              Ghi chú bảo trì
              <textarea value={envForm.maintenanceNote} onChange={(e) => setEnvForm((p) => ({ ...p, maintenanceNote: e.target.value }))} placeholder="Ghi lại thay đổi phiên bản hoặc kế hoạch bảo trì..." />
            </label>

            <div className="admin-settings-premium-footer-actions">
              <button type="button" className="button primary">Ghi nhớ cấu hình hiện tại</button>
              <button type="button" className="button secondary">Xuất backup JSON</button>
            </div>
          </section>

          <section className="card admin-settings-premium-card admin-settings-premium-highlight-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Runtime snapshot</span>
                <h3>Tín hiệu môi trường</h3>
              </div>
            </div>

            <div className="admin-settings-premium-highlight-list">
              <article>
                <span>Email channel</span>
                <strong>{envForm.enableEmail ? "Bật" : "Tắt"}</strong>
              </article>
              <article>
                <span>Push channel</span>
                <strong>{envForm.enablePush ? "Bật" : "Tắt"}</strong>
              </article>
              <article>
                <span>SMS channel</span>
                <strong>{envForm.enableSms ? "Bật" : "Tắt"}</strong>
              </article>
              <article>
                <span>Chế độ thử nghiệm</span>
                <strong>{envForm.enableDemoMode ? "Bật" : "Tắt"}</strong>
              </article>
              <article>
                <span>Backup cycle</span>
                <strong>{envForm.backupCycle}</strong>
              </article>
              <article>
                <span>Language</span>
                <strong>{envForm.defaultLanguage}</strong>
              </article>
            </div>
          </section>
        </section>
      )}

      {activePanel === "queues" && (
        <section className="admin-settings-premium-queues">
          <section className="card admin-settings-premium-queue-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Hàng đợi vận hành</span>
                <h3>Booking chờ xử lý</h3>
              </div>
            </div>
            <div className="admin-settings-premium-queue-list">
              {pendingQueue.length ? pendingQueue.map((item) => (
                <article key={item.id} className="admin-settings-premium-queue-item">
                  <div>
                    <h4>{item.title}</h4>
                    <p>{normalise(item.subtitle, "Không có mô tả phụ")}</p>
                  </div>
                  <span className={`status-badge ${getStatusTone(item.status)}`}>{item.status}</span>
                </article>
              )) : <div className="empty-state small">Không có booking chờ xử lý.</div>}
            </div>
          </section>

          <section className="card admin-settings-premium-queue-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Hàng đợi vận hành</span>
                <h3>Theo dõi thanh toán</h3>
              </div>
            </div>
            <div className="admin-settings-premium-queue-list">
              {paymentQueue.length ? paymentQueue.map((item) => (
                <article key={item.id} className="admin-settings-premium-queue-item">
                  <div>
                    <h4>{item.title}</h4>
                    <p>{normalise(item.subtitle, "Không có mô tả phụ")}</p>
                  </div>
                  <span className={`status-badge ${getStatusTone(item.status)}`}>{item.status}</span>
                </article>
              )) : <div className="empty-state small">Không có giao dịch cần theo dõi.</div>}
            </div>
          </section>

          <section className="card admin-settings-premium-queue-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Hàng đợi vận hành</span>
                <h3>Thông báo lỗi</h3>
              </div>
            </div>
            <div className="admin-settings-premium-note-list">
              {errorMessages.length ? errorMessages.map((item, index) => (
                <article key={index} className="admin-settings-premium-note-item">
                  <strong>{normalise(item?.title || item?.name || `Lỗi #${index + 1}`)}</strong>
                  <p>{normalise(item?.message || item?.detail, "Không có delivery lỗi mới.")}</p>
                </article>
              )) : <div className="empty-state small">Không có delivery lỗi mới.</div>}
            </div>
          </section>

          <section className="card admin-settings-premium-queue-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Hàng đợi vận hành</span>
                <h3>Đối tác cần hoàn thiện</h3>
              </div>
            </div>
            <div className="admin-settings-premium-note-list">
              {partnerToReview.length ? partnerToReview.map((item, index) => (
                <article key={index} className="admin-settings-premium-note-item">
                  <strong>{normalise(item?.name || item?.title, `Đối tác #${index + 1}`)}</strong>
                  <p>{normalise(item?.message || item?.detail, "Hiện chưa có đối tác cần chú ý.")}</p>
                </article>
              )) : <div className="empty-state small">Hiện chưa có đối tác cần chú ý.</div>}
            </div>
          </section>
        </section>
      )}

      {activePanel === "audit" && (
        <section className="admin-settings-premium-bottom">
          <section className="card admin-settings-premium-bottom-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Lịch bảo trì & sao lưu</span>
                <h3>Slot tạm thời đang chiếm dụng</h3>
              </div>
            </div>
            <div className="admin-settings-premium-note-list">
              {maintenanceWindows.length ? maintenanceWindows.map((item, index) => (
                <article key={index} className="admin-settings-premium-note-item">
                  <strong>{normalise(item?.title || item?.name, `Lịch #${index + 1}`)}</strong>
                  <p>{normalise(item?.message || item?.detail, "Không có slot tạm thời đang dùng.")}</p>
                </article>
              )) : <div className="empty-state small">Không có slot tạm thời đang chiếm dụng.</div>}
            </div>
          </section>

          <section className="card admin-settings-premium-bottom-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Lần cập nhật cuối</span>
                <h3>Lần thay đổi và thao tác gần đây</h3>
              </div>
            </div>
            <div className="admin-settings-premium-audit-list">
              {recentChanges.length ? recentChanges.map((item, index) => (
                <article key={index} className="admin-settings-premium-audit-item">
                  <div>
                    <strong>{normalise(item?.title || item?.action, `Thay đổi #${index + 1}`)}</strong>
                    <p>{normalise(item?.message || item?.detail, "Không có mô tả")}</p>
                  </div>
                  <span>{item?.time || item?.created_at ? formatDate(item.time || item.created_at) : "Hệ thống"}</span>
                </article>
              )) : <div className="empty-state small">Chưa có lịch sử thay đổi gần đây.</div>}
            </div>
          </section>
        </section>
      )}
    </div>
  );
}
