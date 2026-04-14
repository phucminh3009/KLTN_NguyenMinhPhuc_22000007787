import { NavLink, Outlet, useLocation } from "react-router-dom";

export default function AuthLayout() {
  const location = useLocation();
  const isLogin = location.pathname === "/login";

  return (
    <div className="auth-layout auth-layout-pro auth-layout-pro--clean">
      <div className="auth-panel auth-panel-pro auth-panel-pro--clean">
        <div className="auth-copy auth-copy-pro auth-copy-pro--clean">
          <div className="stack-list auth-copy-pro__stack">
            <NavLink to="/" className="brand-mark light">
              <span className="brand-logo">LHS</span>
              <span>
                <strong>Lịch Hẹn Số</strong>
                <small>Nền tảng dịch vụ trực tuyến đa vai trò</small>
              </span>
            </NavLink>

            <div className="auth-copy-pro__hero">
              <span className="eyebrow">Đăng nhập nền tảng</span>
              <h1>{isLogin ? "Một điểm đăng nhập cho khách hàng, đối tác, staff và quản trị." : "Tạo tài khoản để bắt đầu sử dụng hệ thống."}</h1>
              <p>
                Giao diện xác thực được rút gọn theo hướng sản phẩm thật: rõ vai trò, dễ thao tác và kết nối trực tiếp tới đúng cổng làm việc.
              </p>
            </div>
          </div>

          <div className="auth-copy-grid auth-copy-grid--clean">
            <div className="auth-bullet auth-bullet--clean">
              <strong>Khách hàng & đối tác</strong>
              <p>Đặt lịch, theo dõi thanh toán, quản lý dịch vụ và hồ sơ kinh doanh trong cùng một hệ.</p>
            </div>
            <div className="auth-bullet auth-bullet--clean">
              <strong>Staff & quản trị</strong>
              <p>Xử lý booking, điều phối vận hành và giám sát toàn nền tảng bằng các portal riêng.</p>
            </div>
          </div>

          <div className="auth-highlight-strip auth-highlight-strip--clean">
            <span>Đăng nhập nhanh theo vai trò</span>
            <span>Điều hướng đúng cổng sau xác thực</span>
            <span>Thiết kế gọn để dùng thật hằng ngày</span>
          </div>
        </div>
        <div className="auth-card auth-card-pro auth-card-pro--clean">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
