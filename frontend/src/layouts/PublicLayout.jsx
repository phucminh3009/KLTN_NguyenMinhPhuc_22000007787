import { NavLink, Outlet } from "react-router-dom";
import { getRole, getStoredUser, isAuthed } from "../app/auth";

const navItems = [
  ["/", "Trang chủ"],
  ["/about", "Giải pháp"],
  ["/services", "Dịch vụ"],
  ["/pricing", "Mô hình hợp tác"],
  ["/blog", "Blog"],
  ["/partner-program", "Trở thành đối tác"],
  ["/faq", "FAQ"],
  ["/contact", "Liên hệ"],
];

const cityLabel = "TP. Hồ Chí Minh";

export default function PublicLayout() {
  const role = getRole();
  const user = getStoredUser();
  const isLoggedIn = isAuthed();
  const workspacePath = role === "ADMIN" ? "/admin" : role === "PARTNER" ? "/provider" : role === "STAFF" ? "/staff" : "/customer";
  const workspaceLabel = role === "ADMIN" ? "Vào admin" : role === "PARTNER" ? "Vào provider" : role === "STAFF" ? "Vào staff" : "Tài khoản của tôi";

  return (
    <div className="market-shell">
      <div className="market-topline">
        <div className="container market-topline__inner">
          <div className="market-topline__meta">
            <span>Hotline 1900 2468</span>
            <span>{cityLabel}</span>
            <span>Đặt lịch dịch vụ trực tuyến</span>
          </div>
          <div className="market-topline__meta">
            <span>Hỗ trợ khách hàng & đối tác</span>
            <span>08:00 - 21:00</span>
          </div>
        </div>
      </div>

      <header className="market-header">
        <div className="container market-header__inner">
          <NavLink to="/" className="market-brand">
            <span className="market-brand__logo">LHS</span>
            <span className="market-brand__copy">
              <strong>Lịch Hẹn Số</strong>
              <small>Nền tảng đặt lịch dịch vụ tại TP. Hồ Chí Minh</small>
            </span>
          </NavLink>

          <nav className="market-nav" aria-label="Điều hướng website công khai">
            {navItems.map(([to, label]) => (
              <NavLink key={to} to={to} className={({ isActive }) => `market-nav__link ${isActive ? "active" : ""}`}>
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="market-header__actions">
            {isLoggedIn ? (
              <>
                <div className="market-user-pill">
                  <strong>{user?.name || "Người dùng"}</strong>
                  <small>{role === "ADMIN" ? "Quản trị" : role === "PARTNER" ? "Đối tác" : role === "STAFF" ? "Nhân sự" : "Khách hàng"}</small>
                </div>
                <NavLink to={workspacePath} className="button secondary button-compact">{workspaceLabel}</NavLink>
              </>
            ) : (
              <NavLink to="/login" className="button secondary button-compact">Đăng nhập</NavLink>
            )}
            <NavLink to="/services" className="button primary button-compact">Đặt lịch ngay</NavLink>
          </div>
        </div>
      </header>

      <main className="market-main">
        <Outlet />
      </main>

      <footer className="market-footer">
        <div className="container market-footer__grid">
          <div className="market-footer__brand">
            <div className="market-brand market-brand--light">
              <span className="market-brand__logo">LHS</span>
              <span className="market-brand__copy">
                <strong>Lịch Hẹn Số</strong>
                <small>Nền tảng đặt lịch dịch vụ đa ngành</small>
              </span>
            </div>
            <p>
              Giúp khách hàng tìm dịch vụ, xem thông tin, đặt lịch và theo dõi trạng thái nhanh hơn trong cùng một hệ thống.
            </p>
            <div className="market-footer__chips">
              <span className="status-badge">Đặt lịch trực tuyến</span>
              <span className="status-badge">Thanh toán linh hoạt</span>
              <span className="status-badge">Quản lý đa vai trò</span>
            </div>
          </div>

          <div>
            <h5>Khám phá</h5>
            <ul>
              <li><NavLink to="/services">Danh sách dịch vụ</NavLink></li>
              <li><NavLink to="/about">Giải pháp</NavLink></li>
              <li><NavLink to="/blog">Blog</NavLink></li>
              <li><NavLink to="/faq">FAQ</NavLink></li>
            </ul>
          </div>

          <div>
            <h5>Dành cho đối tác</h5>
            <ul>
              <li><NavLink to="/partner-program">Trở thành đối tác</NavLink></li>
              <li><NavLink to="/pricing">Mô hình hợp tác</NavLink></li>
              <li><NavLink to="/contact">Liên hệ triển khai</NavLink></li>
            </ul>
          </div>

          <div>
            <h5>Liên hệ</h5>
            <ul>
              <li>Hotline: 1900 2468</li>
              <li>Email: cskh@lichhenso.vn</li>
              <li>Khu vực: {cityLabel}</li>
              <li>Trang hỗ trợ: FAQ · Chính sách</li>
            </ul>
          </div>
        </div>
        <div className="container market-footer__bottom">
          <span>© 2026 Lịch Hẹn Số</span>
          <span>Website đặt lịch dịch vụ trực tuyến cho hệ sinh thái dịch vụ tại TP. Hồ Chí Minh.</span>
        </div>
      </footer>
    </div>
  );
}
