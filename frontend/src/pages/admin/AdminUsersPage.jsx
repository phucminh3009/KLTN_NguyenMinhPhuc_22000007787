import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import StatCard from "../../components/StatCard";
import { formatDate, formatStatusLabel } from "../../utils/adminPresentation";
import { resolveAssetUrl, uploadImageFile } from "../../utils/uploads";

function normalise(value, fallback = "Chưa cập nhật") {
  return String(value || "").trim() || fallback;
}

function getInitials(name) {
  const text = String(name || "").trim();
  if (!text) return "ND";
  return text
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function getRoleLabel(role) {
  const map = {
    admin: "Quản trị viên",
    partner: "Đối tác",
    customer: "Khách hàng",
    staff: "Nhân sự nội bộ",
    receptionist: "Lễ tân",
  };
  return map[String(role || "").toLowerCase()] || normalise(role, "Chưa phân loại");
}

function getRoleTone(role) {
  const value = String(role || "").toLowerCase();
  if (value === "admin") return "primary";
  if (value === "partner") return "warning";
  if (value === "staff" || value === "receptionist") return "success";
  return "neutral";
}

function getStatusTone(status) {
  const value = String(status || "").toLowerCase();
  if (value === "active" || value === "enabled") return "success";
  if (value === "locked" || value === "blocked") return "danger";
  if (value === "pending") return "warning";
  return "neutral";
}

function isActiveStatus(status) {
  return ["active", "enabled"].includes(String(status || "").toLowerCase());
}

function isLockedStatus(status) {
  return ["locked", "blocked"].includes(String(status || "").toLowerCase());
}

function getLastActiveLabel(item) {
  return item?.last_login_at ? formatDate(item.last_login_at) : "Chưa có đăng nhập";
}

function getSecurityScore(item) {
  let score = 45;
  if (item?.email) score += 15;
  if (item?.phone) score += 10;
  if (item?.last_login_at) score += 10;
  if (isActiveStatus(item?.status)) score += 10;
  if (item?.business_name) score += 10;
  return Math.min(100, score);
}

function getAccountNote(item) {
  const role = getRoleLabel(item?.role).toLowerCase();
  const status = formatStatusLabel(item?.status || "active").toLowerCase();
  return `${normalise(item?.name, "Tài khoản")} đang thuộc nhóm ${role}, hiện ở trạng thái ${status} và được quản trị theo quyền truy cập, liên kết hồ sơ và hoạt động đăng nhập gần nhất.`;
}

export default function AdminUsersPage() {
  const [items, setItems] = useState(null);
  const [keyword, setKeyword] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  const [quickForm, setQuickForm] = useState({
    name: "",
    email: "",
    phone: "",
    role: "customer",
    status: "active",
    forcePasswordReset: true,
    avatar: "",
  });
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    async function load() {
      const response = await http.get("/admin/users");
      setItems(response.data.items || []);
    }
    load();
  }, []);

  const roles = useMemo(
    () => Array.from(new Set((items || []).map((item) => item.role).filter(Boolean))),
    [items],
  );

  const rows = useMemo(() => {
    const source = items || [];
    return source
      .filter((item) => {
        const haystack = [
          item?.name,
          item?.email,
          item?.phone,
          item?.role,
          item?.business_name,
        ]
          .join(" ")
          .toLowerCase();

        const matchesKeyword = !keyword || haystack.includes(keyword.toLowerCase());
        const matchesRole = roleFilter === "all" || String(item?.role || "").toLowerCase() === roleFilter;
        const matchesStatus = statusFilter === "all" || String(item?.status || "").toLowerCase() === statusFilter;
        return matchesKeyword && matchesRole && matchesStatus;
      })
      .sort((a, b) => {
        const activeDiff = Number(isActiveStatus(b?.status)) - Number(isActiveStatus(a?.status));
        if (activeDiff !== 0) return activeDiff;
        return new Date(b?.last_login_at || b?.created_at || 0) - new Date(a?.last_login_at || a?.created_at || 0);
      });
  }, [items, keyword, roleFilter, statusFilter]);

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


  async function handleAvatarUpload(file) {
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const uploaded = await uploadImageFile(file, "users");
      const nextUrl = uploaded.url || uploaded.relative_url || "";
      setQuickForm((prev) => ({ ...prev, avatar: nextUrl }));
    } catch (error) {
      console.error(error);
    } finally {
      setUploadingAvatar(false);
    }
  }

  const stats = useMemo(() => {
    const source = items || [];
    const active = source.filter((item) => isActiveStatus(item?.status)).length;
    const locked = source.filter((item) => isLockedStatus(item?.status)).length;
    const admins = source.filter((item) => String(item?.role || "").toLowerCase() === "admin").length;
    const partners = source.filter((item) => String(item?.role || "").toLowerCase() === "partner").length;
    const staff = source.filter((item) => ["staff", "receptionist"].includes(String(item?.role || "").toLowerCase())).length;

    const today = new Date();
    const todayLogins = source.filter((item) => {
      if (!item?.last_login_at) return false;
      const value = new Date(item.last_login_at);
      return (
        value.getFullYear() === today.getFullYear() &&
        value.getMonth() === today.getMonth() &&
        value.getDate() === today.getDate()
      );
    }).length;

    return {
      total: source.length,
      active,
      locked,
      admins,
      partners,
      staff,
      todayLogins,
    };
  }, [items]);

  if (!items) return <LoadingState label="Đang tải danh sách người dùng..." />;

  return (
    <div className="stack-list admin-page-stack admin-users-studio-page">
      <section className="dashboard-hero dashboard-hero-rich compact-dashboard-hero admin-hero-panel admin-users-studio-hero">
        <div className="admin-users-studio-copy">
          <span className="eyebrow">Quản lý tài khoản và quyền truy cập</span>
          <h2>Thiết kế lại khu người dùng theo kiểu studio quản trị rõ ràng, gọn và dễ vận hành</h2>
          <p>
            Tập trung vào ba việc quan trọng nhất: tạo tài khoản nhanh, lọc đúng nhóm quyền và xử lý trực tiếp hồ sơ
            người dùng đang xem. Bố cục mới ưu tiên cảm giác dashboard thật thay vì các ô rời rạc.
          </p>

          <div className="admin-users-studio-chip-row">
            <span className="admin-users-studio-chip">Tạo nhanh</span>
            <span className="admin-users-studio-chip">Lọc theo vai trò</span>
            <span className="admin-users-studio-chip">Xử lý trực tiếp</span>
          </div>
        </div>

        <div className="admin-users-studio-focus">
          <div className="admin-users-studio-focus-head">
            <strong>Việc cần ưu tiên</strong>
            <span className="admin-users-studio-pill">{stats.locked} tài khoản cần rà soát</span>
          </div>

          <ul className="admin-users-studio-focus-list">
            <li>Kiểm tra các tài khoản đang bị khóa hoặc chờ kích hoạt.</li>
            <li>Rà soát nhóm admin và nhân sự nội bộ để tránh sai quyền.</li>
            <li>Xác minh tài khoản đối tác mới trước khi cho vào luồng vận hành.</li>
          </ul>
        </div>
      </section>

      <div className="stats-grid admin-kpi-grid admin-users-studio-stat-grid">
        <StatCard label="Tổng người dùng" value={stats.total} hint="Tất cả tài khoản đang có trên hệ thống" />
        <StatCard label="Đang hoạt động" value={stats.active} tone="success" hint="Có thể đăng nhập bình thường" />
        <StatCard label="Đã khóa" value={stats.locked} tone="danger" hint="Cần mở lại hoặc kiểm tra" />
        <StatCard label="Quản trị viên" value={stats.admins} hint="Tài khoản điều hành hệ thống" />
        <StatCard label="Đối tác" value={stats.partners} hint="Chủ cửa hàng / hồ sơ doanh nghiệp" />
        <StatCard label="Nhân sự nội bộ" value={stats.staff} hint="Staff và lễ tân có quyền riêng" />
        <StatCard label="Đăng nhập hôm nay" value={stats.todayLogins} tone="warning" hint="Tài khoản có hoạt động trong ngày" />
      </div>

      <section className="admin-users-studio-main">
        <div className="admin-users-studio-left">
          <section className="card admin-users-studio-create-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Tạo nhanh</span>
                <h3>Tạo tài khoản hệ thống mới</h3>
              </div>
              <span className="status-badge neutral">Admin only</span>
            </div>

            <div className="admin-users-studio-form-grid">
              <label>
                Họ tên
                <input
                  value={quickForm.name}
                  onChange={(e) => setQuickForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Nhập họ tên"
                />
              </label>

              <label>
                Email đăng nhập
                <input
                  value={quickForm.email}
                  onChange={(e) => setQuickForm((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="email@domain.com"
                />
              </label>

              <label>
                Số điện thoại
                <input
                  value={quickForm.phone}
                  onChange={(e) => setQuickForm((prev) => ({ ...prev, phone: e.target.value }))}
                  placeholder="09xx xxx xxx"
                />
              </label>

              <label>
                Vai trò
                <select
                  value={quickForm.role}
                  onChange={(e) => setQuickForm((prev) => ({ ...prev, role: e.target.value }))}
                >
                  <option value="customer">Khách hàng</option>
                  <option value="partner">Đối tác</option>
                  <option value="staff">Nhân sự nội bộ</option>
                  <option value="receptionist">Lễ tân</option>
                  <option value="admin">Quản trị viên</option>
                </select>
              </label>

              <label>
                Trạng thái khởi tạo
                <select
                  value={quickForm.status}
                  onChange={(e) => setQuickForm((prev) => ({ ...prev, status: e.target.value }))}
                >
                  <option value="active">Đang hoạt động</option>
                  <option value="pending">Chờ kích hoạt</option>
                  <option value="locked">Khóa tạm thời</option>
                </select>
              </label>

              <label>
                Ảnh đại diện / logo
                <input
                  value={quickForm.avatar}
                  onChange={(e) => setQuickForm((prev) => ({ ...prev, avatar: e.target.value }))}
                  placeholder="Dán link ảnh nếu đã có sẵn"
                />
              </label>

              <label>
                Tải ảnh từ máy
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => handleAvatarUpload(e.target.files?.[0])} />
                <small>{uploadingAvatar ? "Đang tải ảnh..." : "Ảnh tải lên sẽ được lưu thật trên máy chủ."}</small>
              </label>
            </div>

            <div className="admin-users-studio-create-foot">
              <label className="admin-users-studio-check">
                <input
                  type="checkbox"
                  checked={quickForm.forcePasswordReset}
                  onChange={(e) =>
                    setQuickForm((prev) => ({ ...prev, forcePasswordReset: e.target.checked }))
                  }
                />
                <span>Buộc đổi mật khẩu ở lần đăng nhập đầu tiên</span>
              </label>

              <div className="admin-users-studio-action-row">
                <button type="button" className="button primary">Tạo tài khoản</button>
                <button type="button" className="button secondary">Đặt lại form</button>
              </div>
            </div>
          </section>

          <section className="card admin-users-studio-filter-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Bộ lọc</span>
                <h3>Rà soát nhanh danh sách người dùng</h3>
              </div>
            </div>

            <div className="admin-users-studio-filter-grid">
              <label>
                Từ khóa
                <input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Tên, email, số điện thoại, tên cửa hàng..."
                />
              </label>

              <label>
                Vai trò
                <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                  <option value="all">Tất cả</option>
                  {roles.map((role) => (
                    <option key={role} value={String(role).toLowerCase()}>
                      {getRoleLabel(role)}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Trạng thái
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">Tất cả</option>
                  <option value="active">Đang hoạt động</option>
                  <option value="pending">Chờ kích hoạt</option>
                  <option value="locked">Đã khóa</option>
                  <option value="blocked">Bị chặn</option>
                </select>
              </label>
            </div>

            <div className="admin-users-studio-pill-row">
              <button type="button" className={`button ${roleFilter === "all" ? "primary" : "secondary"} button-small`} onClick={() => setRoleFilter("all")}>Toàn bộ vai trò</button>
              <button type="button" className={`button ${roleFilter === "admin" ? "primary" : "secondary"} button-small`} onClick={() => setRoleFilter("admin")}>Quản trị viên</button>
              <button type="button" className={`button ${roleFilter === "partner" ? "primary" : "secondary"} button-small`} onClick={() => setRoleFilter("partner")}>Đối tác</button>
              <button type="button" className={`button ${roleFilter === "staff" ? "primary" : "secondary"} button-small`} onClick={() => setRoleFilter("staff")}>Nhân sự nội bộ</button>
              <button type="button" className={`button ${roleFilter === "customer" ? "primary" : "secondary"} button-small`} onClick={() => setRoleFilter("customer")}>Khách hàng</button>
            </div>
          </section>

          <section className="card admin-users-studio-list-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Danh sách người dùng</span>
                <h3>Hàng đợi quản trị tài khoản</h3>
              </div>
              <span className="status-badge neutral">{rows.length} tài khoản</span>
            </div>

            {rows.length ? (
              <div className="admin-users-studio-list">
                {rows.map((item) => (
                  <article
                    key={item.id}
                    className={`admin-users-studio-list-item ${item.id === selectedId ? "is-active" : ""}`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="admin-users-studio-list-avatar">{item.avatar_url ? <img src={resolveAssetUrl(item.avatar_url)} alt={item.name} /> : getInitials(item.name)}</div>
                    <div className="admin-users-studio-list-body">
                      <div className="admin-users-studio-list-head">
                        <h4>{normalise(item.name)}</h4>
                        <span className={`status-badge ${getStatusTone(item.status)}`}>
                          {formatStatusLabel(item.status)}
                        </span>
                      </div>
                      <p>{normalise(item.email)}</p>
                      <div className="admin-users-studio-list-meta">
                        <span className={`status-badge ${getRoleTone(item.role)}`}>{getRoleLabel(item.role)}</span>
                        <span>{getLastActiveLabel(item)}</span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">Không có người dùng nào khớp bộ lọc hiện tại.</div>
            )}
          </section>
        </div>

        <div className="admin-users-studio-right">
          <section className="card admin-users-studio-detail-card">
            {selected ? (
              <>
                <div className="admin-users-studio-profile-top">
                  <div className="admin-users-studio-detail-avatar">{selected.avatar_url ? <img src={resolveAssetUrl(selected.avatar_url)} alt={selected.name} /> : getInitials(selected.name)}</div>
                  <div className="admin-users-studio-profile-copy">
                    <span className="eyebrow">Chi tiết tài khoản</span>
                    <h3>{normalise(selected.name)}</h3>
                    <p>{getAccountNote(selected)}</p>
                  </div>
                </div>

                <div className="admin-users-studio-security">
                  <div className="admin-users-studio-security-head">
                    <span>Mức ổn định hồ sơ</span>
                    <strong>{getSecurityScore(selected)}%</strong>
                  </div>
                  <div className="admin-users-studio-security-bar">
                    <span style={{ width: `${getSecurityScore(selected)}%` }} />
                  </div>
                </div>

                <div className="admin-users-studio-detail-grid">
                  <div className="admin-users-studio-detail-panel">
                    <span className="eyebrow">Thông tin đăng nhập</span>
                    <ul>
                      <li><strong>Email:</strong> {normalise(selected.email)}</li>
                      <li><strong>Số điện thoại:</strong> {normalise(selected.phone)}</li>
                      <li><strong>Lần đăng nhập cuối:</strong> {getLastActiveLabel(selected)}</li>
                      <li><strong>Ngày tạo:</strong> {formatDate(selected.created_at)}</li>
                    </ul>
                  </div>

                  <div className="admin-users-studio-detail-panel">
                    <span className="eyebrow">Quyền truy cập</span>
                    <ul>
                      <li><strong>Vai trò:</strong> {getRoleLabel(selected.role)}</li>
                      <li><strong>Trạng thái:</strong> {formatStatusLabel(selected.status)}</li>
                      <li><strong>Liên kết cửa hàng:</strong> {normalise(selected.business_name, "Không có")}</li>
                      <li><strong>Mức xử lý:</strong> Có thể reset hoặc đổi vai trò ngay</li>
                    </ul>
                  </div>
                </div>

                <div className="admin-users-studio-note-card">
                  <span className="eyebrow">Khuyến nghị</span>
                  <ul>
                    <li>Đổi mật khẩu ngay nếu tài khoản lâu chưa đăng nhập nhưng vẫn có quyền cao.</li>
                    <li>Khóa tạm nếu có dấu hiệu sai email, sai quyền hoặc trùng hồ sơ.</li>
                    <li>Rà soát liên kết cửa hàng trước khi chuyển vai trò thành đối tác.</li>
                  </ul>
                </div>

                <div className="admin-users-studio-quick-actions">
                  <button type="button" className="button primary">Đặt lại mật khẩu</button>
                  <button type="button" className="button secondary">Khóa tài khoản</button>
                  <button type="button" className="button secondary">Mở lại truy cập</button>
                  <button type="button" className="button secondary">Đổi vai trò</button>
                </div>
              </>
            ) : (
              <div className="empty-state">Chọn một tài khoản ở cột trái để xem chi tiết và thao tác quản trị.</div>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}
