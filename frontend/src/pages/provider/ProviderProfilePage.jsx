import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import LoadingState from "../../components/LoadingState";
import { http } from "../../api/http";
import {
  DEFAULT_IMAGE_PLACEHOLDER,
  resolveAssetUrl,
  uploadImageFile,
} from "../../utils/uploads";

const emptyForm = {
  name: "",
  category: "",
  phone: "",
  email: "",
  website: "",
  opening_hours: "",
  address: "",
  city: "TP. Hồ Chí Minh",
  district: "",
  short_description: "",
  description: "",
  logo_url: "",
  cover_image_url: "",
  store_code: "",
};

function normalizeBusiness(business) {
  return {
    ...emptyForm,
    ...(business || {}),
    city: business?.city || "TP. Hồ Chí Minh",
    logo_url: business?.logo_url || "",
    cover_image_url: business?.cover_image_url || "",
  };
}

function countFilled(values) {
  return values.filter((value) => {
    if (typeof value === "number") return true;
    return Boolean(String(value || "").trim());
  }).length;
}

function buildStoreCode(form) {
  if (String(form.store_code || "").trim()) return form.store_code;
  const city = (form.city || "store")
    .replace(/[^a-zA-ZÀ-ỹ0-9]/g, "")
    .slice(0, 4)
    .toUpperCase();
  const name = (form.name || "biz")
    .replace(/[^a-zA-ZÀ-ỹ0-9]/g, "")
    .slice(0, 6)
    .toUpperCase();
  return `${city || "STORE"}-${name || "BIZ"}`;
}

function formatPercent(value) {
  return `${Math.max(0, Math.min(100, Math.round(value || 0)))}%`;
}

function getChecklist(form) {
  return [
    { label: "Tên cửa hàng và lĩnh vực", ok: Boolean(form.name && form.category) },
    { label: "Số điện thoại và email", ok: Boolean(form.phone && form.email) },
    { label: "Địa chỉ và khu vực hoạt động", ok: Boolean((form.address || form.district) && form.city) },
    { label: "Giới thiệu ngắn", ok: Boolean(form.short_description) },
    { label: "Mô tả chi tiết", ok: Boolean(form.description) },
    { label: "Website hoặc kênh tham chiếu", ok: Boolean(form.website) },
  ];
}

function getTrustNotes(form) {
  return [
    {
      title: "Câu giới thiệu công khai",
      value:
        form.short_description ||
        "Nên thêm một câu ngắn để khách nhìn là hiểu ngay cửa hàng đang làm dịch vụ gì.",
    },
    {
      title: "Khu vực hiển thị",
      value: [form.district, form.city].filter(Boolean).join(", ") || "Chưa khai báo quận/huyện và thành phố.",
    },
    {
      title: "Giờ tiếp nhận booking",
      value: form.opening_hours || "Nên ghi rõ giờ hoạt động để tăng niềm tin và giảm nhầm lịch.",
    },
  ];
}

