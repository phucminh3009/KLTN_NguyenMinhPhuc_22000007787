import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import WorkspaceModal from "../../components/WorkspaceModal";
import ConfirmModal from "../../components/ConfirmModal";
import { DEFAULT_IMAGE_PLACEHOLDER, resolveAssetUrl, uploadImageFile } from "../../utils/uploads";

const IMAGE_PLACEHOLDER = DEFAULT_IMAGE_PLACEHOLDER;

const emptyForm = {
  name: "",
  resource_type: "",
  zone: "",
  capacity: 1,
  status: "active",
  notes: "",
  image_url: "",
};

const PORTABLE_RESOURCE_TYPE_HINTS = [
  "thiet bi",
  "dung cu",
  "may anh",
  "camera",
  "quan ao",
  "trang phuc",
  "keo",
  "keo cat toc",
  "oto",
  "o to",
  "xe oto",
  "xe may",
  "may laser",
  "tripod",
  "micro",
  "loa",
  "phu kien",
  "tool",
];

const SPATIAL_RESOURCE_TYPE_HINTS = [
  "phong",
  "studio",
  "khu",
  "giuong",
  "ghe",
  "ban",
  "buong",
  "booth",
  "cabin",
  "quay",
  "phong hoc",
  "phong chuc nang",
];

