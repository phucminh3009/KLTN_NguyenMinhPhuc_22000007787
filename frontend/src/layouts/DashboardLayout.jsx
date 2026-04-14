import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { getStoredUser, logout } from "../app/auth";
import { http } from "../api/http";
import NotificationBridge from "../components/NotificationBridge";

const menus = {
  customer: [
    { to: "/customer", title: "Tổng quan", icon: "◫" },
    { to: "/customer/bookings", title: "Lịch của tôi", icon: "◷" },
    { to: "/customer/payments", title: "Thanh toán", icon: "₫" },
    { to: "/customer/support", title: "Hỗ trợ", icon: "✉" },
    { to: "/customer/messages", title: "Tin nhắn", icon: "◉" },
    { to: "/customer/notifications", title: "Thông báo", icon: "✦" },
    { to: "/customer/profile", title: "Hồ sơ", icon: "◎" },
  ],
  provider: [
    { to: "/provider", title: "Tổng quan", icon: "⌘" },
    { to: "/provider/bookings", title: "Lịch đặt", icon: "↹" },
    { to: "/provider/customers", title: "Khách hàng", icon: "◎" },
    { to: "/provider/staff", title: "Nhân sự", icon: "◐" },
    { to: "/provider/services", title: "Dịch vụ", icon: "◨" },
    { to: "/provider/resources", title: "Tài nguyên", icon: "▣" },
    { to: "/provider/schedules", title: "Lịch làm việc", icon: "☰" },
    { to: "/provider/promotions", title: "Khuyến mãi", icon: "✦" },
    { to: "/provider/reports", title: "Báo cáo", icon: "∿" },
    { to: "/provider/finance", title: "Tài chính", icon: "₫" },
    { to: "/provider/notifications", title: "Thông báo", icon: "✦" },
    { to: "/provider/messages", title: "Tin nhắn", icon: "◉" },
    { to: "/provider/leave-requests", title: "Nghỉ phép", icon: "☁" },
    { to: "/provider/profile", title: "Hồ sơ doanh nghiệp", icon: "◍" },
  ],
  staff: [
    { to: "/staff", title: "Tổng quan", icon: "⌘" },
    { to: "/staff/bookings", title: "Lịch được giao", icon: "◷" },
    { to: "/staff/attendance", title: "Chấm công", icon: "☑" },
    { to: "/staff/schedules", title: "Lịch làm việc", icon: "☰" },
    { to: "/staff/notifications", title: "Thông báo", icon: "✦" },
    { to: "/staff/messages", title: "Tin nhắn", icon: "◉" },
    { to: "/staff/profile", title: "Hồ sơ cá nhân", icon: "◎" },
  ],
  admin: [
    { to: "/admin", title: "Tổng quan", icon: "⌘", group: "Điều hành" },
    { to: "/admin/calendar", title: "Lịch điều phối", icon: "☷", group: "Điều hành" },
    { to: "/admin/bookings", title: "Đơn đặt lịch", icon: "◷", group: "Điều hành" },
    { to: "/admin/support", title: "Hỗ trợ", icon: "✉", group: "Điều hành" },
    { to: "/admin/messages", title: "Tin nhắn", icon: "◉", group: "Điều hành" },
    { to: "/admin/applications", title: "Hồ sơ hợp tác", icon: "✓", group: "Mạng lưới & người dùng" },
    { to: "/admin/leads", title: "Leads liên hệ", icon: "⌁", group: "Mạng lưới & người dùng" },
    { to: "/admin/businesses", title: "Đối tác", icon: "◫", group: "Mạng lưới & người dùng" },
    { to: "/admin/customers", title: "Khách hàng", icon: "◎", group: "Mạng lưới & người dùng" },
    { to: "/admin/users", title: "Người dùng", icon: "◌", group: "Mạng lưới & người dùng" },
    { to: "/admin/promotions", title: "Khuyến mãi", icon: "✦", group: "Phân tích & nội dung" },
    { to: "/admin/reports", title: "Báo cáo", icon: "∿", group: "Phân tích & nội dung" },
    { to: "/admin/finance", title: "Tài chính", icon: "₫", group: "Phân tích & nội dung" },
    { to: "/admin/content", title: "Blog & nội dung", icon: "▤", group: "Phân tích & nội dung" },
    { to: "/admin/announcements", title: "Thông báo hệ thống", icon: "✦", group: "Hệ thống" },
    { to: "/admin/security", title: "Bảo mật & truy cập", icon: "⚑", group: "Hệ thống" },
    { to: "/admin/settings", title: "Cài đặt nền tảng", icon: "⚙", group: "Hệ thống" },
  ],
};

