import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import { resolveAssetUrl, uploadImageFile } from "../../utils/uploads";

function completionScore(form, notificationSettings) {
  let total = 0;
  if (form.name) total += 25;
  if (form.phone) total += 20;
  if (form.avatar_url) total += 15;
  if (notificationSettings.email_enabled) total += 10;
  if (notificationSettings.browser_enabled) total += 10;
  if (notificationSettings.booking_enabled) total += 10;
  if (notificationSettings.payment_enabled) total += 5;
  if (notificationSettings.reminder_enabled) total += 5;
  return Math.min(total, 100);
}

function formatDateTime(value) {
  if (!value) return "-";
  try {
    return new Date(value).toLocaleString("vi-VN");
  } catch {
    return value;
  }
}

const notificationFields = [
  ["email_enabled", "Email", "Xác nhận lịch, đổi lịch, thông báo bảo mật và cập nhật ưu đãi qua email."],
  ["sms_enabled", "SMS", "Dùng cho nhắc lịch hoặc cập nhật quan trọng nếu số điện thoại đã xác thực."],
  ["browser_enabled", "Browser", "Hiển thị thông báo nổi ngay trên trình duyệt khi bạn đang làm việc."],
  ["booking_enabled", "Booking", "Báo khi đặt lịch mới, xác nhận lịch, đổi lịch hoặc hủy lịch."],
  ["payment_enabled", "Thanh toán", "Thông báo đặt cọc, thanh toán thành công và trạng thái giao dịch."],
  ["reminder_enabled", "Nhắc lịch", "Nhắc trước giờ phục vụ để bạn không bỏ lỡ lịch hẹn sắp tới."],
  ["marketing_enabled", "Khuyến mãi", "Nhận ưu đãi, mã giảm giá và gợi ý dịch vụ phù hợp theo hành vi đặt lịch."],
];

