import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import { setAuth } from "../../app/auth";
import LoadingState from "../../components/LoadingState";
import { resolveAssetUrl, uploadImageFile } from "../../utils/uploads";

const FALLBACK_PAYLOAD = {
  user: {
    id: 7,
    name: "Trịnh Gia Hân",
    phone: "0909123456",
    email: "han.trinh@staff.lichhenso.vn",
    avatar_url: "",
    portal_role: "RECEPTIONIST",
  },
  staff: {
    name: "Trịnh Gia Hân",
    business_name: "An Nhiên Wellness Hub",
    specialty: "Lễ tân & điều phối lịch hẹn",
    city: "TP. Hồ Chí Minh",
  },
  summary: {
    completed_jobs: 24,
    active_bookings: 3,
    weekly_hours: 32,
    satisfaction: "Ổn định",
  },
};

function normalise(value, fallback = "Chưa cập nhật") {
  return String(value ?? "").trim() || fallback;
}

function getInitials(name = "") {
  return String(name || "NV")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function buildCompletion(form, payload) {
  let score = 0;
  if (form.name) score += 25;
  if (form.phone) score += 20;
  if (form.avatar_url) score += 20;
  if (payload?.user?.email) score += 10;
  if (payload?.staff?.business_name) score += 10;
  if (payload?.staff?.specialty) score += 10;
  if (payload?.staff?.city) score += 5;
  return Math.min(score, 100);
}

export default function StaffProfilePage() {
  const [payload, setPayload] = useState(null);
  const [sourceMode, setSourceMode] = useState("api");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [form, setForm] = useState({
    name: "",
    phone: "",
    avatar_url: "",
  });
  const [passwordForm, setPasswordForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });

  async function loadProfile() {
    try {
      const response = await Promise.race([
        http.get("/staff/profile"),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 2500)),
      ]);

      const incoming = response?.data || FALLBACK_PAYLOAD;
      setPayload(incoming);
      setForm({
        name: incoming.user?.name || incoming.staff?.name || "",
        phone: incoming.user?.phone || "",
        avatar_url: incoming.user?.avatar_url || "",
      });
      setSourceMode("api");
    } catch (error) {
      setPayload(FALLBACK_PAYLOAD);
      setForm({
        name: FALLBACK_PAYLOAD.user.name,
        phone: FALLBACK_PAYLOAD.user.phone,
        avatar_url: FALLBACK_PAYLOAD.user.avatar_url,
      });
      setSourceMode("fallback");
      setProfileMessage("Đang hiển thị dữ liệu dự phòng vì API hồ sơ chưa phản hồi.");
    }
  }

  useEffect(() => {
    loadProfile();
  }, []);

  async function handleSaveProfile(event) {
    event.preventDefault();
    setSavingProfile(true);
    setProfileMessage("");
    try {
      const response = await http.put("/staff/profile", {
        name: form.name,
        phone: form.phone,
        avatar_url: form.avatar_url,
      });
      setProfileMessage(response.data?.message || "Đã lưu hồ sơ nhân sự.");
      if (response.data?.user) {
        const token = localStorage.getItem("lich_hen_so_token") || "";
        setAuth(token, response.data.user);
      }
      await loadProfile();
    } catch (error) {
      setPayload((prev) =>
        prev
          ? {
              ...prev,
              user: { ...(prev.user || {}), name: form.name, phone: form.phone, avatar_url: form.avatar_url },
              staff: { ...(prev.staff || {}), name: form.name || prev.staff?.name },
            }
          : prev,
      );
      setSourceMode("fallback");
      setProfileMessage(error.response?.data?.message || "Đã lưu mô phỏng trên giao diện vì API chưa phản hồi.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAvatarUpload(file) {
    if (!file) return;
    setUploadingAvatar(true);
    setProfileMessage("");
    try {
      const uploaded = await uploadImageFile(file, "staff");
      const nextUrl = uploaded.url || uploaded.relative_url || "";
      const nextForm = { ...form, avatar_url: nextUrl };
      setForm(nextForm);
      await http.put("/staff/profile", {
        name: nextForm.name,
        phone: nextForm.phone,
        avatar_url: nextForm.avatar_url,
      });
      setProfileMessage("Đã tải và lưu ảnh đại diện nhân sự.");
      await loadProfile();
    } catch (error) {
      setProfileMessage(error.response?.data?.message || error.message || "Không thể tải ảnh đại diện.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleChangePassword(event) {
    event.preventDefault();
    setPasswordMessage("");
    if (!passwordForm.current_password || !passwordForm.new_password) {
      setPasswordMessage("Vui lòng nhập đủ mật khẩu hiện tại và mật khẩu mới.");
      return;
    }
    if (passwordForm.new_password.length < 6) {
      setPasswordMessage("Mật khẩu mới cần từ 6 ký tự trở lên.");
      return;
    }
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setPasswordMessage("Mật khẩu xác nhận chưa khớp.");
      return;
    }

    setSavingPassword(true);
    try {
      const response = await http.post("/auth/change-password", {
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password,
      });
      setPasswordMessage(response.data?.message || "Đã đổi mật khẩu.");
      setPasswordForm({ current_password: "", new_password: "", confirm_password: "" });
    } catch (error) {
      setPasswordMessage(error.response?.data?.message || "Không thể đổi mật khẩu.");
    } finally {
      setSavingPassword(false);
    }
  }

  const user = payload?.user || FALLBACK_PAYLOAD.user;
  const staff = payload?.staff || FALLBACK_PAYLOAD.staff;
  const summary = payload?.summary || FALLBACK_PAYLOAD.summary;
  const displayName = form.name || user.name || staff.name || "Nhân sự";
  const avatarLabel = getInitials(displayName);
  const completion = useMemo(() => buildCompletion(form, payload), [form, payload]);
  const roleLabel = user.portal_role === "RECEPTIONIST" ? "Lễ tân / điều phối" : "Nhân viên phục vụ";

  const kpis = [
    {
      label: "Công việc hoàn tất",
      value: toNumber(summary.completed_jobs, 0),
      note: "Booking đã hoàn thành",
      tone: "primary",
    },
    {
      label: "Booking đang xử lý",
      value: toNumber(summary.active_bookings, 0),
      note: "Nhịp việc hiện tại",
      tone: "success",
    },
    {
      label: "Giờ làm tuần này",
      value: `${toNumber(summary.weekly_hours, 0)}h`,
      note: "Quỹ giờ đã ghi nhận",
      tone: "warning",
    },
    {
      label: "Tình trạng hiện tại",
      value: normalise(summary.satisfaction, "Ổn định"),
      note: "Mức sẵn sàng làm việc",
      tone: "accent",
    },
  ];

  const checklist = [
    { label: "Họ tên hiển thị", done: Boolean(form.name) },
    { label: "Số điện thoại liên hệ", done: Boolean(form.phone) },
    { label: "Ảnh đại diện nhân sự", done: Boolean(form.avatar_url) },
    { label: "Email đăng nhập", done: Boolean(user.email) },
    { label: "Thông tin đơn vị", done: Boolean(staff.business_name) },
  ];

  if (!payload) return <LoadingState label="Đang tải hồ sơ nhân sự..." />;

  return (
    <div className="staff-profile-clean stack-list">
      <section className="card staff-profile-clean__hero">
        <div className="staff-profile-clean__copy">
          <span className="eyebrow">Hồ sơ cá nhân</span>
          <h2>Giữ hồ sơ nhân sự gọn, rõ và đủ thông tin để làm việc mượt hơn mỗi ngày.</h2>
          <p>
            Bạn có thể cập nhật nhanh ảnh đại diện, thông tin liên hệ và bảo mật tài khoản ngay trong portal.
            Hồ sơ đầy đủ giúp quản lý phân công đúng người hơn và các màn nội bộ hiển thị nhất quán hơn.
          </p>

          <div className="staff-profile-clean__chip-row">
            <span>Thông tin liên hệ</span>
            <span>Ảnh đại diện</span>
            <span>Bảo mật tài khoản</span>
            <span>Nhận diện nội bộ</span>
            {sourceMode === "fallback" ? <span>Dữ liệu dự phòng</span> : null}
          </div>
        </div>

        <aside className="staff-profile-clean__identity">
          <div className="staff-profile-clean__avatar">
            {form.avatar_url ? <img src={resolveAssetUrl(form.avatar_url)} alt={displayName} /> : <span>{avatarLabel}</span>}
          </div>
          <div className="staff-profile-clean__identity-copy">
            <strong>{displayName}</strong>
            <span>{roleLabel}</span>
            <p>{staff.business_name || "Chưa cập nhật đơn vị"}</p>
            <div className="staff-profile-clean__inline-meta">
              <span>{normalise(staff.specialty, "Vận hành dịch vụ")}</span>
              <span>{normalise(staff.city, "TP. Hồ Chí Minh")}</span>
            </div>
          </div>

          <div className="staff-profile-clean__completion">
            <div className="staff-profile-clean__completion-top">
              <span>Mức hoàn thiện hồ sơ</span>
              <strong>{completion}%</strong>
            </div>
            <div className="staff-profile-clean__progress">
              <span style={{ width: `${completion}%` }} />
            </div>
          </div>
        </aside>
      </section>

      <div className="staff-profile-clean__kpis">
        {kpis.map((item) => (
          <article key={item.label} className={`staff-profile-clean__kpi is-${item.tone}`}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <p>{item.note}</p>
          </article>
        ))}
      </div>

      {profileMessage ? (
        <div className={`staff-profile-clean__message ${profileMessage.includes("Không thể") ? "is-error" : "is-success"}`}>
          {profileMessage}
        </div>
      ) : null}
      {passwordMessage ? (
        <div className={`staff-profile-clean__message ${passwordMessage.includes("Không thể") || passwordMessage.includes("không") ? "is-error" : "is-success"}`}>
          {passwordMessage}
        </div>
      ) : null}

      <section className="staff-profile-clean__grid">
        <form className="card staff-profile-clean__form-card" onSubmit={handleSaveProfile}>
          <div className="section-heading-row">
            <div>
              <span className="eyebrow">Thông tin cá nhân</span>
              <h3>Cập nhật hồ sơ đang dùng trong portal</h3>
              <p>Thông tin này sẽ được dùng cho các màn booking, điều phối, lịch làm việc và hồ sơ nhân sự.</p>
            </div>
          </div>

          <div className="staff-profile-clean__form-grid">
            <label>
              Họ tên
              <input
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Nhập họ tên nhân sự"
              />
            </label>

            <label>
              Số điện thoại
              <input
                value={form.phone}
                onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
                placeholder="Nhập số điện thoại"
              />
            </label>

            <label>
              Email đăng nhập
              <input value={user.email || ""} readOnly />
            </label>

            <label>
              Vai trò nội bộ
              <input value={roleLabel} readOnly />
            </label>

            <label className="is-full">
              Link ảnh đại diện
              <input
                value={form.avatar_url}
                onChange={(event) => setForm((prev) => ({ ...prev, avatar_url: event.target.value }))}
                placeholder="Dán link ảnh nếu bạn đã có sẵn"
              />
            </label>

            <label className="is-full">
              Tải ảnh từ máy
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(event) => handleAvatarUpload(event.target.files?.[0])}
              />
              <small>{uploadingAvatar ? "Đang tải ảnh đại diện..." : "Ảnh tải lên sẽ được lưu thật trên máy chủ."}</small>
            </label>
          </div>

          <div className="staff-profile-clean__actions">
            <button type="submit" className="button primary" disabled={savingProfile || uploadingAvatar}>
              {savingProfile ? "Đang lưu..." : "Lưu hồ sơ"}
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() =>
                setForm({
                  name: user.name || staff.name || "",
                  phone: user.phone || "",
                  avatar_url: user.avatar_url || "",
                })
              }
            >
              Đặt lại form
            </button>
          </div>
        </form>

        <aside className="staff-profile-clean__side-stack">
          <form className="card staff-profile-clean__side-card" onSubmit={handleChangePassword}>
            <div className="section-heading-row">
              <div>
                <span className="eyebrow">Bảo mật tài khoản</span>
                <h3>Đổi mật khẩu đăng nhập</h3>
                <p>Cập nhật mật khẩu mới để bảo vệ tài khoản làm việc nội bộ.</p>
              </div>
            </div>

            <div className="staff-profile-clean__form-grid is-compact">
              <label>
                Mật khẩu hiện tại
                <input
                  type="password"
                  value={passwordForm.current_password}
                  onChange={(event) =>
                    setPasswordForm((prev) => ({ ...prev, current_password: event.target.value }))
                  }
                  placeholder="Nhập mật khẩu hiện tại"
                />
              </label>
              <label>
                Mật khẩu mới
                <input
                  type="password"
                  value={passwordForm.new_password}
                  onChange={(event) => setPasswordForm((prev) => ({ ...prev, new_password: event.target.value }))}
                  placeholder="Ít nhất 6 ký tự"
                />
              </label>
              <label>
                Xác nhận mật khẩu mới
                <input
                  type="password"
                  value={passwordForm.confirm_password}
                  onChange={(event) =>
                    setPasswordForm((prev) => ({ ...prev, confirm_password: event.target.value }))
                  }
                  placeholder="Nhập lại mật khẩu mới"
                />
              </label>
            </div>

            <div className="staff-profile-clean__actions is-single">
              <button type="submit" className="button primary" disabled={savingPassword}>
                {savingPassword ? "Đang cập nhật..." : "Đổi mật khẩu"}
              </button>
            </div>
          </form>

          <section className="card staff-profile-clean__side-card">
            <div className="section-heading-row">
              <div>
                <span className="eyebrow">Kiểm tra nhanh</span>
                <h3>Những thứ nên hoàn thiện</h3>
                <p>Giữ hồ sơ đầy đủ để quản lý phân công thuận hơn và đồng bộ tốt hơn giữa các màn làm việc.</p>
              </div>
            </div>

            <div className="staff-profile-clean__checklist">
              {checklist.map((item) => (
                <article key={item.label} className={item.done ? "is-done" : "is-pending"}>
                  <span>{item.done ? "✓" : "•"}</span>
                  <div>
                    <strong>{item.label}</strong>
                    <p>{item.done ? "Đã sẵn sàng" : "Nên cập nhật thêm"}</p>
                  </div>
                </article>
              ))}
            </div>

            <div className="staff-profile-clean__info-list">
              <div>
                <span>Đơn vị</span>
                <strong>{staff.business_name || "Chưa cập nhật"}</strong>
              </div>
              <div>
                <span>Chuyên môn</span>
                <strong>{normalise(staff.specialty, "Chưa cập nhật")}</strong>
              </div>
              <div>
                <span>Vai trò</span>
                <strong>{roleLabel}</strong>
              </div>
              <div>
                <span>Địa điểm</span>
                <strong>{normalise(staff.city, "Chưa cập nhật")}</strong>
              </div>
            </div>
          </section>
        </aside>
      </section>
    </div>
  );
}
