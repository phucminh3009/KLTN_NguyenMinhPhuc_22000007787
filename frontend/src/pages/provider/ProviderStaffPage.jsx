import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import { resolveAssetUrl, uploadImageFile } from "../../utils/uploads";

const emptyForm = {
  name: "",
  phone: "",
  email: "",
  specialty: "",
  status: "active",
  avatar_url: "",
  enable_portal: false,
  portal_role: "staff",
  initial_password: "123456",
};

const FALLBACK_PAYLOAD = {
  business: {
    name: "Lumiere Studio Saigon",
    category: "Chụp ảnh & sự kiện",
    district: "Quận 3",
    city: "TP. Hồ Chí Minh",
    email: "fitcare@lichhenso.vn",
  },
  items: [
    {
      id: 101,
      name: "Nguyễn Mai Trúc",
      phone: "0901 111 222",
      email: "maitruc@lumiere.vn",
      specialty: "Điều phối booking & chăm sóc khách",
      status: "active",
      avatar_url: "",
      enable_portal: 1,
      portal_role: "receptionist",
      upcoming_count: 6,
      completed_count: 28,
      last_booking_at: "2026-04-07 14:00",
    },
    {
      id: 102,
      name: "Lê Hoàng Duy",
      phone: "0902 333 444",
      email: "hoangduy@lumiere.vn",
      specialty: "Photographer cá nhân / gia đình",
      status: "active",
      avatar_url: "",
      enable_portal: 1,
      portal_role: "staff",
      upcoming_count: 4,
      completed_count: 19,
      last_booking_at: "2026-04-07 16:30",
    },
    {
      id: 103,
      name: "Trần Khánh Vy",
      phone: "0905 123 789",
      email: "khanhvy@lumiere.vn",
      specialty: "Makeup đi tiệc & lookbook",
      status: "active",
      avatar_url: "",
      enable_portal: 0,
      portal_role: "staff",
      upcoming_count: 3,
      completed_count: 14,
      last_booking_at: "2026-04-08 09:00",
    },
    {
      id: 104,
      name: "Phạm Minh Nhật",
      phone: "0908 666 999",
      email: "minhnhat@lumiere.vn",
      specialty: "Hậu kỳ, set up studio và ánh sáng",
      status: "inactive",
      avatar_url: "",
      enable_portal: 0,
      portal_role: "manager",
      upcoming_count: 0,
      completed_count: 11,
      last_booking_at: "2026-04-01 10:30",
    },
  ],
};

function formatCount(value) {
  return new Intl.NumberFormat("vi-VN").format(Number(value || 0));
}

function initials(name = "") {
  const parts = String(name || "NV").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() || "").join("") || "NV";
}

function roleLabel(role) {
  switch (role) {
    case "receptionist":
      return "Lễ tân / điều phối";
    case "manager":
      return "Quản lý nội bộ";
    default:
      return "Nhân viên phục vụ";
  }
}

function statusLabel(status) {
  return String(status || "").toLowerCase() === "active" ? "Đang hoạt động" : "Tạm ngưng";
}

function slugNamePart(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim();
}

function buildStaffEmailFromName(name = "") {
  const parts = slugNamePart(name)
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "";
  const picked = parts.length >= 2 ? parts.slice(-2) : parts;
  return `${picked.join("")}@staff.lichhenso.vn`;
}

function createFormFromItem(item) {
  return {
    name: item?.name || "",
    phone: item?.phone || "",
    email: item?.email || "",
    specialty: item?.specialty || "",
    status: item?.status || "active",
    avatar_url: item?.avatar_url || "",
    enable_portal: Boolean(item?.enable_portal),
    portal_role: item?.portal_role || "staff",
    initial_password: "123456",
  };
}