export default function ProviderProfilePage() {
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [services, setServices] = useState([]);
  const [staff, setStaff] = useState([]);
  const [resources, setResources] = useState([]);
  const [scheduleCount, setScheduleCount] = useState(0);
  const [uploading, setUploading] = useState({ logo: false, cover: false });
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordForm, setPasswordForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });

  const load = async () => {
    setLoading(true);
    try {
      const [profileRes, servicesRes, staffRes] = await Promise.all([
        http.get("/provider/profile"),
        http.get("/provider/services"),
        http.get("/provider/staff"),
      ]);

      setForm(normalizeBusiness(profileRes.data?.business));
      setResources(Array.isArray(profileRes.data?.resources) ? profileRes.data.resources : []);
      setScheduleCount(Number(profileRes.data?.scheduleCount || 0));
      setServices(Array.isArray(servicesRes.data?.items) ? servicesRes.data.items : []);
      setStaff(Array.isArray(staffRes.data?.items) ? staffRes.data.items : []);
      setMessage("");
    } catch (error) {
      setMessage(
        error?.response?.data?.message ||
          error?.message ||
          "Không thể tải hồ sơ doanh nghiệp. Vui lòng kiểm tra lại API provider/profile."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(() => setMessage(""), 2800);
    return () => window.clearTimeout(timer);
  }, [message]);

  const completion = useMemo(() => {
    const fields = [
      form.name,
      form.category,
      form.phone,
      form.email,
      form.website,
      form.opening_hours,
      form.address,
      form.city,
      form.district,
      form.short_description,
      form.description,
      form.logo_url,
      form.cover_image_url,
    ];
    return Math.round((countFilled(fields) / fields.length) * 100);
  }, [form]);

  const serviceStats = useMemo(() => {
    const total = services.length;
    const active = services.filter((item) => item.status === "active").length;
    const featured = services.filter((item) => Number(item.featured) === 1).length;
    return { total, active, featured };
  }, [services]);

  const staffStats = useMemo(() => {
    const total = staff.length;
    const active = staff.filter((item) => item.status === "active").length;
    const portal = staff.filter((item) => item.portal_enabled || item.has_portal || item.user_id).length;
    return { total, active, portal };
  }, [staff]);

  const resourceStats = useMemo(() => {
    const total = resources.length;
    const active = resources.filter((item) => item.status !== "inactive").length;
    const capacity = resources.reduce((sum, item) => sum + Number(item.capacity || 1), 0);
    return { total, active, capacity };
  }, [resources]);

  const highlightStats = useMemo(
    () => [
      {
        label: "Hoàn thiện hồ sơ",
        value: formatPercent(completion),
        hint: "Độ sẵn sàng để hiển thị công khai chuyên nghiệp.",
      },
      {
        label: "Dịch vụ đang mở",
        value: serviceStats.active,
        hint: `${serviceStats.total} dịch vụ đã khai báo`,
      },
      {
        label: "Nhân sự hoạt động",
        value: staffStats.active,
        hint: `${staffStats.portal} tài khoản nội bộ đã bật`,
      },
      {
        label: "Tài nguyên khả dụng",
        value: resourceStats.active,
        hint: `${resourceStats.capacity} sức chứa tổng`,
      },
    ],
    [completion, resourceStats.active, resourceStats.capacity, serviceStats.active, serviceStats.total, staffStats.active, staffStats.portal]
  );

  const checklist = useMemo(() => getChecklist(form), [form]);
  const trustNotes = useMemo(() => getTrustNotes(form), [form]);
  const topResources = useMemo(() => resources.slice(0, 4), [resources]);

  const visibleSignals = useMemo(
    () => [
      { label: "Mã cửa hàng", value: buildStoreCode(form) },
      {
        label: "Khu vực hiển thị",
        value: [form.district, form.city].filter(Boolean).join(", ") || "Đang cập nhật",
      },
      { label: "Liên hệ nhanh", value: form.phone || "Chưa có số điện thoại" },
      { label: "Website", value: form.website || "Chưa khai báo" },
    ],
    [form]
  );

  async function handleImageUpload(field, file) {
    if (!file) return;
    const key = field === "logo_url" ? "logo" : "cover";
    const folder = key === "logo" ? "business-logos" : "business-covers";
    setUploading((prev) => ({ ...prev, [key]: true }));
    try {
      const uploaded = await uploadImageFile(file, folder);
      const nextForm = { ...form, [field]: uploaded?.url || uploaded?.relative_url || "" };
      setForm(nextForm);
      const response = await http.put("/provider/profile", nextForm);
      setForm(normalizeBusiness(response.data?.business || nextForm));
      setMessage("Đã tải ảnh và lưu hồ sơ doanh nghiệp.");
    } catch (error) {
      setMessage(error?.response?.data?.message || error?.message || "Không thể tải ảnh lên.");
    } finally {
      setUploading((prev) => ({ ...prev, [key]: false }));
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      const payload = {
        name: form.name,
        category: form.category,
        phone: form.phone,
        email: form.email,
        website: form.website,
        opening_hours: form.opening_hours,
        address: form.address,
        city: form.city,
        district: form.district,
        short_description: form.short_description,
        description: form.description,
        logo_url: form.logo_url,
        cover_image_url: form.cover_image_url,
        store_code: form.store_code,
      };
      const response = await http.put("/provider/profile", payload);
      setForm(normalizeBusiness(response.data?.business || payload));
      setMessage(response.data?.message || "Đã lưu hồ sơ doanh nghiệp.");
    } catch (error) {
      setMessage(error?.response?.data?.message || "Không thể lưu hồ sơ doanh nghiệp.");
    }
  }

  async function handleChangePassword(event) {
    event.preventDefault();
    setPasswordMessage("");

    if (!passwordForm.current_password || !passwordForm.new_password) {
      setPasswordMessage("Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.");
      return;
    }

    if (String(passwordForm.new_password).length < 6) {
      setPasswordMessage("Mật khẩu mới cần có ít nhất 6 ký tự.");
      return;
    }

    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setPasswordMessage("Mật khẩu xác nhận chưa khớp.");
      return;
    }

    try {
      setSavingPassword(true);
      const response = await http.post("/auth/change-password", {
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password,
      });
      setPasswordMessage(response.data?.message || "Đã đổi mật khẩu đăng nhập đối tác.");
      setPasswordForm({ current_password: "", new_password: "", confirm_password: "" });
    } catch (error) {
      setPasswordMessage(error?.response?.data?.message || "Không thể đổi mật khẩu đăng nhập.");
    } finally {
      setSavingPassword(false);
    }
  }

  if (loading) return <LoadingState label="Đang tải hồ sơ doanh nghiệp..." />;

  return (
    <div className="provider-profile-clean-v3 stack-list">
      {message ? (
        <div className={`inline-message ${message.includes("Không") ? "error" : "success"}`}>
          {message}
        </div>
      ) : null}

      <section className="provider-profile-v3-hero card">
        <div className="provider-profile-v3-copy">
          <span className="eyebrow">Hồ sơ doanh nghiệp</span>
          <h2>Hồ sơ rõ ràng để cửa hàng nhìn chuyên nghiệp hơn, khách tin hơn và đội ngũ dễ vận hành hơn.</h2>
          <p>
            Đây là nơi chuẩn hóa thông tin công khai, hình ảnh thương hiệu và các tín hiệu vận hành chính.
            Khi hồ sơ đủ rõ, website public, booking và dashboard nội bộ sẽ đồng bộ và đáng tin hơn.
          </p>

          <div className="provider-profile-v3-actions">
            <NavLink to="/provider/services" className="button secondary">
              Quản lý dịch vụ
            </NavLink>
            <NavLink to="/provider/bookings" className="button secondary">
              Xem booking
            </NavLink>
            <NavLink to="/provider/resources" className="button tertiary">
              Quản lý tài nguyên
            </NavLink>
          </div>

          <div className="provider-profile-v3-chip-row">
            <span>{serviceStats.active} dịch vụ đang mở</span>
            <span>{staffStats.active} nhân sự hoạt động</span>
            <span>{resourceStats.active} tài nguyên dùng được</span>
            <span>{scheduleCount} ca làm việc</span>
          </div>
        </div>

        <aside className="provider-profile-v3-preview">
          <div className="provider-profile-v3-cover">
            <img
              src={resolveAssetUrl(form.cover_image_url, DEFAULT_IMAGE_PLACEHOLDER)}
              alt={form.name || "Ảnh cover doanh nghiệp"}
              onError={(event) => {
                event.currentTarget.src = DEFAULT_IMAGE_PLACEHOLDER;
              }}
            />
            <div className="provider-profile-v3-cover-badge">
              <span>{buildStoreCode(form)}</span>
              <strong>{form.city || "TP. Hồ Chí Minh"}</strong>
            </div>
          </div>

          <div className="provider-profile-v3-brand-row">
            <img
              src={resolveAssetUrl(form.logo_url, DEFAULT_IMAGE_PLACEHOLDER)}
              alt={form.name || "Logo doanh nghiệp"}
              onError={(event) => {
                event.currentTarget.src = DEFAULT_IMAGE_PLACEHOLDER;
              }}
            />
            <div>
              <strong>{form.name || "Tên doanh nghiệp"}</strong>
              <small>{form.category || "Lĩnh vực đang cập nhật"}</small>
            </div>
          </div>

          <div className="provider-profile-v3-progress-row">
            <div>
              <span>Hoàn thiện hồ sơ</span>
              <strong>{formatPercent(completion)}</strong>
            </div>
            <div>
              <span>Mục công khai</span>
              <strong>{checklist.filter((item) => item.ok).length}/8</strong>
            </div>
          </div>
          <div className="provider-profile-v3-progress">
            <span style={{ width: `${completion}%` }} />
          </div>
        </aside>
      </section>

      <section className="provider-profile-v3-metrics">
        {highlightStats.map((item) => (
          <article className="provider-profile-v3-metric" key={item.label}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <small>{item.hint}</small>
          </article>
        ))}
      </section>

      <section className="provider-profile-v3-layout">
        <form className="provider-profile-v3-form card" onSubmit={handleSubmit}>
          <div className="provider-profile-v3-section-head">
            <div>
              <span className="eyebrow">Thông tin công khai</span>
              <h3>Cập nhật hồ sơ hộ kinh doanh</h3>
            </div>
            <button type="submit" className="button primary">
              Lưu hồ sơ
            </button>
          </div>

          <div className="provider-profile-v3-grid">
            <label>
              Tên doanh nghiệp
              <input
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Ví dụ: Lumiere Studio Saigon"
              />
            </label>
            <label>
              Lĩnh vực hoạt động
              <input
                value={form.category}
                onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}
                placeholder="Ví dụ: Chụp ảnh & sự kiện"
              />
            </label>
            <label>
              Số điện thoại
              <input
                value={form.phone}
                onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
                placeholder="Số hotline chính"
              />
            </label>
            <label>
              Email
              <input
                value={form.email}
                onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                placeholder="contact@business.vn"
              />
            </label>
            <label>
              Website / fanpage
              <input
                value={form.website}
                onChange={(event) => setForm((prev) => ({ ...prev, website: event.target.value }))}
                placeholder="https://..."
              />
            </label>
            <label>
              Giờ hoạt động
              <input
                value={form.opening_hours}
                onChange={(event) => setForm((prev) => ({ ...prev, opening_hours: event.target.value }))}
                placeholder="08:00 - 21:00"
              />
            </label>
            <label className="span-2">
              Địa chỉ
              <input
                value={form.address}
                onChange={(event) => setForm((prev) => ({ ...prev, address: event.target.value }))}
                placeholder="Số nhà, đường, phường/xã"
              />
            </label>
            <label>
              Thành phố
              <input
                value={form.city || "TP. Hồ Chí Minh"}
                readOnly
                className="is-readonly"
                placeholder="TP. Hồ Chí Minh"
              />
              <small className="provider-profile-readonly-help">Thành phố được cố định là TP. Hồ Chí Minh để đồng bộ hiển thị phía khách hàng.</small>
            </label>
            <label>
              Quận/Huyện hoạt động
              <input
                value={form.district}
                onChange={(event) => setForm((prev) => ({ ...prev, district: event.target.value }))}
                placeholder="Chỉ nhập tên quận, ví dụ: Gò Vấp"
              />
              <small className="provider-profile-readonly-help">Chỉ nhập quận/huyện, hệ thống tự cố định thành phố là TP. Hồ Chí Minh.</small>
            </label>
            <label className="span-2">
              Giới thiệu ngắn
              <textarea
                rows="3"
                value={form.short_description}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, short_description: event.target.value }))
                }
                placeholder="Một đến hai câu mô tả ngắn để khách hiểu ngay cửa hàng đang phục vụ gì."
              />
            </label>
            <label className="span-2">
              Mô tả chi tiết
              <textarea
                rows="5"
                value={form.description}
                onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                placeholder="Mô tả chi tiết về nhóm dịch vụ, phong cách phục vụ, thế mạnh và trải nghiệm khách hàng."
              />
            </label>
            <label>
              Link logo
              <input
                value={form.logo_url}
                onChange={(event) => setForm((prev) => ({ ...prev, logo_url: event.target.value }))}
                placeholder="Dán link logo nếu có sẵn"
              />
            </label>
            <label>
              Link ảnh cover
              <input
                value={form.cover_image_url}
                onChange={(event) => setForm((prev) => ({ ...prev, cover_image_url: event.target.value }))}
                placeholder="Dán link ảnh bìa nếu có sẵn"
              />
            </label>
            <label>
              Tải logo từ máy
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(event) => handleImageUpload("logo_url", event.target.files?.[0])}
              />
              <small>{uploading.logo ? "Đang tải logo..." : "Chọn file logo để lưu trực tiếp."}</small>
            </label>
            <label>
              Tải ảnh cover từ máy
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(event) => handleImageUpload("cover_image_url", event.target.files?.[0])}
              />
              <small>{uploading.cover ? "Đang tải ảnh cover..." : "Chọn ảnh bìa thực tế của cửa hàng."}</small>
            </label>
          </div>
        </form>

        <div className="provider-profile-v3-side">
          <article className="provider-profile-v3-card card">
            <div className="provider-profile-v3-section-head compact">
              <div>
                <span className="eyebrow">Độ sẵn sàng công khai</span>
                <h3>Checklist hồ sơ</h3>
              </div>
            </div>
            <ul className="provider-profile-v3-checklist">
              {checklist.map((item) => (
                <li key={item.label} className={item.ok ? "ok" : "pending"}>
                  <span>{item.ok ? "Đủ" : "Thiếu"}</span>
                  <div>
                    <strong>{item.label}</strong>
                    <small>
                      {item.ok
                        ? "Đã có trong hồ sơ hiện tại."
                        : "Nên bổ sung để khách và đội vận hành nhìn rõ hơn."}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          </article>

          <article className="provider-profile-v3-card card">
            <div className="provider-profile-v3-section-head compact">
              <div>
                <span className="eyebrow">Nhìn từ phía khách</span>
                <h3>Tín hiệu thương hiệu</h3>
              </div>
            </div>
            <div className="provider-profile-v3-note-list">
              {trustNotes.map((item) => (
                <div className="provider-profile-v3-note-item" key={item.title}>
                  <span>{item.title}</span>
                  <p>{item.value}</p>
                </div>
              ))}
            </div>
          </article>

          <article className="provider-profile-v3-card card">
            <div className="provider-profile-v3-section-head compact">
              <div>
                <span className="eyebrow">Tín hiệu nội bộ</span>
                <h3>Dữ liệu liên quan</h3>
              </div>
            </div>
            <div className="provider-profile-v3-mini-grid">
              {visibleSignals.map((item) => (
                <div key={item.label}>
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                </div>
              ))}
            </div>
            <div className="provider-profile-v3-resource-list">
              {topResources.length ? (
                topResources.map((item) => (
                  <div key={item.id}>
                    <strong>{item.name}</strong>
                    <small>
                      {item.resource_type || "resource"} · {item.zone || "Khu vực đang cập nhật"}
                    </small>
                  </div>
                ))
              ) : (
                <div className="provider-profile-v3-empty">
                  Chưa có tài nguyên nào, bạn nên khai báo để điều phối booking chính xác hơn.
                </div>
              )}
            </div>
          </article>

          <article className="provider-profile-v3-card card provider-profile-v3-password-card">
            <div className="provider-profile-v3-section-head compact">
              <div>
                <span className="eyebrow">Bảo mật đăng nhập</span>
                <h3>Đổi mật khẩu đối tác</h3>
              </div>
            </div>
            <form className="provider-profile-v3-password-form" onSubmit={handleChangePassword}>
              <label>
                Mật khẩu hiện tại
                <input
                  type="password"
                  value={passwordForm.current_password}
                  onChange={(event) => setPasswordForm((prev) => ({ ...prev, current_password: event.target.value }))}
                  placeholder="Nhập mật khẩu hiện tại"
                />
              </label>
              <label>
                Mật khẩu mới
                <input
                  type="password"
                  value={passwordForm.new_password}
                  onChange={(event) => setPasswordForm((prev) => ({ ...prev, new_password: event.target.value }))}
                  placeholder="Tối thiểu 6 ký tự"
                />
              </label>
              <label>
                Xác nhận mật khẩu mới
                <input
                  type="password"
                  value={passwordForm.confirm_password}
                  onChange={(event) => setPasswordForm((prev) => ({ ...prev, confirm_password: event.target.value }))}
                  placeholder="Nhập lại mật khẩu mới"
                />
              </label>
              {passwordMessage ? (
                <div className={`inline-message ${passwordMessage.includes("Không") || passwordMessage.includes("chưa") ? "error" : "success"}`}>
                  {passwordMessage}
                </div>
              ) : null}
              <button type="submit" className="button secondary" disabled={savingPassword}>
                {savingPassword ? "Đang đổi mật khẩu..." : "Đổi mật khẩu"}
              </button>
            </form>
          </article>
        </div>
      </section>
    </div>
  );
}
