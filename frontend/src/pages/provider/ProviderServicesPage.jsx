import { useEffect, useMemo, useRef, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import WorkspaceModal from "../../components/WorkspaceModal";
import ConfirmModal from "../../components/ConfirmModal";
import { DEFAULT_IMAGE_PLACEHOLDER, resolveAssetUrl, uploadImageFile } from "../../utils/uploads";

const IMAGE_PLACEHOLDER = DEFAULT_IMAGE_PLACEHOLDER;

const FALLBACK_PAYLOAD = {
  business: {
    name: "Lumiere Studio Saigon",
    category: "Chụp ảnh & sự kiện",
    district: "Quận 3",
    city: "TP. Hồ Chí Minh",
    email: "fitcare@lichhenso.vn",
  },
  lockedCategory: { id: 5, name: "Chụp ảnh & sự kiện" },
  categories: [
    { id: 1, name: "Chụp ảnh & sự kiện" },
    { id: 2, name: "Làm đẹp" },
    { id: 3, name: "Dịch vụ doanh nghiệp" },
  ],
  items: [
    {
      id: 201,
      category_id: 1,
      title: "Chụp ảnh cá nhân concept studio",
      summary: "Buổi chụp cá nhân 60 phút với set up ánh sáng và hậu kỳ cơ bản.",
      description: "Phù hợp khách cần ảnh hồ sơ, lookbook, social profile hoặc concept cá nhân tại studio.",
      duration_minutes: 60,
      price_min: 850000,
      price_max: 1200000,
      location_type: "tai-cua-hang",
      booking_notes: "Khách nên đặt lịch trước ít nhất 24 giờ và gửi concept mong muốn.",
      target_customers: "Khách cá nhân, creator, người cần ảnh portfolio",
      service_area: "Studio tại Quận 3, nhận khách nội thành TP.HCM",
      cover_image_url: "",
      featured: 1,
      status: "active",
      service_meta_json: JSON.stringify({
        profile: "photo-event",
        fields: {
          concept_options: "Chân dung cá nhân, lookbook, social profile",
          deliverables: "15 ảnh chỉnh màu, 5 ảnh retouch",
          shoot_location: "Studio hoặc set up mini tại văn phòng",
        },
      }),
    },
  ],
};

const CATEGORY_PROFILE_FIELDS = {
  beauty: [
    { key: "beauty_focus", label: "Chuyên môn nổi bật", placeholder: "Ví dụ: cắt tóc nam, gội đầu dưỡng sinh, chăm sóc da" },
    { key: "service_style", label: "Phong cách / concept", placeholder: "Ví dụ: nhẹ nhàng, tự nhiên, phục hồi chuyên sâu" },
    { key: "prep_before_service", label: "Khách cần chuẩn bị gì", placeholder: "Ví dụ: gội đầu trước, không makeup đậm, mang mẫu tham khảo" },
  ],
  wellness: [
    { key: "care_focus", label: "Mục tiêu trị liệu / chăm sóc", placeholder: "Ví dụ: giảm căng cơ, thư giãn, phục hồi vận động" },
    { key: "suitable_for", label: "Phù hợp với", placeholder: "Ví dụ: dân văn phòng, mẹ bầu, người cần phục hồi" },
    { key: "aftercare_note", label: "Lưu ý sau dịch vụ", placeholder: "Ví dụ: uống nước, nghỉ ngơi, tái khám sau 7 ngày" },
  ],
  "photo-event": [
    { key: "concept_options", label: "Concept / gói chụp", placeholder: "Ví dụ: studio, lookbook, ảnh cưới mini, sự kiện" },
    { key: "shoot_location", label: "Địa điểm phục vụ", placeholder: "Ví dụ: tại studio, ngoại cảnh, tại địa điểm khách chọn" },
    { key: "deliverables", label: "Kết quả bàn giao", placeholder: "Ví dụ: 20 ảnh chỉnh màu, 5 ảnh retouch, album online" },
  ],
  "home-service": [
    { key: "coverage_radius", label: "Phạm vi phục vụ", placeholder: "Ví dụ: nội thành 10km, ưu tiên Quận 1-3-Phú Nhuận" },
    { key: "travel_time", label: "Thời gian có mặt", placeholder: "Ví dụ: 30-45 phút sau khi xác nhận" },
    { key: "travel_fee_note", label: "Ghi chú phí di chuyển", placeholder: "Ví dụ: phụ thu ngoài bán kính 10km" },
  ],
  education: [
    { key: "class_format", label: "Hình thức học", placeholder: "Ví dụ: 1:1, nhóm nhỏ, online hoặc offline" },
    { key: "skill_level", label: "Trình độ phù hợp", placeholder: "Ví dụ: cơ bản, mất gốc, luyện thi, nâng cao" },
    { key: "session_outline", label: "Cấu trúc buổi học", placeholder: "Ví dụ: 15p ôn tập, 30p thực hành, 15p giao bài" },
  ],
  "business-service": [
    { key: "service_scope", label: "Phạm vi công việc", placeholder: "Ví dụ: chụp profile đội ngũ, set up tư liệu truyền thông" },
    { key: "sla_commitment", label: "Cam kết thời gian xử lý", placeholder: "Ví dụ: phản hồi trong 2 giờ, bàn giao trong 48 giờ" },
    { key: "output_handover", label: "Hình thức bàn giao", placeholder: "Ví dụ: file drive, báo cáo PDF, ảnh chọn lọc" },
  ],
  default: [
    { key: "service_highlight", label: "Điểm nổi bật", placeholder: "Điểm mạnh chính của dịch vụ này" },
    { key: "delivery_note", label: "Cách triển khai", placeholder: "Mô tả ngắn cách thực hiện hoặc bàn giao" },
  ],
};

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function inferCategoryProfile(categoryName) {
  const value = normalizeText(categoryName);
  if (!value) return "default";
  if (value.includes("chup anh") || value.includes("su kien") || value.includes("studio")) return "photo-event";
  if (value.includes("tai nha") || value.includes("dien") || value.includes("nuoc") || value.includes("ve sinh") || value.includes("lap dat") || value.includes("thu cung") || value.includes("nguoi gia") || value.includes("em be")) return "home-service";
  if (value.includes("giao duc") || value.includes("ky nang") || value.includes("gia su") || value.includes("ngoai ngu") || value.includes("day kem") || value.includes("coaching")) return "education";
  if (value.includes("doanh nghiep")) return "business-service";
  if (value.includes("suc khoe") || value.includes("wellness") || value.includes("phong kham") || value.includes("nha khoa") || value.includes("tri lieu") || value.includes("dinh duong")) return "wellness";
  if (value.includes("lam dep") || value.includes("spa") || value.includes("nails") || value.includes("massage") || value.includes("toc") || value.includes("phun xam") || value.includes("makeup")) return "beauty";
  return "default";
}

function parseServiceMeta(rawMeta, categoryName = "") {
  let parsed = rawMeta;
  if (typeof rawMeta === "string") {
    try {
      parsed = JSON.parse(rawMeta);
    } catch (error) {
      parsed = null;
    }
  }
  const profile = parsed?.profile || inferCategoryProfile(categoryName);
  const fields = parsed?.fields && typeof parsed.fields === "object" ? parsed.fields : {};
  return { profile, fields };
}

function createEmptyForm(lockedCategoryId = "", categoryName = "") {
  return {
    category_id: lockedCategoryId ? String(lockedCategoryId) : "",
    title: "",
    summary: "",
    description: "",
    duration_minutes: 60,
    price_min: 0,
    price_max: 0,
    location_type: "tai-cua-hang",
    booking_notes: "",
    target_customers: "",
    service_area: "",
    cover_image_url: "",
    featured: false,
    status: "active",
    service_meta: parseServiceMeta(null, categoryName),
  };
}

const emptyForm = createEmptyForm();

function normalizeService(row, categoryName = "") {
  return {
    ...emptyForm,
    ...row,
    category_id: row?.category_id ? String(row.category_id) : "",
    duration_minutes: Number(row?.duration_minutes || 60),
    price_min: Number(row?.price_min || 0),
    price_max: Number(row?.price_max || 0),
    featured: Boolean(Number(row?.featured || 0) || row?.featured),
    status: row?.status || "active",
    cover_image_url: row?.cover_image_url || "",
    service_meta: parseServiceMeta(row?.service_meta_json || row?.service_meta, categoryName),
  };
}

function formatCurrency(value) {
  return `${Number(value || 0).toLocaleString("vi-VN")} đ`;
}

function formatMoneyInput(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return "";
  return Number(digits).toLocaleString("vi-VN");
}

function parseMoneyInput(value) {
  return Number(String(value ?? "").replace(/\D/g, "") || 0);
}

function formatPriceRange(item) {
  const min = Number(item?.price_min || 0);
  const max = Number(item?.price_max || 0);
  if (min && max && min !== max) return `${formatCurrency(min)} - ${formatCurrency(max)}`;
  return formatCurrency(max || min || 0);
}

function getCompleteness(item) {
  const checks = [
    item?.cover_image_url,
    item?.summary,
    item?.description,
    item?.target_customers,
    item?.service_area,
    item?.booking_notes,
    item?.category_id,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

function getStatusLabel(status) {
  return status === "hidden" ? "Tạm ngưng" : "Đang hoạt động";
}

function getLocationLabel(type) {
  return type === "tai-nha-khach" ? "Tại nơi khách yêu cầu" : "Tại cửa hàng";
}

function buildMessage(error, fallback) {
  return error?.response?.data?.message || fallback;
}

function getProfileFields(profile) {
  return CATEGORY_PROFILE_FIELDS[profile] || CATEGORY_PROFILE_FIELDS.default;
}

function buildProfileSummary(meta) {
  const fields = getProfileFields(meta?.profile);
  return fields
    .map((field) => ({ label: field.label, value: meta?.fields?.[field.key] || "" }))
    .filter((item) => item.value);
}

function buildServicePayload(form, categoryName) {
  return {
    ...form,
    price_max: Number(form.price_min || 0),
    featured: form.featured ? 1 : 0,
    service_meta_json: JSON.stringify({
      profile: form.service_meta?.profile || inferCategoryProfile(categoryName),
      fields: getProfileFields(form.service_meta?.profile || inferCategoryProfile(categoryName)).reduce((acc, field) => {
        const value = String(form.service_meta?.fields?.[field.key] || "").trim();
        if (value) acc[field.key] = value;
        return acc;
      }, {}),
    }),
  };
}

export default function ProviderServicesPage() {
  const [payload, setPayload] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  const [editorOpen, setEditorOpen] = useState(false);
  const [toggleTarget, setToggleTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [filters, setFilters] = useState({ keyword: "", category: "all", status: "all", sort: "updated" });
  const fileInputRef = useRef(null);

  async function load(preferredId = activeId) {
    try {
      const response = await http.get("/provider/services");
      const nextPayload = {
        business: response.data?.business || FALLBACK_PAYLOAD.business,
        categories: Array.isArray(response.data?.categories) && response.data.categories.length ? response.data.categories : FALLBACK_PAYLOAD.categories,
        items: Array.isArray(response.data?.items) ? response.data.items : FALLBACK_PAYLOAD.items,
        lockedCategory: response.data?.lockedCategory || FALLBACK_PAYLOAD.lockedCategory || null,
      };
      setPayload(nextPayload);
      const items = nextPayload.items || [];
      const nextId = preferredId && items.some((item) => item.id === preferredId) ? preferredId : items[0]?.id || null;
      setActiveId(nextId);
    } catch (error) {
      setPayload(FALLBACK_PAYLOAD);
      setActiveId(FALLBACK_PAYLOAD.items[0]?.id || null);
      setMessageType("error");
      setMessage(buildMessage(error, "Không thể tải dịch vụ từ backend, đang hiển thị dữ liệu mẫu để bạn tiếp tục hoàn thiện giao diện."));
    }
  }

  useEffect(() => {
    load();
  }, []);

  const lockedCategory = payload?.lockedCategory || null;
  const lockedCategoryId = lockedCategory?.id ? String(lockedCategory.id) : "";
  const lockedCategoryName = lockedCategory?.name || payload?.business?.category || "";

  function resetForm() {
    setEditingId(null);
    setForm(createEmptyForm(lockedCategoryId, lockedCategoryName));
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function openCreate() {
    setEditingId(null);
    setForm(createEmptyForm(lockedCategoryId, lockedCategoryName));
    if (fileInputRef.current) fileInputRef.current.value = "";
    setEditorOpen(true);
  }

  function openEdit(item) {
    const categoryName = (payload?.categories || []).find((cat) => String(cat.id) === String(item.category_id))?.name || lockedCategoryName;
    setEditingId(item.id);
    setActiveId(item.id);
    const nextForm = normalizeService(item, categoryName);
    if (lockedCategoryId) nextForm.category_id = lockedCategoryId;
    setForm(nextForm);
    setEditorOpen(true);
  }

  const activeCategoryName = useMemo(() => {
    return (payload?.categories || []).find((cat) => String(cat.id) === String(form.category_id || lockedCategoryId))?.name || lockedCategoryName || "Dịch vụ";
  }, [payload, form.category_id, lockedCategoryId, lockedCategoryName]);

  const activeProfile = form.service_meta?.profile || inferCategoryProfile(activeCategoryName);
  const activeProfileFields = getProfileFields(activeProfile);

  function updateMetaField(key, value) {
    setForm((prev) => ({
      ...prev,
      service_meta: {
        profile: prev.service_meta?.profile || activeProfile,
        fields: {
          ...(prev.service_meta?.fields || {}),
          [key]: value,
        },
      },
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      const payloadToSave = buildServicePayload(
        {
          ...form,
          category_id: form.category_id || lockedCategoryId || "",
          service_meta: {
            profile: activeProfile,
            fields: form.service_meta?.fields || {},
          },
        },
        activeCategoryName
      );
      const response = editingId ? await http.put(`/provider/services/${editingId}`, payloadToSave) : await http.post("/provider/services", payloadToSave);
      const savedId = response.data?.item?.id || editingId;
      setEditorOpen(false);
      resetForm();
      setMessageType("success");
      setMessage(response.data?.message || "Đã lưu dịch vụ thành công.");
      await load(savedId);
    } catch (error) {
      setMessageType("error");
      setMessage(buildMessage(error, "Không thể lưu dịch vụ."));
    }
  }

  async function handleToggleStatus(item) {
    const nextStatus = item.status === "active" ? "hidden" : "active";
    try {
      const response = await http.put(`/provider/services/${item.id}`, {
        ...normalizeService(item, activeCategoryName),
        featured: Boolean(Number(item.featured) || item.featured) ? 1 : 0,
        status: nextStatus,
      });
      setToggleTarget(null);
      setMessageType("success");
      setMessage(response.data?.message || `Đã cập nhật trạng thái sang ${getStatusLabel(nextStatus).toLowerCase()}.`);
      await load(item.id);
    } catch (error) {
      setMessageType("error");
      setMessage(buildMessage(error, "Không thể cập nhật trạng thái dịch vụ."));
    }
  }

  async function handleDelete(id) {
    try {
      const response = await http.delete(`/provider/services/${id}`);
      setDeleteTarget(null);
      setMessageType("success");
      setMessage(response.data?.message || "Đã xóa dịch vụ.");
      await load(activeId === id ? null : activeId);
    } catch (error) {
      setMessageType("error");
      setMessage(buildMessage(error, "Không thể xóa dịch vụ."));
    }
  }

  async function handleImageUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const uploaded = await uploadImageFile(file, "services");
      const nextUrl = uploaded.url || uploaded.relative_url || "";
      setForm((prev) => ({ ...prev, cover_image_url: nextUrl }));
      setMessageType("success");
      setMessage(editingId ? "Đã tải ảnh mới. Nhấn lưu để cập nhật đầy đủ thông tin dịch vụ." : "Đã tải ảnh lên thành công.");
    } catch (error) {
      setMessageType("error");
      setMessage(buildMessage(error, "Không thể tải ảnh dịch vụ."));
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const filteredItems = useMemo(() => {
    const items = payload?.items || [];
    const nextItems = items.filter((item) => {
      const bag = [item.title, item.summary, item.description, item.target_customers, item.service_area].join(" ").toLowerCase();
      const keywordOk = !filters.keyword || bag.includes(filters.keyword.toLowerCase());
      const categoryOk = filters.category === "all" || String(item.category_id || "") === filters.category;
      const statusOk = filters.status === "all" || item.status === filters.status;
      return keywordOk && categoryOk && statusOk;
    });

    if (filters.sort === "price-asc") return [...nextItems].sort((a, b) => Number(a.price_min || 0) - Number(b.price_min || 0));
    if (filters.sort === "price-desc") return [...nextItems].sort((a, b) => Number(b.price_min || 0) - Number(a.price_min || 0));
    if (filters.sort === "title") return [...nextItems].sort((a, b) => `${a.title || ""}`.localeCompare(`${b.title || ""}`, "vi"));
    if (filters.sort === "completeness") return [...nextItems].sort((a, b) => getCompleteness(b) - getCompleteness(a));
    return [...nextItems].sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
  }, [payload, filters]);

  const selectedService = useMemo(() => {
    const items = payload?.items || [];
    return items.find((item) => item.id === activeId) || filteredItems[0] || items[0] || null;
  }, [payload, filteredItems, activeId]);

  const previewService = editingId ? normalizeService(form, activeCategoryName) : normalizeService(selectedService || emptyForm, activeCategoryName);
  const previewCategoryName =
    (payload?.categories || []).find((cat) => String(cat.id) === String(previewService.category_id || lockedCategoryId))?.name || lockedCategoryName || "Chưa phân loại";
  const previewMetaSummary = buildProfileSummary(previewService.service_meta || parseServiceMeta(null, previewCategoryName));

  const stats = useMemo(() => {
    const items = payload?.items || [];
    const total = items.length;
    const active = items.filter((item) => item.status === "active").length;
    const hidden = items.filter((item) => item.status === "hidden").length;
    const featured = items.filter((item) => Number(item.featured) === 1).length;
    return {
      total,
      active,
      hidden,
      featured,
      avgPrice: total ? Math.round(items.reduce((sum, item) => sum + Number(item.price_min || 0), 0) / total) : 0,
      avgCompleteness: total ? Math.round(items.reduce((sum, item) => sum + getCompleteness(item), 0) / total) : 0,
    };
  }, [payload]);

  const checklist = useMemo(
    () => [
      { label: "Có ảnh minh họa rõ ràng", ok: Boolean(previewService.cover_image_url) },
      { label: "Có tóm tắt ngắn trên card", ok: Boolean(previewService.summary) },
      { label: "Có mô tả chi tiết", ok: Boolean(previewService.description) },
      { label: "Có đối tượng khách hàng", ok: Boolean(previewService.target_customers) },
      { label: "Có khu vực / hình thức phục vụ", ok: Boolean(previewService.service_area) && Boolean(previewService.location_type) },
      { label: "Có ghi chú booking cho vận hành", ok: Boolean(previewService.booking_notes) },
      { label: "Có chi tiết theo nhóm ngành", ok: previewMetaSummary.length > 0 },
    ],
    [previewService, previewMetaSummary.length]
  );

  if (!payload) return <LoadingState label="Đang tải danh mục dịch vụ..." />;

  return (
    <div className="provider-services-studio-page">
      {message ? <div className={`provider-services-clean-alert ${messageType}`}>{message}</div> : null}

      <section className="provider-services-studio-hero">
        <div className="provider-services-studio-hero-main">
          <div className="provider-services-studio-badge-row">
            <span className="provider-services-clean-eyebrow">Dịch vụ đối tác</span>
            {lockedCategoryName ? <span className="provider-services-studio-soft-pill">{lockedCategoryName}</span> : null}
          </div>
          <h1>Quản lý dịch vụ gọn hơn, đẹp hơn và có ảnh mẫu rõ ràng cho từng dịch vụ.</h1>
          <p>
            Tập trung vào những gì khách thật sự nhìn thấy ngoài website: ảnh cover, tóm tắt ngắn, giá, thời lượng, hình thức phục vụ
            và thông tin đặc thù theo ngành. Danh sách bên trái để quản lý nhanh, khung bên phải là preview dịch vụ đang chọn.
          </p>

          <div className="provider-services-studio-hero-points">
            <span>Danh sách có ảnh thumbnail</span>
            <span>Preview lớn như ngoài website</span>
            <span>Phân tách rõ hoạt động / tạm ngưng</span>
            <span>Giảm cảm giác rối khi quản lý nhiều dịch vụ</span>
          </div>

          <div className="provider-services-clean-actions">
            <button type="button" className="provider-services-clean-btn primary" onClick={openCreate}>
              + Thêm dịch vụ mới
            </button>
            <button
              type="button"
              className="provider-services-clean-btn"
              onClick={() => selectedService && openEdit(selectedService)}
              disabled={!selectedService}
            >
              Chỉnh sửa dịch vụ đang chọn
            </button>
          </div>
        </div>

        <aside className="provider-services-studio-hero-side">
          <div className="provider-services-studio-business-card">
            <div className="provider-services-studio-business-head">
              <div className="provider-services-studio-business-logo">
                {(payload.business?.name || "DV")
                  .split(" ")
                  .slice(0, 2)
                  .map((part) => part[0] || "")
                  .join("")
                  .toUpperCase()}
              </div>
              <div>
                <strong>{payload.business?.name || "Cửa hàng của bạn"}</strong>
                <span>{payload.business?.email || "partner@lichhenso.vn"}</span>
              </div>
            </div>

            <div className="provider-services-studio-summary-grid">
              <div>
                <span>Tổng dịch vụ</span>
                <strong>{stats.total}</strong>
              </div>
              <div>
                <span>Đang hoạt động</span>
                <strong>{stats.active}</strong>
              </div>
              <div>
                <span>Tạm ngưng</span>
                <strong>{stats.hidden}</strong>
              </div>
              <div>
                <span>Hoàn thiện TB</span>
                <strong>{stats.avgCompleteness}%</strong>
              </div>
            </div>

            <div className="provider-services-studio-hero-note">
              Ưu tiên giữ ít dịch vụ nhưng mô tả rõ, ảnh đẹp và đúng gói để khách ra quyết định nhanh hơn.
            </div>
          </div>
        </aside>
      </section>

      <section className="provider-services-studio-stats">
        <article className="provider-services-studio-stat-card">
          <span>Dịch vụ nổi bật</span>
          <strong>{stats.featured}</strong>
          <small>Số dịch vụ đang được gắn nhãn nổi bật trên website.</small>
        </article>
        <article className="provider-services-studio-stat-card">
          <span>Giá tối thiểu trung bình</span>
          <strong>{formatCurrency(stats.avgPrice)}</strong>
          <small>Dùng để rà nhanh mức giá khởi điểm của toàn danh mục.</small>
        </article>
        <article className="provider-services-studio-stat-card">
          <span>Dịch vụ đang chọn</span>
          <strong>{selectedService ? getCompleteness(selectedService) : 0}%</strong>
          <small>Mức đầy đủ dữ liệu của dịch vụ đang được xem ở khung preview.</small>
        </article>
      </section>

      <section className="provider-services-studio-workspace">
        <div className="provider-services-studio-list-panel">
          <div className="provider-services-clean-section-head">
            <div>
              <span className="provider-services-clean-eyebrow small">Danh sách dịch vụ</span>
              <h2>Quản lý theo trạng thái, mức hoàn thiện và ảnh hiển thị</h2>
            </div>
            <button type="button" className="provider-services-clean-btn primary" onClick={openCreate}>
              + Thêm mới
            </button>
          </div>

          <div className="provider-services-studio-filters">
            <input
              value={filters.keyword}
              onChange={(event) => setFilters((prev) => ({ ...prev, keyword: event.target.value }))}
              placeholder="Tìm theo tên, mô tả, đối tượng khách hàng"
            />
            <select value={filters.category} onChange={(event) => setFilters((prev) => ({ ...prev, category: event.target.value }))}>
              <option value="all">Tất cả danh mục</option>
              {(payload.categories || []).map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.name}
                </option>
              ))}
            </select>
            <select value={filters.status} onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}>
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="hidden">Tạm ngưng</option>
            </select>
            <select value={filters.sort} onChange={(event) => setFilters((prev) => ({ ...prev, sort: event.target.value }))}>
              <option value="updated">Mới cập nhật</option>
              <option value="price-asc">Giá từ thấp đến cao</option>
              <option value="price-desc">Giá từ cao đến thấp</option>
              <option value="title">Tên A-Z</option>
              <option value="completeness">Hoàn thiện nhiều nhất</option>
            </select>
          </div>

          <div className="provider-services-studio-list-scroll">
            {filteredItems.length ? (
              filteredItems.map((item) => {
                const itemCategoryName =
                  (payload.categories || []).find((cat) => String(cat.id) === String(item.category_id))?.name || lockedCategoryName;
                const metaSummary = buildProfileSummary(parseServiceMeta(item.service_meta_json || item.service_meta, itemCategoryName));
                const isActiveCard = selectedService?.id === item.id;
                return (
                  <article
                    key={item.id}
                    className={`provider-services-studio-list-card ${isActiveCard ? "is-active" : ""}`}
                    onClick={() => setActiveId(item.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") setActiveId(item.id);
                    }}
                  >
                    <div className="provider-services-studio-list-card-inner">
                      <div className="provider-services-studio-list-media">
                        <img
                          src={resolveAssetUrl(item.cover_image_url, IMAGE_PLACEHOLDER)}
                          alt={item.title || "Dịch vụ"}
                          className="provider-services-studio-list-image"
                        />
                        {Number(item.featured) === 1 ? <span className="provider-services-studio-list-floating">Nổi bật</span> : null}
                      </div>

                      <div className="provider-services-studio-list-content">
                        <div className="provider-services-studio-list-top">
                          <div>
                            <h3>{item.title}</h3>
                            <p>{item.summary || item.description || "Chưa có mô tả ngắn cho dịch vụ này."}</p>
                          </div>

                          <div className="provider-services-studio-list-badges">
                            <span className={item.status === "active" ? "success" : "warning"}>{getStatusLabel(item.status)}</span>
                            <span className="light">{getCompleteness(item)}% hoàn thiện</span>
                          </div>
                        </div>

                        <div className="provider-services-studio-chip-row">
                          <span>{formatPriceRange(item)}</span>
                          <span>{Number(item.duration_minutes || 60)} phút</span>
                          <span>{getLocationLabel(item.location_type)}</span>
                          <span>{itemCategoryName || "Chưa phân loại"}</span>
                        </div>

                        {metaSummary.length ? (
                          <div className="provider-services-studio-inline-notes">
                            {metaSummary.slice(0, 2).map((meta) => (
                              <span key={meta.label}>
                                <strong>{meta.label}:</strong> {meta.value}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        <div className="provider-services-studio-card-actions">
                          <button
                            type="button"
                            className="provider-services-clean-btn subtle"
                            onClick={(event) => {
                              event.stopPropagation();
                              openEdit(item);
                            }}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="provider-services-clean-btn subtle"
                            onClick={(event) => {
                              event.stopPropagation();
                              setToggleTarget(item);
                            }}
                          >
                            {item.status === "active" ? "Tạm ngưng" : "Kích hoạt"}
                          </button>
                          <button
                            type="button"
                            className="provider-services-clean-btn danger"
                            onClick={(event) => {
                              event.stopPropagation();
                              setDeleteTarget(item);
                            }}
                          >
                            Xóa
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="provider-services-clean-empty">
                <strong>Chưa có dịch vụ phù hợp bộ lọc.</strong>
                <p>Thử bỏ bớt điều kiện lọc hoặc thêm một dịch vụ mới để bắt đầu.</p>
              </div>
            )}
          </div>
        </div>

        <aside className="provider-services-studio-preview-panel">
          <div className="provider-services-clean-section-head compact">
            <div>
              <span className="provider-services-clean-eyebrow small">Preview dịch vụ đã chọn</span>
              <h2>{selectedService ? "Ảnh mẫu và nội dung hiển thị" : "Chưa chọn dịch vụ"}</h2>
            </div>
            <button
              type="button"
              className="provider-services-clean-btn"
              onClick={() => selectedService && openEdit(selectedService)}
              disabled={!selectedService}
            >
              Chỉnh sửa
            </button>
          </div>

          <div className="provider-services-studio-preview-card">
            <div className="provider-services-studio-preview-media">
              <img
                src={resolveAssetUrl(previewService.cover_image_url, IMAGE_PLACEHOLDER)}
                alt={previewService.title || "Dịch vụ"}
                className="provider-services-studio-preview-image"
              />
              <div className="provider-services-studio-preview-overlay">
                <div className="provider-services-clean-card-badges">
                  <span className="light">{previewCategoryName}</span>
                  <span className={previewService.status === "active" ? "success" : "warning"}>
                    {getStatusLabel(previewService.status)}
                  </span>
                  {previewService.featured ? <span className="primary">Nổi bật</span> : null}
                </div>
                <div className="provider-services-studio-price-box">{formatPriceRange(previewService)}</div>
              </div>
            </div>

            <div className="provider-services-studio-preview-body">
              <h3>{previewService.title || "Tên dịch vụ của bạn"}</h3>
              <p>
                {previewService.summary ||
                  "Tóm tắt ngắn của dịch vụ sẽ hiện tại đây để đối tác dễ kiểm tra trước khi khách nhìn thấy ngoài website."}
              </p>

              <div className="provider-services-studio-chip-row">
                <span>{Number(previewService.duration_minutes || 60)} phút</span>
                <span>{getLocationLabel(previewService.location_type)}</span>
                <span>{getCompleteness(previewService)}% hoàn thiện</span>
              </div>

              <div className="provider-services-studio-audience-grid">
                <div>
                  <strong>Đối tượng phù hợp</strong>
                  <span>{previewService.target_customers || "Chưa thêm đối tượng khách hàng."}</span>
                </div>
                <div>
                  <strong>Khu vực / phạm vi</strong>
                  <span>{previewService.service_area || "Chưa thêm khu vực phục vụ."}</span>
                </div>
              </div>

              <div className="provider-services-studio-content-block">
                <strong>Mô tả chi tiết</strong>
                <p>
                  {previewService.description ||
                    "Chưa có mô tả chi tiết. Nên thêm nội dung này để khách hiểu rõ dịch vụ, bối cảnh sử dụng và giá trị nhận được."}
                </p>
              </div>

              {previewMetaSummary.length ? (
                <div className="provider-services-studio-detail-list">
                  {previewMetaSummary.map((item) => (
                    <div key={item.label}>
                      <strong>{item.label}</strong>
                      <span>{item.value}</span>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="provider-services-studio-content-block soft">
                <strong>Ghi chú booking</strong>
                <p>
                  {previewService.booking_notes ||
                    "Chưa có ghi chú vận hành. Bạn có thể thêm yêu cầu chuẩn bị, điều kiện đặt trước hoặc thông tin xác nhận."}
                </p>
              </div>

              <div className="provider-services-studio-checklist">
                {checklist.map((item) => (
                  <div key={item.label} className={`provider-services-studio-check-item ${item.ok ? "ok" : "missing"}`}>
                    <span>{item.ok ? "✓" : "•"}</span>
                    <strong>{item.label}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </section>

      <WorkspaceModal
        open={editorOpen}
        title={editingId ? "Chỉnh sửa dịch vụ" : "Thêm dịch vụ mới"}
        onClose={() => {
          setEditorOpen(false);
          resetForm();
        }}
        size="lg"
      >
        <form className="provider-services-clean-modal-form provider-services-compact-modal" onSubmit={handleSubmit}>
          <div className="provider-services-compact-section-grid">
            <section className="provider-services-compact-section">
              <div className="provider-services-compact-section-head">
                <span>Bước 1</span>
                <h3>Thông tin chính</h3>
              </div>
              <div className="provider-services-clean-modal-grid">
                <label>
                  Tên dịch vụ
                  <input value={form.title} onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))} required />
                </label>
                {lockedCategory ? (
                  <label>
                    Danh mục đăng ký
                    <div className="provider-services-clean-readonly-field">
                      <strong>{lockedCategory.name}</strong>
                      <small>Danh mục này lấy từ hồ sơ đối tác nên bạn không cần chọn lại khi thêm dịch vụ mới.</small>
                    </div>
                  </label>
                ) : (
                  <label>
                    Danh mục
                    <select value={form.category_id} onChange={(event) => setForm((prev) => ({ ...prev, category_id: event.target.value }))} required>
                      <option value="">Chọn danh mục</option>
                      {(payload.categories || []).map((item) => (
                        <option key={item.id} value={String(item.id)}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="span-2">
                  Tóm tắt ngắn
                  <input
                    value={form.summary}
                    onChange={(event) => setForm((prev) => ({ ...prev, summary: event.target.value }))}
                    placeholder="Một câu ngắn hiển thị trên card dịch vụ"
                  />
                </label>
                <label className="span-2">
                  Mô tả chi tiết
                  <textarea rows={3} value={form.description} onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))} />
                </label>
              </div>
            </section>

            <section className="provider-services-compact-section">
              <div className="provider-services-compact-section-head">
                <span>Bước 2</span>
                <h3>Giá, lịch và phạm vi phục vụ</h3>
              </div>
              <div className="provider-services-clean-modal-grid">
                <label>
                  Thời lượng (phút)
                  <input
                    type="number"
                    min="15"
                    step="15"
                    value={form.duration_minutes}
                    onChange={(event) => setForm((prev) => ({ ...prev, duration_minutes: Number(event.target.value || 0) }))}
                  />
                </label>
                <label>
                  Giá dịch vụ
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Ví dụ: 50.000"
                    value={formatMoneyInput(form.price_min)}
                    onChange={(event) => {
                      const nextValue = parseMoneyInput(event.target.value);
                      setForm((prev) => ({ ...prev, price_min: nextValue, price_max: nextValue }));
                    }}
                  />
                </label>
                <label>
                  Hình thức phục vụ
                  <select value={form.location_type} onChange={(event) => setForm((prev) => ({ ...prev, location_type: event.target.value }))}>
                    <option value="tai-cua-hang">Tại cửa hàng</option>
                    <option value="tai-nha-khach">Tại nơi khách yêu cầu</option>
                  </select>
                </label>
                <label className="span-2">
                  Đối tượng khách hàng
                  <input value={form.target_customers} onChange={(event) => setForm((prev) => ({ ...prev, target_customers: event.target.value }))} />
                </label>
                <label className="span-2">
                  Khu vực phục vụ
                  <input value={form.service_area} onChange={(event) => setForm((prev) => ({ ...prev, service_area: event.target.value }))} />
                </label>
                <label className="span-2">
                  Ghi chú booking
                  <textarea rows={2} value={form.booking_notes} onChange={(event) => setForm((prev) => ({ ...prev, booking_notes: event.target.value }))} />
                </label>
              </div>
            </section>
          </div>

          <section className="provider-services-compact-section provider-services-compact-section--final">
            <div className="provider-services-compact-section-head">
              <span>Bước 2</span>
              <h3>Ảnh, hiển thị và trạng thái</h3>
            </div>
            <div className="provider-services-clean-image-row">
              <img
                src={resolveAssetUrl(form.cover_image_url, IMAGE_PLACEHOLDER)}
                alt={form.title || "Ảnh dịch vụ"}
                className="provider-services-clean-image-preview"
              />
              <div className="provider-services-clean-image-actions">
                <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} />
                <label className="provider-services-clean-toggle-row">
                  <input type="checkbox" checked={form.featured} onChange={(event) => setForm((prev) => ({ ...prev, featured: event.target.checked }))} />
                  Đánh dấu là dịch vụ nổi bật
                </label>
                <label className="provider-services-clean-toggle-row">
                  <input
                    type="checkbox"
                    checked={form.status === "active"}
                    onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.checked ? "active" : "hidden" }))}
                  />
                  Cho phép hiển thị trên website
                </label>
                <small>{uploadingImage ? "Đang tối ưu và tải ảnh lên..." : "Ảnh sẽ được tự tối ưu độ nét trước khi lưu lên website."}</small>
              </div>
            </div>
          </section>

          <div className="provider-services-clean-modal-actions">
            <button
              type="button"
              className="provider-services-clean-btn"
              onClick={() => {
                setEditorOpen(false);
                resetForm();
              }}
            >
              Hủy
            </button>
            <button type="submit" className="provider-services-clean-btn primary">
              {editingId ? "Lưu cập nhật" : "Tạo dịch vụ"}
            </button>
          </div>
        </form>
      </WorkspaceModal>

      <ConfirmModal
        open={Boolean(toggleTarget)}
        title={toggleTarget?.status === "active" ? "Tạm ngưng dịch vụ" : "Kích hoạt lại dịch vụ"}
        description={toggleTarget ? `Bạn có chắc muốn ${toggleTarget.status === "active" ? "tạm ngưng" : "kích hoạt"} dịch vụ “${toggleTarget.title}”?` : ""}
        confirmText={toggleTarget?.status === "active" ? "Tạm ngưng" : "Kích hoạt"}
        cancelText="Hủy"
        onCancel={() => setToggleTarget(null)}
        onConfirm={() => toggleTarget && handleToggleStatus(toggleTarget)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Xóa dịch vụ"
        description={deleteTarget ? `Dịch vụ “${deleteTarget.title}” sẽ bị xóa khỏi hệ thống. Hành động này không thể hoàn tác.` : ""}
        confirmText="Xóa dịch vụ"
        cancelText="Hủy"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && handleDelete(deleteTarget.id)}
      />
    </div>
  );
}
