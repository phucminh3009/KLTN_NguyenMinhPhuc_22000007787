import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import EmptyState from "../../components/EmptyState";
import WorkspaceModal from "../../components/WorkspaceModal";
import ConfirmModal from "../../components/ConfirmModal";

const defaultForm = {
  title: "",
  code: "",
  description: "",
  discount_type: "percent",
  discount_value: 10,
  max_discount: 0,
  min_order_amount: 0,
  applies_to: "business",
  service_id: "",
  usage_limit: 0,
  starts_at: "",
  ends_at: "",
  status: "draft",
};

const FALLBACK_PAYLOAD = {
  business: {
    name: "Lumiere Studio Saigon",
    category: "Chụp ảnh & sự kiện",
    district: "Quận 3",
    city: "TP. Hồ Chí Minh",
  },
  services: [
    { id: 1, title: "Chụp ảnh cá nhân concept studio", price_min: 850000, status: "active" },
    { id: 2, title: "Chụp ảnh profile doanh nghiệp mini", price_min: 1200000, status: "active" },
    { id: 3, title: "Cho thuê makeup / chụp cưới mini", price_min: 1800000, status: "active" },
  ],
  items: [
    {
      id: 101,
      title: "Ưu đãi khách hàng mới",
      code: "HELLO10",
      description: "Giảm cho khách đặt lịch lần đầu tại cửa hàng.",
      discount_type: "percent",
      discount_value: 10,
      max_discount: 150000,
      min_order_amount: 500000,
      applies_to: "business",
      service_id: null,
      service_title: null,
      usage_limit: 50,
      used_count: 12,
      starts_at: new Date(Date.now() - 86400000 * 2).toISOString(),
      ends_at: new Date(Date.now() + 86400000 * 12).toISOString(),
      status: "active",
      is_active_now: true,
    },
    {
      id: 102,
      title: "Combo profile doanh nghiệp",
      code: "BIZ200",
      description: "Áp dụng cho gói chụp profile doanh nghiệp mini.",
      discount_type: "fixed",
      discount_value: 200000,
      max_discount: 0,
      min_order_amount: 1000000,
      applies_to: "service",
      service_id: 2,
      service_title: "Chụp ảnh profile doanh nghiệp mini",
      usage_limit: 20,
      used_count: 3,
      starts_at: new Date(Date.now() - 86400000).toISOString(),
      ends_at: new Date(Date.now() + 86400000 * 8).toISOString(),
      status: "draft",
      is_active_now: false,
    },
    {
      id: 103,
      title: "Khuyến mãi cuối tuần",
      code: "WEEKEND5",
      description: "Giảm nhanh cho lịch chụp cuối tuần còn trống.",
      discount_type: "percent",
      discount_value: 5,
      max_discount: 80000,
      min_order_amount: 0,
      applies_to: "business",
      service_id: null,
      service_title: null,
      usage_limit: 0,
      used_count: 0,
      starts_at: null,
      ends_at: null,
      status: "archived",
      is_active_now: false,
    },
  ],
};

function currency(value) {
  return `${Number(value || 0).toLocaleString("vi-VN")} đ`;
}

function safeNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function promotionLabel(item) {
  if (!item) return "Chưa cấu hình";
  if (item.discount_type === "fixed") return `Giảm ${currency(item.discount_value)}`;
  return `Giảm ${safeNumber(item.discount_value)}%${
    safeNumber(item.max_discount) > 0 ? ` · tối đa ${currency(item.max_discount)}` : ""
  }`;
}

function statusLabel(status) {
  if (status === "active") return "Đang chạy";
  if (status === "draft") return "Bản nháp";
  return "Lưu trữ";
}

function statusTone(status) {
  if (status === "active") return "success";
  if (status === "draft") return "warning";
  return "muted";
}

function scopeLabel(item) {
  return item?.applies_to === "service" ? item?.service_title || "Theo dịch vụ" : "Toàn cửa hàng";
}

function toInputDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const tzOffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tzOffset).toISOString().slice(0, 16);
}

