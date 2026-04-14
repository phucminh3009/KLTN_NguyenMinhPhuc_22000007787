import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import StatCard from "../../components/StatCard";
import { formatDate, formatStatusLabel } from "../../utils/adminPresentation";

function normalise(value, fallback = "Chưa cập nhật") {
  return String(value || "").trim() || fallback;
}

function toNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function getStatusTone(status) {
  const value = String(status || "").toLowerCase();
  if (["active", "running", "published"].includes(value)) return "success";
  if (["draft", "pending", "scheduled"].includes(value)) return "warning";
  if (["expired", "inactive", "ended"].includes(value)) return "danger";
  return "neutral";
}

function getPromoTypeLabel(item) {
  const raw = String(item?.discount_type || item?.type || "").toLowerCase();
  if (raw.includes("percent")) return "Giảm theo %";
  if (raw.includes("fixed") || raw.includes("amount")) return "Giảm tiền mặt";
  if (raw.includes("bundle")) return "Ưu đãi combo";
  if (raw.includes("gift")) return "Tặng kèm";
  return normalise(item?.type || item?.discount_type, "Ưu đãi");
}

function getScopeLabel(item) {
  if (item?.business_name) return item.business_name;
  if (item?.scope) return item.scope;
  return "Toàn cửa hàng";
}

function formatCurrency(value) {
  const number = toNumber(value, 0);
  return `${number.toLocaleString("vi-VN")} đ`;
}

function formatDiscount(item) {
  const type = String(item?.discount_type || item?.type || "").toLowerCase();
  if (type.includes("percent")) {
    return `Giảm ${toNumber(item?.discount_value || item?.value, 0)}%`;
  }
  return `Giảm ${formatCurrency(item?.discount_value || item?.value || 0)}`;
}

function getPromotionStory(item) {
  return `${normalise(item?.title, "Chương trình")} đang áp dụng cho ${getScopeLabel(item)} với mục tiêu tăng chuyển đổi tại ${normalise(item?.city, "khu vực hiện tại")} và hỗ trợ nhóm dịch vụ ${normalise(item?.service_name, "liên quan")}.`;
}

