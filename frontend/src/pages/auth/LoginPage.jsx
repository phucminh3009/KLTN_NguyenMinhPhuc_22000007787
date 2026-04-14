import { useEffect, useMemo, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { http } from "../../api/http";
import { setAuth } from "../../app/auth";

function getLandingByRole(role) {
  if (role === "ADMIN") return "/admin";
  if (role === "PARTNER") return "/provider";
  if (role === "STAFF") return "/staff";
  return "/customer";
}

function normalizeAccount(item, fallbackRole) {
  if (!item) return null;
  return {
    id: item.id,
    role: String(item.role || fallbackRole || "CUSTOMER").toUpperCase(),
    name: item.name || "Tài khoản",
    email: item.email || "",
    password_hint: item.password_hint || "123456",
    business_name: item.business_name || "",
    specialty: item.specialty || "",
    category: item.category || "",
  };
}

function normalizeQuickAccess(payload) {
  const primaryRaw = Array.isArray(payload?.primary_accounts) ? payload.primary_accounts : [];
  const partnersRaw = Array.isArray(payload?.partner_accounts) ? payload.partner_accounts : [];
  const staffRaw = Array.isArray(payload?.staff_accounts) ? payload.staff_accounts : [];

  const primary = primaryRaw
    .map((item) => normalizeAccount(item, item?.role))
    .filter(Boolean);
  const partners = partnersRaw
    .map((item) => normalizeAccount(item, "PARTNER"))
    .filter(Boolean);
  const staff = staffRaw
    .map((item) => normalizeAccount(item, "STAFF"))
    .filter(Boolean);

  return { primary, partners, staff };
}

const FALLBACK_QUICK_ACCESS = {
  primary: [
    { role: "ADMIN", name: "Quản trị hệ thống", email: "admin@lichhenso.vn", password_hint: "123456", business_name: "" },
    { role: "CUSTOMER", name: "Khách hàng", email: "khachhang@lichhenso.vn", password_hint: "123456", business_name: "" },
  ],
  partners: [
    { role: "PARTNER", name: "Đối tác", email: "partner@lichhenso.vn", password_hint: "123456", business_name: "Glow House Sài Gòn" },
  ],
  staff: [
    { role: "STAFF", name: "Nhân sự", email: "staff@lichhenso.vn", password_hint: "123456", business_name: "Cửa hàng đối tác", specialty: "Vận hành dịch vụ" },
  ],
};

function roleLabel(role) {
  if (role === "ADMIN") return "Quản trị";
  if (role === "PARTNER") return "Đối tác";
  if (role === "STAFF") return "Nhân sự";
  return "Khách hàng";
}

function dedupeAccounts(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = `${item.role}:${item.email}`;
    if (!item.email || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function QuickLoginSection({ title, description, accounts, onPick, loading }) {
  if (!accounts.length) return null;
  return (
    <section className="auth-quick-login-real__section">
      <div className="auth-quick-login-real__section-head">
        <strong>{title}</strong>
        <span>{description}</span>
      </div>
      <div className="auth-quick-login-real__list">
        {accounts.map((account) => (
          <button
            key={`${account.role}-${account.email}`}
            type="button"
            className="auth-quick-login-real__item"
            onClick={() => onPick(account)}
            disabled={loading}
          >
            <span className="auth-quick-login-real__role">{roleLabel(account.role)}</span>
            <strong>{account.name}</strong>
            <small>{account.business_name || account.email}</small>
            <em>{account.specialty || account.email}</em>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function LoginPage() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("error");
  const [loading, setLoading] = useState(false);
  const [quickAccess, setQuickAccess] = useState(FALLBACK_QUICK_ACCESS);
  const navigate = useNavigate();

  useEffect(() => {
    http
      .get("/public/quick-access")
      .then((response) => {
        const normalized = normalizeQuickAccess(response.data);
        if (normalized.primary.length || normalized.partners.length || normalized.staff.length) {
          setQuickAccess(normalized);
        }
      })
      .catch(() => undefined);
  }, []);

  const visibleQuickAccess = useMemo(() => ({
    primary: dedupeAccounts(quickAccess.primary || []),
    partners: dedupeAccounts(quickAccess.partners || []),
    staff: dedupeAccounts(quickAccess.staff || []),
  }), [quickAccess]);

  async function submitLogin(payload) {
    setLoading(true);
    setMessage("");
    try {
      const response = await http.post("/auth/login", payload);
      setAuth(response.data.token, response.data.user);
      const role = String(response.data.user.role || "").toUpperCase();
      navigate(getLandingByRole(role));
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể đăng nhập vào hệ thống.");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (loading) return;
    await submitLogin(form);
  }

  async function handleQuickLogin(account) {
    if (loading) return;
    const payload = { email: account.email, password: account.password_hint || "123456" };
    setForm(payload);
    await submitLogin(payload);
  }

  return (
    <form onSubmit={handleSubmit} className="booking-form auth-form auth-form-pro auth-form-compact-clean auth-form-login-real">
      <div className="auth-form-login-real__head">
        <h2>Đăng nhập hệ thống</h2>
        <p>Đăng nhập để theo dõi lịch hẹn, xử lý booking, quản lý dịch vụ và trao đổi đúng theo vai trò của bạn.</p>
      </div>

      <label>
        Email
        <input
          type="email"
          value={form.email}
          onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
          required
        />
      </label>
      <label>
        Mật khẩu
        <input
          type="password"
          value={form.password}
          onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
          required
        />
      </label>

      {message ? <div className={`inline-message ${messageType}`}>{message}</div> : null}

      <button className="button primary wide" disabled={loading}>
        {loading ? "Đang đăng nhập..." : "Đăng nhập"}
      </button>

      <div className="auth-quick-login-real auth-quick-login-real--full">
        <div className="auth-quick-login-real__head">
          <strong>Đăng nhập nhanh</strong>
          <span>Hiển thị đầy đủ tài khoản quản trị, khách hàng, toàn bộ đối tác và toàn bộ nhân sự đang hoạt động.</span>
        </div>

        <div className="auth-quick-login-real__summary">
          <span>{visibleQuickAccess.primary.length} tài khoản chung</span>
          <span>{visibleQuickAccess.partners.length} đối tác</span>
          <span>{visibleQuickAccess.staff.length} nhân sự</span>
        </div>

        <QuickLoginSection
          title="Tài khoản chung"
          description="Admin và khách hàng để vào nhanh các cổng chính."
          accounts={visibleQuickAccess.primary}
          onPick={handleQuickLogin}
          loading={loading}
        />

        <QuickLoginSection
          title="Đối tác"
          description="Hiển thị toàn bộ đối tác đang hoạt động để bạn vào đúng cửa hàng cần kiểm tra."
          accounts={visibleQuickAccess.partners}
          onPick={handleQuickLogin}
          loading={loading}
        />

        <QuickLoginSection
          title="Nhân sự"
          description="Hiển thị toàn bộ staff đang hoạt động để test đúng luồng phân công và xử lý dịch vụ."
          accounts={visibleQuickAccess.staff}
          onPick={handleQuickLogin}
          loading={loading}
        />
      </div>

      <div className="auth-links auth-links-split compact-links">
        <NavLink to="/register">Tạo tài khoản khách hàng</NavLink>
        <NavLink to="/forgot-password">Quên mật khẩu</NavLink>
        <NavLink to="/partner-program">Đăng ký đối tác</NavLink>
      </div>
    </form>
  );
}