const labels = {
  customer: {
    title: "Customer portal",
    subtitle: "Theo dõi lịch hẹn, thanh toán và trao đổi nhanh.",
    helperLink: "/services",
    helperLabel: "Xem website public",
    modeLabel: "CUSTOMER",
  },
  provider: {
    title: "Provider portal",
    subtitle: "Quản lý dịch vụ, lịch đặt, nhân sự và tài nguyên.",
    helperLink: "/services",
    helperLabel: "Xem website public",
    modeLabel: "PROVIDER",
  },
  staff: {
    title: "Staff portal",
    subtitle: "Theo dõi lịch làm, chấm công và trao đổi nội bộ.",
    helperLink: "/services",
    helperLabel: "Xem website public",
    modeLabel: "STAFF",
  },
  admin: {
    title: "Admin portal",
    subtitle: "Điều phối hệ thống, đối tác, hỗ trợ và vận hành.",
    helperLink: "/",
    helperLabel: "Mở public site",
    modeLabel: "ADMIN",
  },
};

const adminMenuGroups = ["Điều hành", "Mạng lưới & người dùng", "Phân tích & nội dung", "Hệ thống"];

function getRoleBadge(role, portalRole = "") {
  const key = String(role || "CUSTOMER").toUpperCase();
  if (key === "ADMIN") return "Quản trị viên";
  if (key === "PARTNER") return "Đối tác";
  if (key === "STAFF") return String(portalRole).toUpperCase() === "RECEPTIONIST" ? "Lễ tân" : "Nhân viên";
  return "Khách hàng";
}