export default function AdminPromotionsPage() {
  const [items, setItems] = useState(null);
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [scopeFilter, setScopeFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    async function load() {
      const response = await http.get("/admin/promotions");
      setItems(response.data.items || []);
    }
    load();
  }, []);

  const scopes = useMemo(
    () => Array.from(new Set((items || []).map((item) => item.business_name || item.scope).filter(Boolean))),
    [items],
  );

  const rows = useMemo(() => {
    const source = items || [];
    return source
      .filter((item) => {
        const haystack = [
          item?.title,
          item?.code,
          item?.business_name,
          item?.city,
          item?.service_name,
          item?.scope,
        ]
          .join(" ")
          .toLowerCase();

        const matchesKeyword = !keyword || haystack.includes(keyword.toLowerCase());
        const matchesStatus = statusFilter === "all" || String(item?.status || "").toLowerCase() === statusFilter;
        const currentScope = item?.business_name || item?.scope || "";
        const matchesScope = scopeFilter === "all" || currentScope === scopeFilter;

        return matchesKeyword && matchesStatus && matchesScope;
      })
      .sort((a, b) => {
        const aDate = new Date(a?.starts_at || a?.start_date || a?.created_at || 0).getTime();
        const bDate = new Date(b?.starts_at || b?.start_date || b?.created_at || 0).getTime();
        return bDate - aDate;
      });
  }, [items, keyword, statusFilter, scopeFilter]);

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
    const active = source.filter((item) => ["active", "running", "published"].includes(String(item?.status || "").toLowerCase())).length;
    const drafts = source.filter((item) => ["draft", "pending", "scheduled"].includes(String(item?.status || "").toLowerCase())).length;
    const expired = source.filter((item) => ["expired", "inactive", "ended"].includes(String(item?.status || "").toLowerCase())).length;
    const uses = source.reduce((sum, item) => sum + toNumber(item?.used_count || item?.redemptions || 0), 0);
    const limits = source.reduce((sum, item) => sum + toNumber(item?.usage_limit || item?.limit || 0), 0);
    const stores = new Set(source.map((item) => item.business_name || item.scope).filter(Boolean)).size;

    return {
      total: source.length,
      active,
      drafts,
      expired,
      stores,
      uses,
      limits,
    };
  }, [items]);

  const topPrograms = useMemo(() => rows.slice(0, 8), [rows]);

  if (!items) return <LoadingState label="Đang tải danh sách khuyến mãi..." />;

  return (
    <div className="stack-list admin-page-stack admin-promotions-studio-page">
      <section className="dashboard-hero dashboard-hero-rich compact-dashboard-hero admin-hero-panel admin-promotions-studio-hero">
        <div className="admin-promotions-studio-copy">
          <span className="eyebrow">Quản lý ưu đãi và mã giảm giá</span>
          <h2>Theo dõi khuyến mãi theo kiểu workspace thương mại: gọn, đẹp, nhìn rõ cửa hàng và hiệu lực</h2>
          <p>
            Thay vì chỉ liệt kê mã giảm giá, giao diện mới gom chiến dịch, hiệu lực, giới hạn sử dụng và điểm áp dụng
            lên một màn hình rõ nhịp để admin rà soát nhanh tình trạng khuyến mãi theo từng cửa hàng.
          </p>

          <div className="admin-promotions-studio-chip-row">
            <span className="admin-promotions-studio-chip">Mã giảm giá</span>
            <span className="admin-promotions-studio-chip">Hiệu lực</span>
            <span className="admin-promotions-studio-chip">Cửa hàng áp dụng</span>
          </div>
        </div>

        <div className="admin-promotions-studio-focus">
          <div className="admin-promotions-studio-focus-head">
            <strong>Điểm cần chú ý</strong>
            <span className="admin-promotions-studio-pill">{stats.active} chiến dịch đang chạy</span>
          </div>

          <ul className="admin-promotions-studio-focus-list">
            <li>Rà soát các mã sắp hết lượt dùng để tránh trải nghiệm hụt ưu đãi.</li>
            <li>Kiểm tra chương trình hết hạn nhưng còn đang hiển thị trên cửa hàng.</li>
            <li>Theo dõi mã hiệu quả cao để tái dùng cho chiến dịch tiếp theo.</li>
          </ul>
        </div>
      </section>

      <div className="stats-grid admin-kpi-grid admin-promotions-studio-stat-grid">
        <StatCard label="Tổng chương trình" value={stats.total} hint="Toàn bộ mã và ưu đãi trên hệ thống" />
        <StatCard label="Đang hoạt động" value={stats.active} tone="success" hint="Đang chạy trên cửa hàng" />
        <StatCard label="Bản nháp / chờ lên" value={stats.drafts} tone="warning" hint="Cần rà soát trước khi mở" />
        <StatCard label="Đã hết hạn" value={stats.expired} tone="danger" hint="Có thể cần lưu trữ" />
        <StatCard label="Cửa hàng áp dụng" value={stats.stores} hint="Số phạm vi / cửa hàng đang dùng" />
        <StatCard label="Lượt dùng" value={stats.uses} hint={`Trên tổng ${stats.limits || 0} lượt thiết lập`} />
      </div>

      <section className="card admin-promotions-studio-toolbar">
        <div className="admin-promotions-studio-toolbar-grid">
          <label>
            Tìm theo mã, tiêu đề, cửa hàng hoặc dịch vụ
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Ví dụ: HELLO10, salon, ưu đãi quay lại..."
            />
          </label>

          <label>
            Trạng thái
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="draft">Bản nháp</option>
              <option value="expired">Đã hết hạn</option>
              <option value="scheduled">Đã lên lịch</option>
            </select>
          </label>

          <label>
            Phạm vi áp dụng
            <select value={scopeFilter} onChange={(e) => setScopeFilter(e.target.value)}>
              <option value="all">Tất cả phạm vi</option>
              {scopes.map((scope) => (
                <option key={scope} value={scope}>
                  {scope}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="admin-promotions-studio-filter-row">
          <button type="button" className={`button ${statusFilter === "all" ? "primary" : "secondary"} button-small`} onClick={() => setStatusFilter("all")}>Tất cả</button>
          <button type="button" className={`button ${statusFilter === "active" ? "primary" : "secondary"} button-small`} onClick={() => setStatusFilter("active")}>Đang chạy</button>
          <button type="button" className={`button ${statusFilter === "draft" ? "primary" : "secondary"} button-small`} onClick={() => setStatusFilter("draft")}>Bản nháp</button>
          <button type="button" className={`button ${statusFilter === "expired" ? "primary" : "secondary"} button-small`} onClick={() => setStatusFilter("expired")}>Hết hạn</button>
        </div>
      </section>

      <section className="admin-promotions-studio-main">
        <section className="card admin-promotions-studio-list-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Danh sách chương trình</span>
              <h3>Khuyến mãi đang chạy theo từng cửa hàng và nhóm dịch vụ</h3>
            </div>
            <span className="status-badge neutral">{topPrograms.length} mục</span>
          </div>

          {topPrograms.length ? (
            <div className="admin-promotions-studio-list">
              {topPrograms.map((item) => (
                <article
                  key={item.id}
                  className={`admin-promotions-studio-list-item ${item.id === selectedId ? "is-active" : ""}`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <div className="admin-promotions-studio-list-head">
                    <div>
                      <span className={`status-badge ${getStatusTone(item.status)}`}>
                        {formatStatusLabel(item.status)}
                      </span>
                      <h4>{normalise(item.title)}</h4>
                    </div>
                    <span className="admin-promotions-studio-code">{normalise(item.code, "NO-CODE")}</span>
                  </div>

                  <p>{normalise(item.business_name)} · {normalise(item.city, "Chưa có khu vực")}</p>

                  <div className="admin-promotions-studio-list-meta">
                    <span>{formatDiscount(item)}</span>
                    <span>{getPromoTypeLabel(item)}</span>
                    <span>{getScopeLabel(item)}</span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state">Không có chương trình nào khớp bộ lọc hiện tại.</div>
          )}
        </section>

        <section className="card admin-promotions-studio-detail-card">
          {selected ? (
            <>
              <div className="section-heading">
                <div>
                  <span className="eyebrow">Ưu đãi đang xem</span>
                  <h3>{normalise(selected.title)}</h3>
                </div>
                <span className={`status-badge ${getStatusTone(selected.status)}`}>
                  {formatStatusLabel(selected.status)}
                </span>
              </div>

              <p className="admin-promotions-studio-story">{getPromotionStory(selected)}</p>

              <div className="admin-promotions-studio-detail-grid">
                <div className="admin-promotions-studio-detail-panel">
                  <span className="eyebrow">Thông tin mã</span>
                  <ul>
                    <li><strong>Mã ưu đãi:</strong> {normalise(selected.code, "NO-CODE")}</li>
                    <li><strong>Loại:</strong> {getPromoTypeLabel(selected)}</li>
                    <li><strong>Giá trị:</strong> {formatDiscount(selected)}</li>
                    <li><strong>Trạng thái:</strong> {formatStatusLabel(selected.status)}</li>
                  </ul>
                </div>

                <div className="admin-promotions-studio-detail-panel">
                  <span className="eyebrow">Phạm vi áp dụng</span>
                  <ul>
                    <li><strong>Cửa hàng:</strong> {getScopeLabel(selected)}</li>
                    <li><strong>Khu vực:</strong> {normalise(selected.city)}</li>
                    <li><strong>Dịch vụ:</strong> {normalise(selected.service_name, "Toàn cửa hàng")}</li>
                    <li><strong>Điều kiện:</strong> {formatCurrency(selected.minimum_order || 0)}</li>
                  </ul>
                </div>

                <div className="admin-promotions-studio-detail-panel">
                  <span className="eyebrow">Hiệu lực</span>
                  <ul>
                    <li><strong>Bắt đầu:</strong> {formatDate(selected.starts_at || selected.start_date)}</li>
                    <li><strong>Kết thúc:</strong> {formatDate(selected.ends_at || selected.end_date)}</li>
                    <li><strong>Lượt dùng:</strong> {toNumber(selected.used_count || selected.redemptions || 0)}/{toNumber(selected.usage_limit || selected.limit || 0)}</li>
                    <li><strong>Ngày tạo:</strong> {formatDate(selected.created_at)}</li>
                  </ul>
                </div>
              </div>

              <div className="admin-promotions-studio-note-card">
                <span className="eyebrow">Nhận định nhanh</span>
                <ul>
                  <li>Ưu tiên mã có hiệu lực nhưng còn rất ít lượt dùng để tránh đứt mạch bán hàng.</li>
                  <li>Giữ bản nháp cho chiến dịch chưa sẵn nội dung hoặc chưa chốt cửa hàng.</li>
                  <li>Dùng lại nhóm mã thành công cho cửa hàng có tần suất booking tốt.</li>
                </ul>
              </div>

              <div className="admin-promotions-studio-action-row">
                <button type="button" className="button primary">Chỉnh sửa ưu đãi</button>
                <button type="button" className="button secondary">Nhân bản</button>
                <button type="button" className="button secondary">Tạm dừng</button>
                <button type="button" className="button secondary">Lưu trữ</button>
              </div>
            </>
          ) : (
            <div className="empty-state">Chọn một chương trình bên trái để xem chi tiết.</div>
          )}
        </section>
      </section>
    </div>
  );
}