function normalizeResourceKeyword(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function isSpatialResourceType(value = "") {
  const keyword = normalizeResourceKeyword(value);
  if (!keyword) return true;
  if (PORTABLE_RESOURCE_TYPE_HINTS.some((item) => keyword.includes(item))) return false;
  if (SPATIAL_RESOURCE_TYPE_HINTS.some((item) => keyword.includes(item))) return true;
  return true;
}

function getLocationLabel(item) {
  return isSpatialResourceType(item?.resource_type) ? item?.zone || "Chưa có khu vực" : "Không yêu cầu khu vực";
}

function getCapacityLabel(item) {
  return isSpatialResourceType(item?.resource_type) ? formatCapacity(item?.capacity) : "1 thiết bị";
}

function normalizeResource(item) {
  return {
    ...emptyForm,
    ...item,
    capacity: Math.max(1, Number(item?.capacity || 1)),
    status: item?.status || "active",
    image_url: item?.image_url || "",
  };
}

function getStatusMeta(status) {
  if (status === "inactive") {
    return { label: "Tạm dừng", tone: "warning" };
  }
  return { label: "Đang hoạt động", tone: "success" };
}

function formatCapacity(value) {
  return `${Number(value || 0)} chỗ`;
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("vi-VN");
}

function getCompletion(item) {
  const checks = [item?.name, item?.resource_type, item?.notes, item?.image_url];
  if (isSpatialResourceType(item?.resource_type)) {
    checks.push(item?.zone, item?.capacity);
  }
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

function buildSearchBag(item) {
  return [item?.name, item?.resource_type, item?.zone, item?.notes, item?.status]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function sortResources(items, sort) {
  const next = [...(items || [])];
  if (sort === "capacity-desc") return next.sort((a, b) => Number(b.capacity || 0) - Number(a.capacity || 0));
  if (sort === "capacity-asc") return next.sort((a, b) => Number(a.capacity || 0) - Number(b.capacity || 0));
  if (sort === "name") return next.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "vi"));
  if (sort === "completion") return next.sort((a, b) => getCompletion(b) - getCompletion(a));
  return next.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
}

function buildMessage(error, fallback) {
  return error?.response?.data?.message || fallback;
}

export default function ProviderResourcesPage() {
  const [items, setItems] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  const [editorOpen, setEditorOpen] = useState(false);
  const [toggleTarget, setToggleTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [filters, setFilters] = useState({ keyword: "", status: "all", type: "all", sort: "updated" });
  const fileInputRef = useRef(null);

  async function load(preferredId = activeId) {
    try {
      const response = await http.get("/provider/resources");
      const nextItems = Array.isArray(response?.data?.items) ? response.data.items : [];
      setItems(nextItems);
      const nextId = preferredId && nextItems.some((item) => item.id === preferredId) ? preferredId : nextItems[0]?.id || null;
      setActiveId(nextId);
    } catch (error) {
      setItems([]);
      setActiveId(null);
      setMessageType("error");
      setMessage(buildMessage(error, "Không thể tải tài nguyên. Vui lòng kiểm tra API hoặc dữ liệu mẫu của đơn vị."));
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

  useEffect(() => {
    if (!editorOpen) return;
    if (isSpatialResourceType(form.resource_type)) return;
    setForm((prev) => {
      const nextCapacity = 1;
      if ((prev.zone || "") === "" && Number(prev.capacity || 1) === nextCapacity) return prev;
      return { ...prev, zone: "", capacity: nextCapacity };
    });
  }, [editorOpen, form.resource_type]);

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function openCreate() {
    resetForm();
    setEditorOpen(true);
  }

  function openEdit(item) {
    setEditingId(item.id);
    setActiveId(item.id);
    setForm(normalizeResource(item));
    setEditorOpen(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const requiresLocationAndCapacity = isSpatialResourceType(form.resource_type);
      const payloadToSave = {
        ...form,
        zone: requiresLocationAndCapacity ? form.zone : "",
        capacity: requiresLocationAndCapacity ? Math.max(1, Number(form.capacity || 1)) : 1,
      };
      const response = editingId
        ? await http.put(`/provider/resources/${editingId}`, payloadToSave)
        : await http.post("/provider/resources", payloadToSave);
      const savedId = response?.data?.item?.id || editingId || activeId;
      setEditorOpen(false);
      resetForm();
      setMessageType("success");
      setMessage(response?.data?.message || (editingId ? "Đã cập nhật tài nguyên." : "Đã thêm tài nguyên."));
      await load(savedId);
    } catch (error) {
      setMessageType("error");
      setMessage(buildMessage(error, "Không thể lưu tài nguyên."));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(item) {
    try {
      if (item.status === "active") {
        const response = await http.delete(`/provider/resources/${item.id}`);
        setMessageType("success");
        setMessage(response?.data?.message || "Đã tạm ngưng tài nguyên.");
      } else {
        const response = await http.put(`/provider/resources/${item.id}`, {
          ...normalizeResource(item),
          status: "active",
        });
        setMessageType("success");
        setMessage(response?.data?.message || "Đã kích hoạt lại tài nguyên.");
      }
      setToggleTarget(null);
      await load(item.id);
    } catch (error) {
      setMessageType("error");
      setMessage(buildMessage(error, "Không thể cập nhật trạng thái tài nguyên."));
    }
  }

  async function handleImageUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const uploaded = await uploadImageFile(file, "resources");
      const nextUrl = uploaded.url || uploaded.relative_url || "";
      setForm((prev) => ({ ...prev, image_url: nextUrl }));
      setMessageType("success");
      setMessage("Đã tải ảnh lên. Nhấn lưu để cập nhật đầy đủ tài nguyên.");
    } catch (error) {
      setMessageType("error");
      setMessage(buildMessage(error, "Không thể tải ảnh tài nguyên."));
    } finally {
      setUploadingImage(false);
    }
  }

  const resourceTypes = useMemo(() => {
    return Array.from(new Set((items || []).map((item) => item.resource_type).filter(Boolean))).sort((a, b) =>
      String(a).localeCompare(String(b), "vi"),
    );
  }, [items]);

  const visibleItems = useMemo(() => {
    const keyword = filters.keyword.trim().toLowerCase();
    const filtered = (items || []).filter((item) => {
      const keywordOk = !keyword || buildSearchBag(item).includes(keyword);
      const statusOk = filters.status === "all" || item.status === filters.status;
      const typeOk = filters.type === "all" || item.resource_type === filters.type;
      return keywordOk && statusOk && typeOk;
    });
    return sortResources(filtered, filters.sort);
  }, [items, filters]);

  useEffect(() => {
    if (!visibleItems.length) return;
    if (!activeId || !visibleItems.some((item) => item.id === activeId)) {
      setActiveId(visibleItems[0].id);
    }
  }, [visibleItems, activeId]);

  const activeResource = useMemo(() => {
    return (
      visibleItems.find((item) => item.id === activeId) ||
      (items || []).find((item) => item.id === activeId) ||
      visibleItems[0] ||
      (items || [])[0] ||
      null
    );
  }, [visibleItems, items, activeId]);

  const previewResource = useMemo(() => {
    return editingId ? normalizeResource(form) : activeResource ? normalizeResource(activeResource) : normalizeResource(form);
  }, [editingId, form, activeResource]);

  const stats = useMemo(() => {
    const source = items || [];
    const total = source.length;
    const active = source.filter((item) => item.status === "active").length;
    const inactive = source.filter((item) => item.status === "inactive").length;
    const capacity = source.filter((item) => isSpatialResourceType(item.resource_type)).reduce((sum, item) => sum + Number(item.capacity || 0), 0);
    const types = new Set(source.map((item) => item.resource_type).filter(Boolean)).size;
    const avgCompletion = total ? Math.round(source.reduce((sum, item) => sum + getCompletion(item), 0) / total) : 0;
    return { total, active, inactive, capacity, types, avgCompletion };
  }, [items]);

  const readinessList = useMemo(() => {
    const source = items || [];
    return [
      { label: "Sẵn sàng điều phối", value: `${stats.active}/${stats.total || 0}` },
      { label: "Hồ sơ đủ ảnh & ghi chú", value: `${source.filter((item) => getCompletion(item) >= 80).length}/${stats.total || 0}` },
      { label: "Tổng sức chứa khu vực", value: formatCapacity(stats.capacity) },
    ];
  }, [items, stats]);

  const checklist = useMemo(() => {
    const source = editingId ? form : activeResource;
    if (!source) return [];
    const requiresLocationAndCapacity = isSpatialResourceType(source.resource_type);
    return [
      { label: "Tên tài nguyên rõ ràng, dễ phân biệt", ok: Boolean(source.name) },
      { label: "Loại tài nguyên phản ánh đúng công năng", ok: Boolean(source.resource_type) },
      {
        label: requiresLocationAndCapacity ? "Khu vực / vị trí đã khai báo" : "Thiết bị / dụng cụ không bắt buộc khai báo khu vực",
        ok: requiresLocationAndCapacity ? Boolean(source.zone) : true,
      },
      {
        label: requiresLocationAndCapacity ? "Sức chứa hợp lý để chống trùng lịch" : "Thiết bị / dụng cụ dùng mặc định theo 1 đơn vị",
        ok: requiresLocationAndCapacity ? Number(source.capacity || 0) > 0 : true,
      },
      { label: "Ghi chú vận hành giúp đội ngũ sử dụng đúng", ok: Boolean(source.notes) },
      { label: "Có ảnh đại diện cho tài nguyên", ok: Boolean(source.image_url) },
    ];
  }, [editingId, form, activeResource]);

  const utilizationHints = useMemo(() => {
    return [
      `${stats.active} tài nguyên đang mở điều phối`,
      `${stats.inactive} mục cần rà soát trước khi nhận thêm lịch`,
      `${formatNumber(stats.types)} nhóm công năng đang được khai báo`,
    ];
  }, [stats]);

  if (!items) return <LoadingState label="Đang tải tài nguyên..." />;

  return (
    <div className="provider-resources-clean-page">
      {message ? <div className={`provider-resources-clean-alert ${messageType}`}>{message}</div> : null}

      <section className="provider-resources-clean-hero">
        <div className="provider-resources-clean-copy">
          <span className="provider-resources-clean-eyebrow">Tài nguyên & cơ sở vật chất</span>
          <h1>Quản lý phòng, thiết bị và vị trí phục vụ gọn hơn, rõ hơn và vừa màn hình hơn.</h1>
          <p>
            Tài nguyên là phần lõi của điều phối booking. Màn này được làm lại để đối tác nhìn rõ tài nguyên nào đang hoạt
            động, sức chứa còn bao nhiêu và mục nào cần chuẩn hóa hồ sơ trước khi mở lịch.
          </p>

          <div className="provider-resources-clean-actions">
            <button type="button" className="provider-resources-clean-btn primary" onClick={openCreate}>
              Thêm tài nguyên
            </button>
            <button
              type="button"
              className="provider-resources-clean-btn"
              onClick={() => activeResource && openEdit(activeResource)}
              disabled={!activeResource}
            >
              Sửa tài nguyên đang xem
            </button>
            <NavLink className="provider-resources-clean-btn subtle" to="/provider/bookings">
              Mở điều phối booking
            </NavLink>
          </div>

          <div className="provider-resources-clean-pills">
            <span>Phòng / giường / ghế / thiết bị / vị trí</span>
            <span>Chống trùng lịch</span>
            <span>Điều phối theo sức chứa</span>
          </div>
        </div>

        <aside className="provider-resources-clean-summary">
          <div className="provider-resources-clean-summary-head">
            <strong>Bảng khả dụng nội bộ</strong>
            <span>Nhìn nhanh để biết ngay tài nguyên nào sẵn sàng đưa vào vận hành trong ngày.</span>
          </div>

          <div className="provider-resources-clean-summary-grid">
            {readinessList.map((item) => (
              <div key={item.label}>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            ))}
          </div>

          <ul className="provider-resources-clean-summary-list">
            {utilizationHints.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </aside>
      </section>

      <section className="provider-resources-clean-stats">
        <article className="provider-resources-clean-stat">
          <span>Tổng tài nguyên</span>
          <strong>{stats.total}</strong>
          <small>Phòng, thiết bị, ghế, giường hoặc vị trí đang được khai báo.</small>
        </article>
        <article className="provider-resources-clean-stat success">
          <span>Đang hoạt động</span>
          <strong>{stats.active}</strong>
          <small>Sẵn sàng tham gia điều phối booking ngay bây giờ.</small>
        </article>
        <article className="provider-resources-clean-stat warning">
          <span>Tạm dừng</span>
          <strong>{stats.inactive}</strong>
          <small>Cần rà soát trước khi mở nhận lịch công khai.</small>
        </article>
        <article className="provider-resources-clean-stat info">
          <span>Tổng sức chứa khu vực</span>
          <strong>{formatCapacity(stats.capacity)}</strong>
          <small>Chỉ tính các tài nguyên dạng phòng, studio, giường, ghế hoặc vị trí phục vụ.</small>
        </article>
      </section>

      <section className="provider-resources-clean-toolbar provider-resources-clean-toolbar-with-action">
        <label>
          Tìm tài nguyên
          <input
            value={filters.keyword}
            onChange={(event) => setFilters((prev) => ({ ...prev, keyword: event.target.value }))}
            placeholder="Tên, khu vực, ghi chú hoặc loại tài nguyên..."
          />
        </label>

        <label>
          Trạng thái
          <select value={filters.status} onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}>
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Tạm dừng</option>
          </select>
        </label>

        <label>
          Loại tài nguyên
          <select value={filters.type} onChange={(event) => setFilters((prev) => ({ ...prev, type: event.target.value }))}>
            <option value="all">Tất cả loại</option>
            {resourceTypes.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label>
          Sắp xếp
          <select value={filters.sort} onChange={(event) => setFilters((prev) => ({ ...prev, sort: event.target.value }))}>
            <option value="updated">Ưu tiên mới cập nhật</option>
            <option value="name">Tên tài nguyên</option>
            <option value="capacity-desc">Sức chứa giảm dần</option>
            <option value="capacity-asc">Sức chứa tăng dần</option>
            <option value="completion">Độ hoàn thiện</option>
          </select>
        </label>

        <div className="provider-resources-clean-toolbar-action">
          <button type="button" className="provider-resources-clean-btn primary" onClick={openCreate}>
            + Thêm tài nguyên mới
          </button>
        </div>
      </section>

      <section className="provider-resources-clean-main">
        <div className="provider-resources-clean-list-panel">
          <div className="provider-resources-clean-section-head">
            <div>
              <span className="provider-resources-clean-eyebrow small">Danh mục tài nguyên</span>
              <h2>Nhóm phòng, thiết bị và vị trí đang được quản lý</h2>
            </div>
            <span className="provider-resources-clean-count">{visibleItems.length} mục</span>
          </div>

          <div className="provider-resources-clean-list">
            {visibleItems.length ? (
              visibleItems.map((item) => {
                const statusMeta = getStatusMeta(item.status);
                return (
                  <article key={item.id} className={`provider-resources-clean-item ${item.id === activeResource?.id ? "active" : ""}`}>
                    <button type="button" className="provider-resources-clean-item-main" onClick={() => setActiveId(item.id)}>
                      <div className="provider-resources-clean-item-image">
                        <img src={resolveAssetUrl(item.image_url, IMAGE_PLACEHOLDER)} alt={item.name} />
                      </div>

                      <div className="provider-resources-clean-item-body">
                        <div className="provider-resources-clean-item-top">
                          <span className={`provider-resources-clean-badge ${statusMeta.tone}`}>{statusMeta.label}</span>
                          <span className="provider-resources-clean-completion">{getCompletion(item)}%</span>
                        </div>
                        <strong>{item.name}</strong>
                        <p>{item.notes || "Chưa có ghi chú vận hành."}</p>
                        <div className="provider-resources-clean-item-meta">
                          <span>{item.resource_type || "Chưa có loại"}</span>
                          <span>{getLocationLabel(item)}</span>
                          <span>{getCapacityLabel(item)}</span>
                        </div>
                      </div>
                    </button>

                    <div className="provider-resources-clean-item-actions">
                      <button type="button" className="provider-resources-clean-btn" onClick={() => openEdit(item)}>
                        Sửa
                      </button>
                      <button type="button" className="provider-resources-clean-btn subtle" onClick={() => setToggleTarget(item)}>
                        {item.status === "active" ? "Tạm ngưng" : "Kích hoạt"}
                      </button>
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="provider-resources-clean-empty">Không có tài nguyên phù hợp với bộ lọc hiện tại.</div>
            )}
          </div>
        </div>

        <div className="provider-resources-clean-side">
          <section className="provider-resources-clean-preview-panel">
            <div className="provider-resources-clean-section-head compact">
              <div>
                <span className="provider-resources-clean-eyebrow small">Xem trước tài nguyên</span>
                <h2>Card nội bộ & độ hoàn thiện hồ sơ</h2>
              </div>
              <span className="provider-resources-clean-count">{getCompletion(previewResource)}%</span>
            </div>

            <div className="provider-resources-clean-preview-card">
              <div className="provider-resources-clean-preview-image">
                <img src={resolveAssetUrl(previewResource.image_url, IMAGE_PLACEHOLDER)} alt={previewResource.name || "Tài nguyên"} />
              </div>

              <div className="provider-resources-clean-preview-content">
                <div className="provider-resources-clean-preview-top">
                  <span className={`provider-resources-clean-badge ${getStatusMeta(previewResource.status).tone}`}>
                    {getStatusMeta(previewResource.status).label}
                  </span>
                  <span className="provider-resources-clean-completion">{getCompletion(previewResource)}%</span>
                </div>

                <h3>{previewResource.name || "Tên tài nguyên"}</h3>

                <div className="provider-resources-clean-preview-grid">
                  <div>
                    <span>Loại</span>
                    <strong>{previewResource.resource_type || "Chưa khai báo"}</strong>
                  </div>
                  <div>
                    <span>{isSpatialResourceType(previewResource.resource_type) ? "Khu vực" : "Phân nhóm"}</span>
                    <strong>{getLocationLabel(previewResource)}</strong>
                  </div>
                  <div>
                    <span>{isSpatialResourceType(previewResource.resource_type) ? "Sức chứa" : "Định mức"}</span>
                    <strong>{getCapacityLabel(previewResource)}</strong>
                  </div>
                  <div>
                    <span>Trạng thái</span>
                    <strong>{getStatusMeta(previewResource.status).label}</strong>
                  </div>
                </div>

                <p>{previewResource.notes || "Thêm ghi chú vận hành để đội ngũ biết cách dùng tài nguyên này."}</p>
              </div>
            </div>
          </section>

          <section className="provider-resources-clean-detail-panel">
            <div className="provider-resources-clean-section-head compact">
              <div>
                <span className="provider-resources-clean-eyebrow small">Checklist vận hành</span>
                <h2>Mức sẵn sàng đưa vào điều phối</h2>
              </div>
            </div>

            <div className="provider-resources-clean-checklist">
              {checklist.map((item) => (
                <div key={item.label} className={`provider-resources-clean-check ${item.ok ? "ok" : "pending"}`}>
                  <span>{item.ok ? "Đã có" : "Cần bổ sung"}</span>
                  <strong>{item.label}</strong>
                </div>
              ))}
            </div>
          </section>
        </div>
      </section>

      <WorkspaceModal
        open={editorOpen}
        onClose={() => {
          setEditorOpen(false);
          resetForm();
        }}
        size="lg"
        title={editingId ? "Cập nhật tài nguyên" : "Thêm tài nguyên mới"}
        subtitle="Phòng / studio sẽ cần khu vực và sức chứa; thiết bị / dụng cụ sẽ tự ẩn các trường không cần thiết"
        footer={
          <>
            <button
              type="button"
              className="provider-resources-clean-btn"
              onClick={() => {
                setEditorOpen(false);
                resetForm();
              }}
            >
              Đóng
            </button>
            <button type="submit" form="provider-resources-clean-form" className="provider-resources-clean-btn primary" disabled={saving}>
              {saving ? "Đang lưu..." : editingId ? "Lưu cập nhật" : "Tạo tài nguyên"}
            </button>
          </>
        }
      >
        <form id="provider-resources-clean-form" className="provider-resources-clean-form" onSubmit={handleSubmit}>
          {(() => {
            const requiresLocationAndCapacity = isSpatialResourceType(form.resource_type);
            return (
              <>
          <div className="provider-resources-clean-form-grid two">
            <label>
              Tên tài nguyên
              <input value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} placeholder="Ví dụ: Phòng studio A" required />
            </label>
            <label>
              Loại tài nguyên
              <input
                value={form.resource_type}
                onChange={(event) => setForm((prev) => ({ ...prev, resource_type: event.target.value }))}
                placeholder="Phòng chụp, studio, máy ảnh, kéo cắt tóc, xe máy..."
                required
              />
              <small>
                Nếu là phòng / studio thì hệ thống sẽ hỏi thêm khu vực và sức chứa. Nếu là thiết bị / dụng cụ như máy ảnh,
                kéo, quần áo, ô tô, xe máy... hệ thống sẽ tự ẩn các trường đó.
              </small>
            </label>
          </div>

          <div className={`provider-resources-clean-form-grid ${requiresLocationAndCapacity ? "three" : "one"}`}>
            {requiresLocationAndCapacity ? (
              <>
                <label>
                  Khu vực / vị trí
                  <input value={form.zone} onChange={(event) => setForm((prev) => ({ ...prev, zone: event.target.value }))} placeholder="Tầng 2 · Khu studio 1" required />
                </label>
                <label>
                  Sức chứa
                  <input
                    type="number"
                    min="1"
                    value={form.capacity}
                    onChange={(event) => setForm((prev) => ({ ...prev, capacity: Math.max(1, Number(event.target.value || 1)) }))}
                  />
                </label>
              </>
            ) : (
              <div>
                <small>
                  Loại tài nguyên này được hiểu là thiết bị / dụng cụ nên không cần nhập khu vực và sức chứa. Hệ thống sẽ tự
                  lưu sức chứa mặc định là 1.
                </small>
              </div>
            )}
            <label>
              Trạng thái
              <select value={form.status} onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}>
                <option value="active">Đang hoạt động</option>
                <option value="inactive">Tạm dừng</option>
              </select>
            </label>
          </div>

          <label>
            Ghi chú vận hành
            <textarea
              rows="4"
              value={form.notes}
              onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
              placeholder="Ví dụ: chỉ dùng cho concept tối màu, tránh xếp trùng booking có trẻ nhỏ..."
            />
          </label>

          <div className="provider-resources-clean-upload-box">
            <div>
              <span>Ảnh đại diện tài nguyên</span>
              <small>Dùng ảnh thật để nhân sự điều phối nhận diện nhanh hơn.</small>
            </div>
            <div className="provider-resources-clean-upload-actions">
              <button
                type="button"
                className="provider-resources-clean-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingImage}
              >
                {uploadingImage ? "Đang tải ảnh..." : form.image_url ? "Đổi ảnh" : "Tải ảnh lên"}
              </button>
              {form.image_url ? (
                <button type="button" className="provider-resources-clean-btn subtle" onClick={() => setForm((prev) => ({ ...prev, image_url: "" }))}>
                  Xóa ảnh
                </button>
              ) : null}
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={handleImageUpload} />
            <div className="provider-resources-clean-upload-preview">
              <img src={resolveAssetUrl(form.image_url, IMAGE_PLACEHOLDER)} alt="Xem trước tài nguyên" />
            </div>
          </div>
              </>
            );
          })()}
        </form>
      </WorkspaceModal>

      <ConfirmModal
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={() => toggleTarget && handleToggle(toggleTarget)}
        title={toggleTarget?.status === "active" ? "Tạm ngưng tài nguyên này?" : "Kích hoạt lại tài nguyên?"}
        description={
          toggleTarget?.status === "active"
            ? "Tài nguyên sẽ tạm rút khỏi điều phối booking cho tới khi bạn bật lại."
            : "Tài nguyên sẽ xuất hiện trở lại trong quá trình phân công và điều phối."
        }
        confirmText={toggleTarget?.status === "active" ? "Tạm ngưng" : "Kích hoạt"}
        tone={toggleTarget?.status === "active" ? "danger" : "primary"}
      />
    </div>
  );
}