function StatCard({ label, value, hint, tone = "default" }) {
  return (
    <article className={`provider-staff-clean-stat ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </article>
  );
}

export default function ProviderStaffPage() {
  const [payload, setPayload] = useState(null);
  const [sourceMode, setSourceMode] = useState("api");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [activeId, setActiveId] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [staffForm, setStaffForm] = useState(emptyForm);
  const [emailTouched, setEmailTouched] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  async function load(preferredId = activeId) {
    try {
      const response = await Promise.race([
        http.get("/provider/staff"),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
      ]);
      const nextPayload = {
        business: response?.data?.business || null,
        items: Array.isArray(response?.data?.items) ? response.data.items : [],
      };
      const items = nextPayload.items || [];
      setPayload(nextPayload);
      const nextId = preferredId && items.some((item) => item.id === preferredId) ? preferredId : items[0]?.id || null;
      setActiveId(nextId);
      setSourceMode("api");
      setMessage("");
    } catch (error) {
      setPayload(FALLBACK_PAYLOAD);
      setActiveId((current) => current || FALLBACK_PAYLOAD.items[0]?.id || null);
      setSourceMode("fallback");
      setMessage("Đang hiển thị dữ liệu mẫu vì chưa lấy được danh sách nhân sự từ backend.");
    }
  }

  useEffect(() => {
    load();
  }, []);

  const items = payload?.items || [];
  const business = payload?.business || {};

  const stats = useMemo(() => {
    const total = items.length;
    const active = items.filter((item) => item.status === "active").length;
    const withPortal = items.filter((item) => item.enable_portal).length;
    const receptionists = items.filter((item) => item.portal_role === "receptionist").length;
    const capacity = items.reduce((sum, item) => sum + Number(item.upcoming_count || 0), 0);
    return { total, active, withPortal, receptionists, capacity };
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const haystack = `${item.name || ""} ${item.specialty || ""} ${item.email || ""}`.toLowerCase();
      const matchesSearch = haystack.includes(search.trim().toLowerCase());
      const matchesStatus = statusFilter === "all" ? true : item.status === statusFilter;
      const matchesRole = roleFilter === "all" ? true : item.portal_role === roleFilter;
      return matchesSearch && matchesStatus && matchesRole;
    });
  }, [items, search, statusFilter, roleFilter]);

  const activeStaff = useMemo(() => {
    return items.find((item) => item.id === activeId) || filteredItems[0] || items[0] || null;
  }, [items, filteredItems, activeId]);

  useEffect(() => {
    if (activeStaff && activeStaff.id !== activeId) setActiveId(activeStaff.id);
  }, [activeStaff, activeId]);

  const topSpecialties = useMemo(() => {
    const groups = new Map();
    items.forEach((item) => {
      const key = item.specialty || "Chưa phân loại";
      groups.set(key, (groups.get(key) || 0) + 1);
    });
    return [...groups.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [items]);

  function beginCreate() {
    setEditingId(null);
    setStaffForm(emptyForm);
    setEmailTouched(false);
    setEditorOpen(true);
    setMessage("");
  }

  function beginEdit(item) {
    setEditingId(item.id);
    setStaffForm(createFormFromItem(item));
    setEmailTouched(true);
    setEditorOpen(true);
    setMessage("");
  }

  async function handleAvatarUpload(file) {
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const uploaded = await uploadImageFile(file, "staff");
      setStaffForm((current) => ({
        ...current,
        avatar_url: uploaded.url || uploaded.relative_url || "",
      }));
      setMessage("Đã tải ảnh lên, bạn chỉ cần lưu lại nhân sự.");
    } catch (error) {
      setMessage(error.response?.data?.message || error.message || "Không thể tải ảnh đại diện.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    const generatedEmail = staffForm.email || buildStaffEmailFromName(staffForm.name);
    const payloadToSave = {
      ...staffForm,
      email: generatedEmail,
      portal_access: staffForm.enable_portal ? 1 : 0,
      enable_portal: staffForm.enable_portal ? 1 : 0,
      portal_password: staffForm.initial_password || "123456",
    };

    try {
      if (editingId) {
        const response = await http.put(`/provider/staff/${editingId}`, payloadToSave);
        setMessage(response.data?.message || "Đã cập nhật nhân sự.");
        setEditorOpen(false);
        setEditingId(null);
        setStaffForm(emptyForm);
        setEmailTouched(false);
        await load(editingId);
      } else {
        const response = await http.post("/provider/staff", payloadToSave);
        const createdId = response?.data?.item?.id || activeId;
        setMessage(response.data?.message || "Đã thêm nhân sự.");
        setEditorOpen(false);
        setEditingId(null);
        setStaffForm(emptyForm);
        setEmailTouched(false);
        await load(createdId);
      }
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể lưu nhân sự. Hãy kiểm tra lại API provider/staff.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(item) {
    const nextStatus = item.status === "active" ? "inactive" : "active";
    try {
      const response = await http.put(`/provider/staff/${item.id}`, {
        ...createFormFromItem(item),
        status: nextStatus,
        portal_access: item.enable_portal ? 1 : 0,
        enable_portal: item.enable_portal ? 1 : 0,
        portal_password: "123456",
      });
      setMessage(response.data?.message || `Đã chuyển trạng thái sang ${statusLabel(nextStatus).toLowerCase()}.`);
      await load(item.id);
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể cập nhật trạng thái nhân sự.");
    }
  }

  const completionChecks = useMemo(() => {
    const target = editingId ? staffForm : createFormFromItem(activeStaff || {});
    return [
      { label: "Có họ tên rõ ràng", ok: Boolean(target.name) },
      { label: "Có số điện thoại liên hệ", ok: Boolean(target.phone) },
      { label: "Có email làm việc", ok: Boolean(target.email) },
      { label: "Có chuyên môn / mô tả vai trò", ok: Boolean(target.specialty) },
      { label: "Đã chọn trạng thái làm việc", ok: Boolean(target.status) },
      { label: "Portal nội bộ đã bật nếu cần nhận booking", ok: !target.enable_portal || Boolean(target.portal_role) },
    ];
  }, [editingId, staffForm, activeStaff]);

  if (!payload) {
    return (
      <div className="provider-staff-clean-page">
        <section className="provider-staff-clean-hero provider-staff-clean-skeleton" />
        <section className="provider-staff-clean-panel provider-staff-clean-skeleton" />
      </div>
    );
  }

  return (
    <div className="provider-staff-clean-page">
      {message ? (
        <div className={`provider-staff-clean-alert ${message.includes("Không thể") ? "error" : "success"}`}>{message}</div>
      ) : null}

      <section className="provider-staff-clean-hero">
        <div className="provider-staff-clean-copy">
          <span className="provider-staff-clean-eyebrow">Nhân sự đối tác</span>
          <h1>Đội ngũ gọn gàng hơn, dễ phân công hơn và vẫn đủ chỗ để vận hành thật.</h1>
          <p>
            Gom danh sách nhân sự, trạng thái làm việc, quyền portal nội bộ và điều phối nhanh vào một bố cục vừa màn
            hình hơn để đối tác nhìn là biết ngay ai đang sẵn sàng nhận lịch.
          </p>

          <div className="provider-staff-clean-hero-actions">
            <button type="button" className="provider-staff-clean-btn primary" onClick={beginCreate}>
              Thêm nhân sự
            </button>
            <NavLink to="/provider/schedules" className="provider-staff-clean-btn subtle">
              Quản lý lịch làm việc
            </NavLink>
          </div>
        </div>

        <aside className="provider-staff-clean-summary">
          <h3>{business.name || "Cửa hàng đối tác"}</h3>
          <p>
            {(business.category || "Dịch vụ") + (business.district ? ` • ${business.district}` : "")}
            {business.city ? ` • ${business.city}` : ""}
          </p>

          <div className="provider-staff-clean-summary-grid">
            <div>
              <span>Nhân sự</span>
              <strong>{formatCount(stats.total)}</strong>
            </div>
            <div>
              <span>Đang hoạt động</span>
              <strong>{formatCount(stats.active)}</strong>
            </div>
            <div>
              <span>Có portal</span>
              <strong>{formatCount(stats.withPortal)}</strong>
            </div>
            <div>
              <span>Lịch sắp tới</span>
              <strong>{formatCount(stats.capacity)}</strong>
            </div>
          </div>

          {sourceMode === "fallback" ? (
            <small className="provider-staff-clean-note">Đang dùng dữ liệu mẫu để bạn ráp giao diện trước.</small>
          ) : (
            <small className="provider-staff-clean-note">Dữ liệu lấy trực tiếp từ provider/staff.</small>
          )}
        </aside>
      </section>

      <section className="provider-staff-clean-stats">
        <StatCard label="Tổng nhân sự" value={formatCount(stats.total)} hint="Toàn bộ hồ sơ đang quản lý" />
        <StatCard label="Đang hoạt động" value={formatCount(stats.active)} hint="Sẵn sàng nhận booking" tone="success" />
        <StatCard label="Portal nội bộ" value={formatCount(stats.withPortal)} hint="Có thể đăng nhập staff portal" tone="brand" />
        <StatCard label="Lễ tân / điều phối" value={formatCount(stats.receptionists)} hint="Nhóm hỗ trợ nhận lịch & xác nhận" tone="warning" />
      </section>

      <section className="provider-staff-clean-toolbar provider-staff-clean-panel">
        <div className="provider-staff-clean-toolbar-group grow">
          <label>Tìm nhanh</label>
          <input
            type="text"
            placeholder="Tên nhân sự, email hoặc chuyên môn"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <div className="provider-staff-clean-toolbar-group">
          <label>Trạng thái</label>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="all">Tất cả</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Tạm ngưng</option>
          </select>
        </div>

        <div className="provider-staff-clean-toolbar-group">
          <label>Vai trò</label>
          <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
            <option value="all">Tất cả vai trò</option>
            <option value="staff">Nhân viên phục vụ</option>
            <option value="receptionist">Lễ tân / điều phối</option>
            <option value="manager">Quản lý nội bộ</option>
          </select>
        </div>

        <div className="provider-staff-clean-toolbar-actions">
          <button type="button" className="provider-staff-clean-btn subtle" onClick={() => { setSearch(""); setStatusFilter("all"); setRoleFilter("all"); }}>
            Xóa lọc
          </button>
          <button type="button" className="provider-staff-clean-btn primary" onClick={beginCreate}>
            Tạo hồ sơ mới
          </button>
        </div>
      </section>

      <section className="provider-staff-clean-grid">
        <div className="provider-staff-clean-list provider-staff-clean-panel">
          <div className="provider-staff-clean-section-head">
            <div>
              <h2>Danh sách nhân sự</h2>
              <p>{formatCount(filteredItems.length)} hồ sơ phù hợp với bộ lọc hiện tại.</p>
            </div>
          </div>

          <div className="provider-staff-clean-list-items">
            {filteredItems.length ? (
              filteredItems.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`provider-staff-clean-list-item ${activeStaff?.id === item.id ? "active" : ""}`}
                  onClick={() => setActiveId(item.id)}
                >
                  <div className="provider-staff-clean-avatar">
                    {item.avatar_url ? (
                      <img src={resolveAssetUrl(item.avatar_url)} alt={item.name} />
                    ) : (
                      <span>{initials(item.name)}</span>
                    )}
                  </div>

                  <div className="provider-staff-clean-list-copy">
                    <div className="provider-staff-clean-row">
                      <strong>{item.name || "Nhân sự chưa đặt tên"}</strong>
                      <span className={`provider-staff-clean-badge ${item.status === "active" ? "success" : "warning"}`}>
                        {statusLabel(item.status)}
                      </span>
                    </div>
                    <p>{item.specialty || "Chưa có mô tả chuyên môn"}</p>
                    <div className="provider-staff-clean-meta">
                      <span>{roleLabel(item.portal_role)}</span>
                      <span>{item.enable_portal ? "Có portal" : "Chưa cấp portal"}</span>
                      <span>{formatCount(item.upcoming_count || 0)} lịch sắp tới</span>
                    </div>
                  </div>
                </button>
              ))
            ) : (
              <div className="provider-staff-clean-empty">Không có nhân sự phù hợp với bộ lọc hiện tại.</div>
            )}
          </div>
        </div>

        <aside className="provider-staff-clean-detail provider-staff-clean-panel">
          {activeStaff ? (
            <>
              <div className="provider-staff-clean-detail-top">
                <div className="provider-staff-clean-avatar large">
                  {activeStaff.avatar_url ? (
                    <img src={resolveAssetUrl(activeStaff.avatar_url)} alt={activeStaff.name} />
                  ) : (
                    <span>{initials(activeStaff.name)}</span>
                  )}
                </div>

                <div className="provider-staff-clean-detail-copy">
                  <h2>{activeStaff.name}</h2>
                  <p>{activeStaff.specialty || "Chưa có mô tả chuyên môn"}</p>
                  <div className="provider-staff-clean-meta wrap">
                    <span>{roleLabel(activeStaff.portal_role)}</span>
                    <span>{statusLabel(activeStaff.status)}</span>
                    <span>{activeStaff.enable_portal ? "Đã cấp portal nội bộ" : "Chưa cấp portal"}</span>
                  </div>
                </div>
              </div>

              <div className="provider-staff-clean-detail-grid">
                <div>
                  <span>Điện thoại</span>
                  <strong>{activeStaff.phone || "Chưa cập nhật"}</strong>
                </div>
                <div>
                  <span>Email</span>
                  <strong>{activeStaff.email || "Chưa cập nhật"}</strong>
                </div>
                <div>
                  <span>Lịch sắp tới</span>
                  <strong>{formatCount(activeStaff.upcoming_count || 0)}</strong>
                </div>
                <div>
                  <span>Đã hoàn tất</span>
                  <strong>{formatCount(activeStaff.completed_count || 0)}</strong>
                </div>
              </div>

              <div className="provider-staff-clean-detail-actions">
                <button type="button" className="provider-staff-clean-btn primary" onClick={() => beginEdit(activeStaff)}>
                  Chỉnh sửa hồ sơ
                </button>
                <button type="button" className="provider-staff-clean-btn subtle" onClick={() => handleToggle(activeStaff)}>
                  {activeStaff.status === "active" ? "Tạm ngưng nhân sự" : "Kích hoạt lại"}
                </button>
              </div>

              <div className="provider-staff-clean-checklist">
                <h3>Mức sẵn sàng hồ sơ</h3>
                {completionChecks.map((item) => (
                  <div key={item.label} className={`provider-staff-clean-check ${item.ok ? "ok" : ""}`}>
                    <span>{item.ok ? "✓" : "•"}</span>
                    <p>{item.label}</p>
                  </div>
                ))}
              </div>

              <div className="provider-staff-clean-mini-panels">
                <article>
                  <h4>Điểm cần chú ý</h4>
                  <ul>
                    <li>Ưu tiên cấp portal cho người cần nhận booking trực tiếp.</li>
                    <li>Gắn rõ chuyên môn để điều phối đúng loại dịch vụ.</li>
                    <li>Nhân sự tạm ngưng nên được ẩn khỏi ca làm việc mới.</li>
                  </ul>
                </article>

                <article>
                  <h4>Nhóm chuyên môn hiện có</h4>
                  <div className="provider-staff-clean-tags">
                    {topSpecialties.map(([label, value]) => (
                      <span key={label}>{label} · {value}</span>
                    ))}
                  </div>
                </article>
              </div>
            </>
          ) : (
            <div className="provider-staff-clean-empty">Chưa có nhân sự để hiển thị chi tiết.</div>
          )}
        </aside>
      </section>

      {editorOpen ? (
        <div className="provider-staff-clean-modal-backdrop" onClick={() => setEditorOpen(false)}>
          <div className="provider-staff-clean-modal" onClick={(event) => event.stopPropagation()}>
            <div className="provider-staff-clean-modal-head">
              <div>
                <span className="provider-staff-clean-eyebrow">Cập nhật đội ngũ</span>
                <h2>{editingId ? "Chỉnh sửa hồ sơ nhân sự" : "Thêm nhân sự mới"}</h2>
              </div>
              <button type="button" className="provider-staff-clean-icon-btn" onClick={() => setEditorOpen(false)}>
                ✕
              </button>
            </div>

            <form className="provider-staff-clean-form" onSubmit={handleSubmit}>
              <div className="provider-staff-clean-upload">
                <div className="provider-staff-clean-avatar xl">
                  {staffForm.avatar_url ? (
                    <img src={resolveAssetUrl(staffForm.avatar_url)} alt={staffForm.name || "Nhân sự"} />
                  ) : (
                    <span>{initials(staffForm.name)}</span>
                  )}
                </div>

                <label className="provider-staff-clean-upload-action">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => handleAvatarUpload(event.target.files?.[0])}
                    hidden
                  />
                  {uploadingAvatar ? "Đang tải ảnh..." : "Tải ảnh đại diện"}
                </label>
              </div>

              <div className="provider-staff-clean-form-grid">
                <label>
                  <span>Họ và tên</span>
                  <input
                    type="text"
                    value={staffForm.name}
                    onChange={(event) =>
                      setStaffForm((current) => {
                        const nextName = event.target.value;
                        const nextState = { ...current, name: nextName };
                        if (!emailTouched) {
                          nextState.email = buildStaffEmailFromName(nextName);
                        }
                        return nextState;
                      })
                    }
                    placeholder="Ví dụ: Nguyễn Mai Trúc"
                    required
                  />
                </label>

                <label>
                  <span>Điện thoại</span>
                  <input
                    type="text"
                    value={staffForm.phone}
                    onChange={(event) => setStaffForm((current) => ({ ...current, phone: event.target.value }))}
                    placeholder="090..."
                    required
                  />
                </label>

                <label>
                  <span>Email</span>
                  <input
                    type="email"
                    value={staffForm.email}
                    onChange={(event) => {
                      setEmailTouched(true);
                      setStaffForm((current) => ({ ...current, email: event.target.value }));
                    }}
                    placeholder="minhduc@staff.lichhenso.vn"
                    required
                  />
                </label>

                <label>
                  <span>Trạng thái</span>
                  <select
                    value={staffForm.status}
                    onChange={(event) => setStaffForm((current) => ({ ...current, status: event.target.value }))}
                  >
                    <option value="active">Đang hoạt động</option>
                    <option value="inactive">Tạm ngưng</option>
                  </select>
                </label>

                <label className="full">
                  <span>Chuyên môn / vai trò</span>
                  <input
                    type="text"
                    value={staffForm.specialty}
                    onChange={(event) => setStaffForm((current) => ({ ...current, specialty: event.target.value }))}
                    placeholder="Ví dụ: Điều phối booking, photographer, makeup..."
                    required
                  />
                </label>
              </div>

              <div className="provider-staff-clean-switches">
                <label className="provider-staff-clean-switch">
                  <input
                    type="checkbox"
                    checked={staffForm.enable_portal}
                    onChange={(event) => setStaffForm((current) => ({ ...current, enable_portal: event.target.checked }))}
                  />
                  <div>
                    <strong>Cấp portal nội bộ</strong>
                    <small>Cho phép nhân sự đăng nhập staff portal để xem lịch và cập nhật trạng thái.</small>
                  </div>
                </label>

                <label>
                  <span>Vai trò trên portal</span>
                  <select
                    value={staffForm.portal_role}
                    onChange={(event) => setStaffForm((current) => ({ ...current, portal_role: event.target.value }))}
                    disabled={!staffForm.enable_portal}
                  >
                    <option value="staff">Nhân viên phục vụ</option>
                    <option value="receptionist">Lễ tân / điều phối</option>
                    <option value="manager">Quản lý nội bộ</option>
                  </select>
                </label>

                {!editingId && staffForm.enable_portal ? (
                  <label>
                    <span>Mật khẩu khởi tạo</span>
                    <input
                      type="text"
                      value={staffForm.initial_password}
                      onChange={(event) => setStaffForm((current) => ({ ...current, initial_password: event.target.value }))}
                    />
                  </label>
                ) : null}
              </div>

              <div className="provider-staff-clean-modal-actions">
                <button type="button" className="provider-staff-clean-btn subtle" onClick={() => setEditorOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="provider-staff-clean-btn primary" disabled={submitting}>
                  {submitting ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Tạo nhân sự"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
