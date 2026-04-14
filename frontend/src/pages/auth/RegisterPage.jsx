import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { http } from "../../api/http";
import { setAuth } from "../../app/auth";

export default function RegisterPage() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      const response = await http.post("/auth/register", form);
      setAuth(response.data.token, response.data.user);
      navigate("/customer");
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể tạo tài khoản.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="booking-form auth-form auth-form-pro">
      <h2>Tạo tài khoản khách hàng</h2>
      <p>Tài khoản giúp bạn lưu lịch sử booking, nhận thông báo và đánh giá dịch vụ sau khi hoàn tất.</p>
      <label>Họ và tên<input value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} required /></label>
      <label>Email<input type="email" value={form.email} onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))} required /></label>
      <label>Số điện thoại<input value={form.phone} onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))} /></label>
      <label>Mật khẩu<input type="password" value={form.password} onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))} required /></label>
      {message ? <div className="inline-message error">{message}</div> : null}
      <button className="button primary wide" disabled={loading}>{loading ? "Đang tạo tài khoản..." : "Đăng ký tài khoản"}</button>
      <div className="auth-links"><NavLink to="/login">Đã có tài khoản? Đăng nhập</NavLink></div>
    </form>
  );
}