function getInitials(name, email) {
  const source = String(name || email || "LH").trim();
  if (!source) return "LH";
  const cleaned = source.replace(/@.*$/, "").replace(/[._-]+/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return parts.slice(0, 2).map((item) => item[0]).join("").toUpperCase();
}

function getActiveMenu(menu, pathname) {
  return menu.find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`)) || menu[0] || { title: "Tổng quan" };
}

function getNotificationBadgeTarget(mode) {
  if (mode === "customer") return "/customer/notifications";
  if (mode === "provider") return "/provider/notifications";
  if (mode === "staff") return "/staff/notifications";
  if (mode === "admin") return "/admin/announcements";
  return null;
}

function getMessageBadgeTarget(mode) {
  if (mode === "customer") return "/customer/messages";
  if (mode === "provider") return "/provider/messages";
  if (mode === "staff") return "/staff/messages";
  if (mode === "admin") return "/admin/messages";
  return null;
}

export default function DashboardLayout({ mode }) {
  const user = getStoredUser();
  const navigate = useNavigate();
  const location = useLocation();
  const [notificationBadgeCount, setNotificationBadgeCount] = useState(0);
  const [messageBadgeCount, setMessageBadgeCount] = useState(0);
  const menu = menus[mode] || [];
  const label = labels[mode] || labels.customer;
  const roleText = getRoleBadge(user?.role, user?.portal_role);
  const activeItem = getActiveMenu(menu, location.pathname);
  const initials = getInitials(user?.name, user?.email);
  const notificationBadgeTarget = getNotificationBadgeTarget(mode);
  const messageBadgeTarget = getMessageBadgeTarget(mode);
  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  useEffect(() => {
    let isMounted = true;

    async function loadBadges() {
      try {
        const [notificationResponse, messageResponse] = await Promise.all([
          http.get("/notifications", { params: { limit: 80 } }),
          http.get("/chat/summary"),
        ]);
        const items = Array.isArray(notificationResponse?.data)
          ? notificationResponse.data
          : Array.isArray(notificationResponse?.data?.items)
            ? notificationResponse.data.items
            : [];
        const unreadNotifications = items.filter((item) => !item?.is_read && !item?.read_at).length;
        if (isMounted) {
          setNotificationBadgeCount(unreadNotifications);
          setMessageBadgeCount(Number(messageResponse?.data?.unread_messages || 0));
        }
      } catch {
        if (isMounted) {
          setNotificationBadgeCount(0);
          setMessageBadgeCount(0);
        }
      }
    }

    loadBadges();
    const timer = window.setInterval(loadBadges, 30000);

    return () => {
      isMounted = false;
      window.clearInterval(timer);
    };
  }, [mode, location.pathname]);

  const menuWithBadges = useMemo(
    () => menu.map((item) => ({
      ...item,
      badge: item.to === notificationBadgeTarget
        ? notificationBadgeCount
        : item.to === messageBadgeTarget
          ? messageBadgeCount
          : 0,
    })),
    [menu, messageBadgeCount, messageBadgeTarget, notificationBadgeCount, notificationBadgeTarget]
  );

  return (
    <div className={`saas-shell saas-shell--${mode}`}>
      <aside className="saas-sidebar">
        <div className="saas-brand">
          <div className="saas-brand__logo">LHS</div>
          <div>
            <strong>{label.title}</strong>
            <small>{label.subtitle}</small>
          </div>
        </div>

        <div className="saas-profile-card">
          <div className="saas-avatar">{initials}</div>
          <div>
            <strong>{user?.name || roleText}</strong>
            <small>{user?.email || "portal@lichhenso.vn"}</small>
          </div>
        </div>

        <div className="saas-pill-row">
          <span className="saas-pill">{roleText}</span>
          <span className="saas-pill saas-pill--soft">{label.modeLabel}</span>
        </div>

        <nav className="saas-nav" aria-label="Portal navigation">
          {mode === "admin"
            ? adminMenuGroups.map((group) => {
                const groupItems = menuWithBadges.filter((item) => item.group === group);
                if (!groupItems.length) return null;
                return (
                  <div key={group} className="saas-nav__group">
                    <p className="saas-nav__section-title">{group}</p>
                    <div className="saas-nav__group-links">
                      {groupItems.map((item) => (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.to === "/admin"}
                          className={({ isActive }) => `saas-nav__link ${isActive ? "active" : ""}`}
                        >
                          <span className="saas-nav__icon">{item.icon}</span>
                          <span className="saas-nav__label">{item.title}</span>
                          {item.badge > 0 ? <span className="saas-nav__badge">{item.badge > 99 ? "99+" : item.badge}</span> : null}
                        </NavLink>
                      ))}
                    </div>
                  </div>
                );
              })
            : menuWithBadges.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === `/${mode}` || item.to === "/admin"}
                  className={({ isActive }) => `saas-nav__link ${isActive ? "active" : ""}`}
                >
                  <span className="saas-nav__icon">{item.icon}</span>
                  <span className="saas-nav__label">{item.title}</span>
                  {item.badge > 0 ? <span className="saas-nav__badge">{item.badge > 99 ? "99+" : item.badge}</span> : null}
                </NavLink>
              ))}
        </nav>

      </aside>

      <div className="saas-main">
        <div className="saas-portalbar">
          <div className="saas-portalbar__meta">
            <span className="saas-portalbar__eyebrow">{label.modeLabel}</span>
            <strong>{activeItem?.title || "Tổng quan"}</strong>
          </div>

          <div className="saas-portalbar__actions">
            <NavLink to={label.helperLink} className="button secondary saas-portalbar__link">
              Xem website
            </NavLink>
            <button type="button" className="button ghost" onClick={handleLogout}>
              Đăng xuất
            </button>
          </div>
        </div>

        <div className="saas-content saas-content--heroless">
          <NotificationBridge />
          <Outlet />
        </div>
      </div>
    </div>
  );
}