export default function CustomerProfilePage() {
  const [form, setForm] = useState({
    id: null,
    name: "",
    email: "",
    phone: "",
    avatar_url: "",
    role: "CUSTOMER",
  });
  const [passwordForm, setPasswordForm] = useState({ current_password: "", new_password: "" });
  const [notificationSettings, setNotificationSettings] = useState({
    email_enabled: 1,
    sms_enabled: 0,
    browser_enabled: 1,
    booking_enabled: 1,
    payment_enabled: 1,
    reminder_enabled: 1,
    marketing_enabled: 0,
    quiet_hours_start: "22:00",
    quiet_hours_end: "07:00",
  });
  const [devices, setDevices] = useState([]);
  const [profileMessage, setProfileMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [notificationMessage, setNotificationMessage] = useState("");
  const [browserPermission, setBrowserPermission] = useState(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [meResponse, preferenceResponse] = await Promise.all([
          http.get("/me"),
          http.get("/notification-preferences"),
        ]);

        setForm({
          id: meResponse.data.user.id || null,
          name: meResponse.data.user.name || "",
          email: meResponse.data.user.email || "",
          phone: meResponse.data.user.phone || "",
          avatar_url: meResponse.data.user.avatar_url || "",
          role: meResponse.data.user.role || "CUSTOMER",
        });

        setNotificationSettings((current) => ({
          ...current,
          ...(preferenceResponse.data.settings || {}),
        }));
        setDevices(preferenceResponse.data.devices || []);
      } catch (error) {
        setProfileMessage(error.response?.data?.message || "Không thể tải thông tin hồ sơ.");
      }
    }

    load();
  }, []);

  const profileCompletion = useMemo(
    () => completionScore(form, notificationSettings),
    [form, notificationSettings],
  );

  const enabledNotificationCount = useMemo(
    () => notificationFields.filter(([key]) => Number(notificationSettings[key]) === 1).length,
    [notificationSettings],
  );

  const checklist = useMemo(
    () => [
      {
        label: "Họ tên liên hệ",
        done: Boolean(form.name),
      },
      {
        label: "Số điện thoại nhận lịch",
        done: Boolean(form.phone),
      },
      {
        label: "Ảnh đại diện hồ sơ",
        done: Boolean(form.avatar_url),
      },
      {
        label: "Email nhận cập nhật",
        done: Number(notificationSettings.email_enabled) === 1,
      },
      {
        label: "Nhắc lịch tự động",
        done: Number(notificationSettings.reminder_enabled) === 1,
      },
    ],
    [form, notificationSettings],
  );

  async function saveProfile(event) {
    event.preventDefault();
    try {
      const response = await http.put("/me", {
        name: form.name,
        phone: form.phone,
        avatar_url: form.avatar_url,
      });
      setProfileMessage(response.data.message || "Đã lưu hồ sơ khách hàng.");
    } catch (error) {
      setProfileMessage(error.response?.data?.message || "Không thể lưu hồ sơ khách hàng.");
    }
  }

  async function handleAvatarUpload(file) {
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const uploaded = await uploadImageFile(file, "customers");
      const nextUrl = uploaded.url || uploaded.relative_url || "";
      const nextForm = { ...form, avatar_url: nextUrl };
      setForm(nextForm);
      await http.put("/me", { name: nextForm.name, phone: nextForm.phone, avatar_url: nextForm.avatar_url });
      setProfileMessage("Đã tải và lưu ảnh đại diện tài khoản.");
    } catch (error) {
      setProfileMessage(error.response?.data?.message || error.message || "Không thể tải ảnh đại diện.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    try {
      const response = await http.post("/auth/change-password", passwordForm);
      setPasswordMessage(response.data.message || "Đã đổi mật khẩu.");
      setPasswordForm({ current_password: "", new_password: "" });
    } catch (error) {
      setPasswordMessage(error.response?.data?.message || "Không thể đổi mật khẩu.");
    }
  }

  async function saveNotificationSettings(event) {
    event.preventDefault();
    try {
      const response = await http.put("/notification-preferences", notificationSettings);
      setNotificationSettings((current) => ({ ...current, ...(response.data.settings || {}) }));
      setNotificationMessage(response.data.message || "Đã lưu tuỳ chọn thông báo.");
    } catch (error) {
      setNotificationMessage(error.response?.data?.message || "Không thể lưu tuỳ chọn thông báo.");
    }
  }

  async function enableBrowserNotifications() {
    if (typeof Notification === "undefined") {
      setNotificationMessage("Trình duyệt này chưa hỗ trợ thông báo browser.");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setBrowserPermission(permission);
      const deviceStorageKey = `lhs-browser-device-${form.id || "guest"}`;
      const deviceKey =
        window.localStorage.getItem(deviceStorageKey) || `browser-${Date.now()}`;

      window.localStorage.setItem(deviceStorageKey, deviceKey);
      await http.post("/notifications/devices", {
        device_key: deviceKey,
        browser_label: navigator.userAgent,
        permission_state: permission,
        is_active: permission === "granted",
      });

      setNotificationSettings((current) => ({
        ...current,
        browser_enabled: permission === "granted" ? 1 : current.browser_enabled,
      }));

      const refreshed = await http.get("/notification-preferences");
      setDevices(refreshed.data.devices || []);
      setNotificationMessage(
        permission === "granted"
          ? "Đã bật thông báo trình duyệt."
          : "Bạn chưa cấp quyền thông báo trình duyệt.",
      );
    } catch (error) {
      setNotificationMessage(error.response?.data?.message || "Không thể kích hoạt thông báo trình duyệt.");
    }
  }

  const initials = String(form.name || "U").trim().charAt(0).toUpperCase();

  return (
    <div className="customer-profile-hub stack-list" style={{ gap: 24 }}>
      <section className="customer-profile-hub-hero card">
        <div className="customer-profile-hub-hero-copy">
          <span className="eyebrow">Hồ sơ khách hàng</span>
          <h2>Hoàn thiện hồ sơ, bảo mật tài khoản và kênh nhận cập nhật theo một trải nghiệm gọn, sang và dễ dùng hơn.</h2>
          <p>
            Hồ sơ đầy đủ giúp hệ thống xác nhận booking nhanh hơn, gửi nhắc lịch đúng kênh,
            theo dõi thanh toán rõ hơn và hỗ trợ bạn khi đổi lịch hoặc liên hệ cửa hàng.
          </p>

          <div className="customer-profile-hub-chip-row">
            <span>Hồ sơ đồng bộ với booking</span>
            <span>Nhắc lịch đa kênh</span>
            <span>Bảo mật tài khoản</span>
            <span>Thiết bị trình duyệt</span>
          </div>

          <div className="customer-profile-hub-checklist">
            {checklist.map((item) => (
              <div key={item.label} className={`customer-profile-hub-check ${item.done ? "is-done" : "is-pending"}`}>
                <span>{item.done ? "✓" : "•"}</span>
                <strong>{item.label}</strong>
              </div>
            ))}
          </div>
        </div>

        <aside className="customer-profile-hub-summary">
          <div className="customer-profile-hub-user">
            <div className="customer-profile-hub-avatar">
              {form.avatar_url ? <img src={resolveAssetUrl(form.avatar_url)} alt={form.name} /> : <span>{initials}</span>}
            </div>
            <div>
              <strong>{form.name || "Khách hàng"}</strong>
              <span>{form.email || "customer@lichhenso.vn"}</span>
              <small>Vai trò: {form.role}</small>
            </div>
          </div>

          <div className="customer-profile-hub-meter">
            <div className="customer-profile-hub-meter-head">
              <span>Mức hoàn thiện hồ sơ</span>
              <strong>{profileCompletion}%</strong>
            </div>
            <div className="customer-profile-hub-progress">
              <span style={{ width: `${profileCompletion}%` }} />
            </div>
          </div>

          <div className="customer-profile-hub-stats">
            <article>
              <span>Kênh đang bật</span>
              <strong>{enabledNotificationCount}</strong>
              <small>Email, browser, booking, thanh toán...</small>
            </article>
            <article>
              <span>Thiết bị ghi nhận</span>
              <strong>{devices.length}</strong>
              <small>Thiết bị trình duyệt đã đồng bộ</small>
            </article>
          </div>

          <div className="customer-profile-hub-note">
            <strong>Khuyến nghị</strong>
            <p>
              Bật email, browser và nhắc lịch để không bỏ lỡ lịch hẹn hoặc thay đổi mới từ cửa hàng.
            </p>
          </div>
        </aside>
      </section>

      <div className="customer-profile-hub-main-grid">
        <form className="customer-profile-hub-panel booking-form" onSubmit={saveProfile}>
          <div className="customer-profile-hub-panel-head">
            <div>
              <span className="eyebrow">Thông tin liên hệ</span>
              <h3>Hồ sơ cá nhân</h3>
              <p>Cập nhật thông tin để đối tác dễ xác minh booking và liên hệ khi có thay đổi.</p>
            </div>
            <span className="status-badge success">Đồng bộ booking</span>
          </div>

          <div className="customer-profile-hub-contact-card">
            <div className="customer-profile-hub-avatar customer-profile-hub-avatar--large">
              {form.avatar_url ? <img src={resolveAssetUrl(form.avatar_url)} alt={form.name} /> : <span>{initials}</span>}
            </div>
            <div className="customer-profile-hub-contact-copy">
              <strong>{form.name || "Khách hàng"}</strong>
              <span>{form.email || "customer@lichhenso.vn"}</span>
              <small>Thông tin này hiển thị tại booking, hồ sơ tài khoản và một số biểu mẫu hỗ trợ.</small>
            </div>
          </div>

          <div className="customer-profile-hub-form-grid">
            <label>
              Họ và tên
              <input
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="Nguyễn Minh Phúc"
              />
            </label>
            <label>
              Số điện thoại
              <input
                value={form.phone}
                onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
                placeholder="09xx xxx xxx"
              />
            </label>
            <label className="customer-profile-hub-span-2">
              Email đăng nhập
              <input value={form.email} readOnly disabled />
            </label>
            <label className="customer-profile-hub-span-2">
              Ảnh đại diện
              <input
                value={form.avatar_url}
                onChange={(event) => setForm((current) => ({ ...current, avatar_url: event.target.value }))}
                placeholder="Dán link ảnh nếu bạn đã có sẵn"
              />
            </label>
            <label className="customer-profile-hub-span-2">
              Tải ảnh từ máy
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => handleAvatarUpload(event.target.files?.[0])} />
              <small>{uploadingAvatar ? "Đang tải ảnh..." : "Ảnh tải lên sẽ được lưu thật trên máy chủ."}</small>
            </label>
          </div>

          <div className="customer-profile-hub-tipbox">
            <strong>Gợi ý hoàn thiện nhanh</strong>
            <ul>
              <li>Thêm số điện thoại để cửa hàng xác minh booking nhanh hơn.</li>
              <li>Dùng ảnh đại diện thật để hồ sơ trông tin cậy hơn khi làm việc với đối tác.</li>
              <li>Giữ thông tin liên hệ chính xác để không bỏ lỡ nhắc lịch hoặc hỗ trợ đổi lịch.</li>
            </ul>
          </div>

          {profileMessage ? <div className="inline-message">{profileMessage}</div> : null}
          <button className="button primary wide">Lưu thay đổi hồ sơ</button>
        </form>

        <form className="customer-profile-hub-panel booking-form" onSubmit={saveNotificationSettings}>
          <div className="customer-profile-hub-panel-head">
            <div>
              <span className="eyebrow">Thông báo & thiết bị</span>
              <h3>Tùy chọn nhận cập nhật</h3>
              <p>Chọn đúng kênh bạn muốn nhận nhắc lịch, thanh toán, thay đổi booking và ưu đãi.</p>
            </div>
            <span className={`status-badge ${browserPermission === "granted" ? "success" : "warning"}`}>
              Browser: {browserPermission}
            </span>
          </div>

          <div className="customer-profile-hub-pref-grid">
            {notificationFields.map(([key, label, hint]) => (
              <label key={key} className="customer-profile-hub-pref-card">
                <div>
                  <strong>{label}</strong>
                  <small>{hint}</small>
                </div>
                <input
                  type="checkbox"
                  checked={Number(notificationSettings[key]) === 1}
                  onChange={(event) =>
                    setNotificationSettings((current) => ({
                      ...current,
                      [key]: event.target.checked ? 1 : 0,
                    }))
                  }
                />
              </label>
            ))}
          </div>

          <div className="customer-profile-hub-form-grid customer-profile-hub-form-grid--tight">
            <label>
              Giờ yên tĩnh bắt đầu
              <input
                type="time"
                value={notificationSettings.quiet_hours_start || "22:00"}
                onChange={(event) =>
                  setNotificationSettings((current) => ({
                    ...current,
                    quiet_hours_start: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              Giờ yên tĩnh kết thúc
              <input
                type="time"
                value={notificationSettings.quiet_hours_end || "07:00"}
                onChange={(event) =>
                  setNotificationSettings((current) => ({
                    ...current,
                    quiet_hours_end: event.target.value,
                  }))
                }
              />
            </label>
          </div>

          <div className="customer-profile-hub-device-box">
            <div>
              <strong>Thiết bị trình duyệt đã ghi nhận</strong>
              <small>
                {devices.length
                  ? `${devices.length} thiết bị đã đồng bộ để nhận thông báo browser.`
                  : "Chưa có thiết bị trình duyệt nào được ghi nhận."}
              </small>
            </div>
            <button type="button" className="button secondary" onClick={enableBrowserNotifications}>
              Bật thông báo trình duyệt
            </button>
          </div>

          {devices.length ? (
            <div className="customer-profile-hub-device-list">
              {devices.slice(0, 4).map((device) => (
                <div key={device.id} className="customer-profile-hub-device-item">
                  <div>
                    <strong>{device.browser_label || "Thiết bị web"}</strong>
                    <small>Cập nhật: {formatDateTime(device.updated_at)}</small>
                  </div>
                  <span className={`status-badge ${device.permission_state === "granted" ? "success" : "warning"}`}>
                    {device.permission_state}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {notificationMessage ? <div className="inline-message">{notificationMessage}</div> : null}
          <button className="button primary wide">Lưu tùy chọn thông báo</button>
        </form>
      </div>

      <section className="customer-profile-hub-security-grid">
        <form className="customer-profile-hub-panel booking-form" onSubmit={changePassword}>
          <div className="customer-profile-hub-panel-head">
            <div>
              <span className="eyebrow">Bảo mật tài khoản</span>
              <h3>Đổi mật khẩu đăng nhập</h3>
              <p>Đổi mật khẩu định kỳ để bảo vệ hồ sơ, booking và các kênh nhận thông báo của bạn.</p>
            </div>
            <span className="status-badge">Khuyến nghị đổi định kỳ</span>
          </div>

          <div className="customer-profile-hub-form-grid">
            <label>
              Mật khẩu hiện tại
              <input
                type="password"
                value={passwordForm.current_password}
                onChange={(event) =>
                  setPasswordForm((current) => ({ ...current, current_password: event.target.value }))
                }
                placeholder="••••••••"
              />
            </label>
            <label>
              Mật khẩu mới
              <input
                type="password"
                value={passwordForm.new_password}
                onChange={(event) =>
                  setPasswordForm((current) => ({ ...current, new_password: event.target.value }))
                }
                placeholder="Tối thiểu 6 ký tự"
              />
            </label>
          </div>

          <div className="customer-profile-hub-tipbox customer-profile-hub-tipbox--soft">
            <strong>Một mật khẩu an toàn nên có</strong>
            <ul>
              <li>Ít nhất 6 ký tự, có cả chữ và số.</li>
              <li>Không dùng lại mật khẩu của email hoặc mạng xã hội.</li>
              <li>Đổi lại ngay nếu bạn từng đăng nhập ở thiết bị công cộng.</li>
            </ul>
          </div>

          {passwordMessage ? <div className="inline-message">{passwordMessage}</div> : null}
          <button className="button secondary wide">Cập nhật mật khẩu</button>
        </form>

        <div className="customer-profile-hub-panel customer-profile-hub-support">
          <div className="customer-profile-hub-panel-head">
            <div>
              <span className="eyebrow">Hỗ trợ hồ sơ</span>
              <h3>Khi nào nên cập nhật lại hồ sơ?</h3>
              <p>Thực hiện sớm để booking, nhắc lịch và hỗ trợ sau đặt dịch vụ luôn khớp với thông tin hiện tại.</p>
            </div>
          </div>

          <div className="customer-profile-hub-support-list">
            <article>
              <strong>Đổi số điện thoại</strong>
              <p>Cập nhật ngay để không mất SMS xác nhận hoặc cuộc gọi hỗ trợ từ cửa hàng.</p>
            </article>
            <article>
              <strong>Thay đổi email chính</strong>
              <p>Email là nơi nhận biên nhận thanh toán, nhắc lịch và thông báo bảo mật quan trọng.</p>
            </article>
            <article>
              <strong>Đổi thiết bị sử dụng</strong>
              <p>Bật lại thông báo browser trên trình duyệt mới để không bỏ lỡ booking sắp tới.</p>
            </article>
          </div>

          <div className="customer-profile-hub-cta-row">
            <button type="button" className="button primary">Lưu hồ sơ & thông báo</button>
            <button type="button" className="button secondary">Kiểm tra lịch của tôi</button>
          </div>
        </div>
      </section>
    </div>
  );
}