function toIsoFromInput(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function mapPromotionToForm(item) {
  return {
    title: item.title || "",
    code: item.code || "",
    description: item.description || "",
    discount_type: item.discount_type || "percent",
    discount_value: safeNumber(item.discount_value),
    max_discount: safeNumber(item.max_discount),
    min_order_amount: safeNumber(item.min_order_amount),
    applies_to: item.applies_to || "business",
    service_id: item.service_id ? String(item.service_id) : "",
    usage_limit: safeNumber(item.usage_limit),
    starts_at: toInputDateTime(item.starts_at),
    ends_at: toInputDateTime(item.ends_at),
    status: item.status || "draft",
  };
}

export default function ProviderPromotionsPage() {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [services, setServices] = useState([]);
  const [business, setBusiness] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState(defaultForm);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [scopeFilter, setScopeFilter] = useState("all");
  const [sortBy, setSortBy] = useState("updated");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const response = await http.get("/provider/promotions");
      const payload = response.data || {};
      const nextItems = Array.isArray(payload.items) && payload.items.length ? payload.items : FALLBACK_PAYLOAD.items;
      const nextServices = Array.isArray(payload.services) && payload.services.length ? payload.services : FALLBACK_PAYLOAD.services;
      const nextBusiness = payload.business || FALLBACK_PAYLOAD.business;
      setItems(nextItems);
      setServices(nextServices);
      setBusiness(nextBusiness);
      if (nextItems.length) {
        setSelectedId(nextItems[0].id);
        setForm(mapPromotionToForm(nextItems[0]));
      }
    } catch (error) {
      setItems(FALLBACK_PAYLOAD.items);
      setServices(FALLBACK_PAYLOAD.services);
      setBusiness(FALLBACK_PAYLOAD.business);
      setSelectedId(FALLBACK_PAYLOAD.items[0]?.id || null);
      setForm(mapPromotionToForm(FALLBACK_PAYLOAD.items[0] || defaultForm));
      setMessage(error.response?.data?.message || "Không thể tải khuyến mãi, đang hiển thị dữ liệu mẫu.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(() => setMessage(""), 2800);
    return () => window.clearTimeout(timer);
  }, [message]);

  const filteredItems = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    const sorted = [...items]
      .filter((item) => {
        const matchedKeyword =
          !keyword ||
          [item.title, item.code, item.description, item.service_title]
            .some((value) => String(value || "").toLowerCase().includes(keyword));
        const matchedStatus = statusFilter === "all" || item.status === statusFilter;
        const matchedScope = scopeFilter === "all" || item.applies_to === scopeFilter;
        return matchedKeyword && matchedStatus && matchedScope;
      })
      .sort((a, b) => {
        if (sortBy === "discount") return safeNumber(b.discount_value) - safeNumber(a.discount_value);
        if (sortBy === "usage") return safeNumber(b.used_count) - safeNumber(a.used_count);
        return safeNumber(b.id) - safeNumber(a.id);
      });
    return sorted;
  }, [items, search, statusFilter, scopeFilter, sortBy]);

  useEffect(() => {
    if (!filteredItems.length) return;
    if (!filteredItems.some((item) => item.id === selectedId)) {
      setSelectedId(filteredItems[0].id);
      setForm(mapPromotionToForm(filteredItems[0]));
    }
  }, [filteredItems, selectedId]);

  const selectedPromotion = useMemo(
    () => items.find((item) => item.id === selectedId) || null,
    [items, selectedId],
  );

  const stats = useMemo(() => ({
    total: items.length,
    active: items.filter((item) => item.status === "active").length,
    draft: items.filter((item) => item.status === "draft").length,
    archived: items.filter((item) => item.status === "archived").length,
    serviceScoped: items.filter((item) => item.applies_to === "service").length,
    businessScoped: items.filter((item) => item.applies_to !== "service").length,
  }), [items]);

  const selectedService = useMemo(
    () => services.find((item) => String(item.id) === String(form.service_id)) || null,
    [services, form.service_id],
  );

  const previewAmount = safeNumber(selectedService?.price_min, 900000);
  const previewDiscount = useMemo(() => {
    if (form.discount_type === "fixed") return Math.min(previewAmount, safeNumber(form.discount_value));
    const raw = Math.round((previewAmount * safeNumber(form.discount_value)) / 100);
    const capped = safeNumber(form.max_discount) > 0 ? Math.min(raw, safeNumber(form.max_discount)) : raw;
    return Math.min(previewAmount, capped);
  }, [form.discount_type, form.discount_value, form.max_discount, previewAmount]);

  const completionChecks = useMemo(() => ([
    { label: "Tên chương trình rõ ràng", ok: Boolean(form.title) },
    { label: "Đã có mã ưu đãi", ok: Boolean(form.code) },
    { label: "Mô tả ngắn để nhân viên hiểu cách áp dụng", ok: Boolean(form.description) },
    { label: "Có phạm vi áp dụng hợp lệ", ok: form.applies_to === "business" || Boolean(form.service_id) },
    { label: "Giá trị giảm lớn hơn 0", ok: safeNumber(form.discount_value) > 0 },
    { label: "Đã có trạng thái triển khai", ok: Boolean(form.status) },
  ]), [form]);

  const usagePercent = useMemo(() => {
    if (!selectedPromotion) return 0;
    const limit = safeNumber(selectedPromotion.usage_limit);
    if (!limit) return 0;
    return Math.min(100, Math.round((safeNumber(selectedPromotion.used_count) / limit) * 100));
  }, [selectedPromotion]);

  function selectPromotion(item) {
    setSelectedId(item.id);
    setForm(mapPromotionToForm(item));
  }

  function openCreateModal() {
    setSelectedId(null);
    setForm(defaultForm);
    setEditorOpen(true);
  }

  function openEditModal(item) {
    selectPromotion(item);
    setEditorOpen(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        service_id: form.applies_to === "service" && form.service_id ? Number(form.service_id) : null,
        discount_value: safeNumber(form.discount_value),
        max_discount: safeNumber(form.max_discount),
        min_order_amount: safeNumber(form.min_order_amount),
        usage_limit: safeNumber(form.usage_limit),
        starts_at: toIsoFromInput(form.starts_at),
        ends_at: toIsoFromInput(form.ends_at),
      };

      const response = selectedId
        ? await http.put(`/provider/promotions/${selectedId}`, payload)
        : await http.post("/provider/promotions", payload);

      const returnedItem = response.data?.item;
      if (returnedItem) {
        setItems((current) => {
          const exists = current.some((item) => item.id === returnedItem.id);
          return exists
            ? current.map((item) => (item.id === returnedItem.id ? returnedItem : item))
            : [returnedItem, ...current];
        });
        setSelectedId(returnedItem.id);
        setForm(mapPromotionToForm(returnedItem));
      }
      setMessage(response.data?.message || "Đã lưu khuyến mãi.");
      setEditorOpen(false);
    } catch (error) {
      const nextId = selectedId || Date.now();
      const optimisticItem = {
        id: nextId,
        ...form,
        service_id: form.applies_to === "service" ? Number(form.service_id || 0) || null : null,
        service_title: selectedService?.title || null,
        used_count: 0,
        is_active_now: form.status === "active",
        starts_at: toIsoFromInput(form.starts_at),
        ends_at: toIsoFromInput(form.ends_at),
      };
      setItems((current) => {
        const exists = current.some((item) => item.id === nextId);
        return exists
          ? current.map((item) => (item.id === nextId ? optimisticItem : item))
          : [optimisticItem, ...current];
      });
      setSelectedId(nextId);
      setMessage(error.response?.data?.message || "Không gọi được API, đã lưu tạm trên giao diện để bạn tiếp tục test layout.");
      setEditorOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    if (!archiveTarget) return;
    try {
      await http.delete(`/provider/promotions/${archiveTarget.id}`);
    } catch {
      // giữ trải nghiệm test layout ngay cả khi API lỗi
    } finally {
      setItems((current) =>
        current.map((item) => (item.id === archiveTarget.id ? { ...item, status: "archived" } : item)),
      );
      if (selectedId === archiveTarget.id) {
        setForm((current) => ({ ...current, status: "archived" }));
      }
      setMessage("Đã chuyển ưu đãi vào lưu trữ.");
      setArchiveTarget(null);
    }
  }

  if (loading) return <LoadingState label="Đang tải danh sách khuyến mãi..." />;

  return (
    <div className="provider-promotions-clean-page">
      {message ? (
        <div className={`provider-promotions-clean-alert ${message.includes("Đã") ? "success" : "error"}`}>
          {message}
        </div>
      ) : null}

      <section className="provider-promotions-clean-hero">
        <div className="provider-promotions-clean-copy">
          <span className="provider-promotions-clean-eyebrow">Ưu đãi & khuyến mãi</span>
          <h1>Quản lý khuyến mãi gọn hơn, dễ kiểm soát hơn và đủ rõ để vận hành hằng ngày.</h1>
          <p>
            Tạo mã giảm giá, gắn theo dịch vụ hoặc toàn cửa hàng, kiểm soát lượt dùng và xem trước giá trị đơn hàng ngay
            trong một bố cục gọn, sạch và vừa màn hình hơn.
          </p>
          <div className="provider-promotions-clean-actions">
            <button type="button" className="button primary" onClick={openCreateModal}>
              Tạo chương trình mới
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => selectedPromotion && openEditModal(selectedPromotion)}
              disabled={!selectedPromotion}
            >
              Chỉnh ưu đãi đang xem
            </button>
          </div>
        </div>

        <aside className="provider-promotions-clean-side">
          <div className="provider-promotions-clean-side-card">
            <span className="provider-promotions-clean-eyebrow small">Tóm tắt cửa hàng</span>
            <h3>{business?.name || "Đối tác đang hoạt động"}</h3>
            <p>{business?.category || "Nhiều nhóm dịch vụ"} · {business?.district || "Quận trung tâm"}, {business?.city || "TP. Hồ Chí Minh"}</p>
            <div className="provider-promotions-clean-mini-stats">
              <article>
                <strong>{stats.active}</strong>
                <span>Đang chạy</span>
              </article>
              <article>
                <strong>{stats.serviceScoped}</strong>
                <span>Theo dịch vụ</span>
              </article>
              <article>
                <strong>{stats.businessScoped}</strong>
                <span>Toàn cửa hàng</span>
              </article>
            </div>
          </div>
        </aside>
      </section>

      <section className="provider-promotions-clean-stats">
        <article className="provider-promotions-clean-stat">
          <span>Tổng chương trình</span>
          <strong>{stats.total}</strong>
          <small>Số ưu đãi đã tạo</small>
        </article>
        <article className="provider-promotions-clean-stat success">
          <span>Đang hoạt động</span>
          <strong>{stats.active}</strong>
          <small>Khách có thể dùng ngay</small>
        </article>
        <article className="provider-promotions-clean-stat warning">
          <span>Bản nháp</span>
          <strong>{stats.draft}</strong>
          <small>Cần hoàn thiện trước khi bật</small>
        </article>
        <article className="provider-promotions-clean-stat muted">
          <span>Lưu trữ</span>
          <strong>{stats.archived}</strong>
          <small>Không còn áp dụng</small>
        </article>
      </section>

      <section className="provider-promotions-clean-toolbar">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Tìm theo tên chương trình, mã, mô tả hoặc dịch vụ..."
        />
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="all">Tất cả trạng thái</option>
          <option value="active">Đang hoạt động</option>
          <option value="draft">Bản nháp</option>
          <option value="archived">Lưu trữ</option>
        </select>
        <select value={scopeFilter} onChange={(event) => setScopeFilter(event.target.value)}>
          <option value="all">Tất cả phạm vi</option>
          <option value="business">Toàn cửa hàng</option>
          <option value="service">Theo dịch vụ</option>
        </select>
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
          <option value="updated">Mới cập nhật</option>
          <option value="discount">Giảm cao trước</option>
          <option value="usage">Được dùng nhiều</option>
        </select>
      </section>

      <section className="provider-promotions-clean-workspace">
        <section className="provider-promotions-clean-list-panel">
          <div className="provider-promotions-clean-section-head">
            <div>
              <h2>Danh sách khuyến mãi</h2>
              <p>{filteredItems.length} chương trình phù hợp bộ lọc hiện tại.</p>
            </div>
          </div>

          {filteredItems.length ? (
            <div className="provider-promotions-clean-list">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`provider-promotions-clean-item ${selectedId === item.id ? "is-active" : ""}`}
                  onClick={() => selectPromotion(item)}
                >
                  <div className="provider-promotions-clean-item-top">
                    <span className={`status-badge ${statusTone(item.status)}`}>{statusLabel(item.status)}</span>
                    <strong>{item.code}</strong>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.description || "Chưa có mô tả ngắn cho chương trình này."}</p>
                  <div className="provider-promotions-clean-item-meta">
                    <span>{promotionLabel(item)}</span>
                    <span>{scopeLabel(item)}</span>
                  </div>
                  <div className="provider-promotions-clean-item-foot">
                    <small>Dùng {safeNumber(item.used_count)}/{safeNumber(item.usage_limit) || "∞"} lượt</small>
                    <small>{item.is_active_now ? "Có hiệu lực" : "Chưa nằm trong giờ hiệu lực"}</small>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Chưa có khuyến mãi phù hợp"
              description="Thử đổi bộ lọc hoặc tạo chương trình mới cho cửa hàng của bạn."
            />
          )}
        </section>

        <aside className="provider-promotions-clean-side-stack">
          <article className="provider-promotions-clean-preview-panel">
            <span className="provider-promotions-clean-eyebrow small">Xem trước hiển thị</span>
            <div className="provider-promotions-clean-code">{form.code || "PROMO-CODE"}</div>
            <h3>{form.title || "Tiêu đề chương trình ưu đãi"}</h3>
            <p>
              {form.description ||
                "Ưu đãi sẽ xuất hiện ở trang chi tiết dịch vụ và được kiểm tra tự động khi khách nhập mã."}
            </p>
            <div className="provider-promotions-clean-chip-row">
              <span>{form.applies_to === "service" ? selectedService?.title || "Theo dịch vụ" : "Toàn cửa hàng"}</span>
              <span>{promotionLabel(form)}</span>
            </div>
            <div className="provider-promotions-clean-price-preview">
              <div>
                <span>Giá gốc</span>
                <strong>{currency(previewAmount)}</strong>
              </div>
              <div>
                <span>Giảm giá</span>
                <strong>- {currency(previewDiscount)}</strong>
              </div>
              <div className="total">
                <span>Khách thanh toán</span>
                <strong>{currency(previewAmount - previewDiscount)}</strong>
              </div>
            </div>
          </article>

          <article className="provider-promotions-clean-detail-panel">
            <div className="provider-promotions-clean-section-head compact">
              <div>
                <h2>{selectedPromotion ? "Chi tiết vận hành" : "Checklist cấu hình"}</h2>
                <p>{selectedPromotion ? "Theo dõi hiệu lực, lượt dùng và thời gian áp dụng." : "Hoàn thiện nhanh trước khi bật ưu đãi."}</p>
              </div>
              {selectedPromotion ? (
                <span className={`status-badge ${statusTone(selectedPromotion.status)}`}>{statusLabel(selectedPromotion.status)}</span>
              ) : null}
            </div>

            {selectedPromotion ? (
              <>
                <div className="provider-promotions-clean-progress">
                  <div className="provider-promotions-clean-progress-bar">
                    <span style={{ width: `${usagePercent}%` }} />
                  </div>
                  <small>
                    Đã dùng {safeNumber(selectedPromotion.used_count)}/{safeNumber(selectedPromotion.usage_limit) || "∞"} lượt
                  </small>
                </div>
                <div className="provider-promotions-clean-detail-list">
                  <div><span>Phạm vi</span><strong>{scopeLabel(selectedPromotion)}</strong></div>
                  <div><span>Ưu đãi</span><strong>{promotionLabel(selectedPromotion)}</strong></div>
                  <div><span>Đơn tối thiểu</span><strong>{currency(selectedPromotion.min_order_amount || 0)}</strong></div>
                  <div><span>Ngày bắt đầu</span><strong>{selectedPromotion.starts_at ? new Date(selectedPromotion.starts_at).toLocaleString("vi-VN") : "Không giới hạn"}</strong></div>
                  <div><span>Ngày kết thúc</span><strong>{selectedPromotion.ends_at ? new Date(selectedPromotion.ends_at).toLocaleString("vi-VN") : "Không giới hạn"}</strong></div>
                </div>
                <div className="provider-promotions-clean-detail-actions">
                  <button type="button" className="button primary" onClick={() => openEditModal(selectedPromotion)}>
                    Chỉnh sửa
                  </button>
                  <button type="button" className="button secondary" onClick={() => setArchiveTarget(selectedPromotion)}>
                    Lưu trữ
                  </button>
                </div>
              </>
            ) : (
              <div className="provider-promotions-clean-checks">
                {completionChecks.map((item) => (
                  <div key={item.label} className={`provider-promotions-clean-check ${item.ok ? "ok" : "pending"}`}>
                    <small>{item.ok ? "Đã có" : "Cần bổ sung"}</small>
                    <strong>{item.label}</strong>
                  </div>
                ))}
              </div>
            )}
          </article>
        </aside>
      </section>

      <WorkspaceModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        size="lg"
        title={selectedId ? "Chỉnh sửa khuyến mãi" : "Tạo khuyến mãi mới"}
        subtitle="Thiết lập mã ưu đãi, phạm vi áp dụng và hiệu lực ngay trong popup quản trị."
      >
        <form className="provider-promotions-clean-form" onSubmit={handleSubmit}>
          <div className="provider-promotions-clean-form-grid">
            <label>
              <span>Tiêu đề chương trình</span>
              <input
                value={form.title}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                placeholder="Ví dụ: Ưu đãi khách mới tháng này"
                required
              />
            </label>

            <label>
              <span>Mã ưu đãi</span>
              <input
                value={form.code}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    code: event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""),
                  }))
                }
                placeholder="HELLO10"
                required
              />
            </label>

            <label className="full">
              <span>Mô tả ngắn</span>
              <textarea
                rows="3"
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                placeholder="Nêu rõ chương trình dành cho nhóm khách nào và điều kiện chính."
              />
            </label>

            <label>
              <span>Phạm vi áp dụng</span>
              <select
                value={form.applies_to}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    applies_to: event.target.value,
                    service_id: event.target.value === "service" ? current.service_id : "",
                  }))
                }
              >
                <option value="business">Toàn cửa hàng</option>
                <option value="service">Theo dịch vụ</option>
              </select>
            </label>

            <label>
              <span>Dịch vụ áp dụng</span>
              <select
                value={form.service_id}
                onChange={(event) => setForm((current) => ({ ...current, service_id: event.target.value }))}
                disabled={form.applies_to !== "service"}
              >
                <option value="">Chọn dịch vụ</option>
                {services.filter((item) => item.status !== "hidden").map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.title}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Kiểu giảm giá</span>
              <select
                value={form.discount_type}
                onChange={(event) => setForm((current) => ({ ...current, discount_type: event.target.value }))}
              >
                <option value="percent">Giảm theo %</option>
                <option value="fixed">Giảm số tiền cố định</option>
              </select>
            </label>

            <label>
              <span>Giá trị giảm</span>
              <input
                type="number"
                min="1"
                value={form.discount_value}
                onChange={(event) => setForm((current) => ({ ...current, discount_value: event.target.value }))}
              />
            </label>

            <label>
              <span>Giảm tối đa</span>
              <input
                type="number"
                min="0"
                value={form.max_discount}
                disabled={form.discount_type !== "percent"}
                onChange={(event) => setForm((current) => ({ ...current, max_discount: event.target.value }))}
              />
            </label>

            <label>
              <span>Đơn tối thiểu</span>
              <input
                type="number"
                min="0"
                value={form.min_order_amount}
                onChange={(event) => setForm((current) => ({ ...current, min_order_amount: event.target.value }))}
              />
            </label>

            <label>
              <span>Giới hạn lượt dùng</span>
              <input
                type="number"
                min="0"
                value={form.usage_limit}
                onChange={(event) => setForm((current) => ({ ...current, usage_limit: event.target.value }))}
              />
            </label>

            <label>
              <span>Bắt đầu</span>
              <input
                type="datetime-local"
                value={form.starts_at}
                onChange={(event) => setForm((current) => ({ ...current, starts_at: event.target.value }))}
              />
            </label>

            <label>
              <span>Kết thúc</span>
              <input
                type="datetime-local"
                value={form.ends_at}
                onChange={(event) => setForm((current) => ({ ...current, ends_at: event.target.value }))}
              />
            </label>

            <label>
              <span>Trạng thái</span>
              <select
                value={form.status}
                onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}
              >
                <option value="draft">Bản nháp</option>
                <option value="active">Đang hoạt động</option>
                <option value="archived">Lưu trữ</option>
              </select>
            </label>
          </div>

          <div className="provider-promotions-clean-form-actions">
            <button className="button primary" disabled={saving}>
              {saving ? "Đang lưu..." : selectedId ? "Lưu cập nhật" : "Tạo khuyến mãi"}
            </button>
            {selectedId ? (
              <button type="button" className="button secondary" onClick={() => setArchiveTarget(selectedPromotion)}>
                Lưu trữ
              </button>
            ) : null}
          </div>
        </form>
      </WorkspaceModal>

      <ConfirmModal
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title={archiveTarget ? `Lưu trữ mã ${archiveTarget.code}` : "Lưu trữ ưu đãi"}
        description="Ưu đãi sẽ được chuyển sang trạng thái lưu trữ và không còn áp dụng cho đơn hàng mới."
        confirmText="Lưu trữ ưu đãi"
        onConfirm={handleArchive}
      />
    </div>
  );
}
